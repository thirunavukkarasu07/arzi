// Arzi — the voice conversation, one turn at a time.
// Each turn takes what the user said and returns what Arzi says back, plus the updated case.

const {
  FIELD_ORDER, CRITICAL_FIELDS, MAX_QUESTIONS, ESCALATION_DAYS, CASE_TYPES, SAY,
} = require('./rules');
const X = require('./extract');
const { fill, formatAmount, formatDate, addDays, route, summary, compose } = require('./complaint');
const llm = require('./llm');

// Chrome often scores short words like "yes" low, so only clearly poor results are rejected.
const MIN_CONFIDENCE = 0.3;

function newSession(lang = 'ta') {
  return {
    lang,
    stage: 'story',       // story | type | field | readback | disambig | review | changeWhich | done | unsupported
    asking: null,         // field currently being asked
    pending: null,        // value waiting for a yes/no read-back
    options: null,        // organisations offered when a name is unclear
    askedFields: [],      // each field counts once toward the question limit
    failures: 0,
    retries: {},
    skipped: [],          // fields the user could not give after two tries
    case: { type: null, org: null, ref: null, date: null, amount: null, outcome: null, story: '', happenedEn: null },
  };
}

function t(key, lang, values = {}) {
  return fill(SAY[key][lang], values);
}

function fieldLabel(field, c, lang) {
  const def = CASE_TYPES[c.type];
  const labels = {
    org: def ? def.orgLabel[lang] : 'organisation',
    ref: def ? def.refLabel[lang] : 'number',
    date: { en: 'date', ta: 'தேதி', hi: 'तारीख' }[lang],
    amount: { en: 'amount', ta: 'தொகை', hi: 'राशि' }[lang],
    outcome: { en: 'request', ta: 'கோரிக்கை', hi: 'माँग' }[lang],
  };
  return labels[field];
}

function askField(s, field) {
  s.stage = 'field';
  s.asking = field;
  if (!s.askedFields.includes(field)) s.askedFields.push(field);
  s.skipped = s.skipped.filter((f) => f !== field);
  const def = CASE_TYPES[s.case.type];
  return t('ask_' + field, s.lang, { orgLabel: def.orgLabel[s.lang], refLabel: def.refLabel[s.lang] });
}

// Decides what to ask next, or moves to the review step when everything is known.
function next(s) {
  const c = s.case;
  if (!c.type) {
    s.stage = 'type';
    return reply(s, t('askType', s.lang));
  }
  const missing = FIELD_ORDER.find((f) => (c[f] === null || c[f] === undefined || c[f] === '') && !s.skipped.includes(f));
  if (missing && (s.askedFields.includes(missing) || s.askedFields.length < MAX_QUESTIONS)) return reply(s, askField(s, missing));
  return review(s);
}

function review(s) {
  s.stage = 'review';
  s.asking = null;
  s.case.complaint = compose(s.case);
  const r = route(s.case, s.lang);
  return reply(s, [r.explain, summary(s.case, s.lang), t('confirm', s.lang)].join(' '), { showComplaint: true });
}

function reply(s, say, extra = {}) {
  return { say, stage: s.stage, asking: s.asking, case: publicCase(s.case), lang: s.lang, ...extra };
}

function publicCase(c) {
  return {
    ...c,
    typeLabel: c.type ? CASE_TYPES[c.type].label : null,
    amountText: formatAmount(c.amount),
    route: c.type ? route(c, 'en') : null,
  };
}

// Puts an answer into the field Arzi just asked about.
function fillField(s, field, text) {
  const c = s.case;
  if (field === 'org') {
    const orgs = X.matchOrgs(text, c.type);
    if (orgs.length > 1) {
      s.stage = 'disambig';
      s.options = orgs.slice(0, 2);
      return reply(s, t('disambig', s.lang, { a: s.options[0], b: s.options[1] }));
    }
    c.org = orgs[0] || text.trim();
    return next(s);
  }
  if (field === 'ref' || field === 'amount') {
    const value = field === 'ref' ? X.extractRef(text) : X.extractAnyAmount(text);
    if (value === null) {
      s.retries[field] = (s.retries[field] || 0) + 1;
      if (s.retries[field] >= 2) {
        if (field === 'ref') c.ref = text.trim(); else s.skipped.push(field);
        return next(s);
      }
      return reply(s, [t('notHeard', s.lang), askField(s, field)].join(' '));
    }
    s.pending = { field, value: field === 'ref' ? X.maskIfAccount(value, text) : value };
    s.stage = 'readback';
    const shown = field === 'ref' ? X.spellOut(s.pending.value) : formatAmount(value);
    return reply(s, t('readback', s.lang, { label: fieldLabel(field, c, s.lang), value: shown }));
  }
  if (field === 'date') { c.date = X.extractDate(text) || text.trim(); return next(s); }
  if (field === 'outcome') { c.outcome = text.trim(); return next(s); }
  return next(s);
}

async function handleStory(s, text) {
  const c = s.case;
  c.story = c.story ? c.story + ' ' + text : text;
  const ai = await llm.understand(c.story);
  const rules = X.extractFromStory(c.story);
  const pick = (a, b) => (a !== null && a !== undefined && a !== '' ? a : b);
  c.type = pick(ai && ai.type, rules.type);
  if (ai && ai.type === null && !rules.type) c.type = null;
  if (c.type && !CASE_TYPES[c.type]) c.type = null;
  c.org = pick(ai && ai.org, rules.org);
  c.ref = pick(ai && ai.ref, rules.ref);
  c.date = pick(ai && ai.date, rules.date);
  c.amount = pick(ai && ai.amount, rules.amount);
  c.outcome = pick(ai && ai.outcome, null);
  c.happenedEn = ai ? ai.happened_en || null : null;
  if (!c.type && s.stage === 'type') {
    s.stage = 'unsupported';
    return reply(s, t('unsupported', s.lang));
  }
  return next(s);
}

// Main entry: one user utterance in, one Arzi reply out.
async function turn(s, input) {
  const text = String(input.text || '').trim();
  const confidence = typeof input.confidence === 'number' ? input.confidence : null;

  if (input.event === 'silence') return reply(s, t('silence', s.lang));

  // Noise or low-confidence speech: ask again, then offer typing or a helper.
  const lowConfidence = confidence !== null && confidence > 0 && confidence < MIN_CONFIDENCE
    && !X.detectIntent(text) && !/\d/.test(text);
  if (!text || lowConfidence) {
    s.failures += 1;
    const say = s.failures >= 2 ? [t('notHeard', s.lang), t('offerText', s.lang)].join(' ') : t('notHeard', s.lang);
    return reply(s, say, { offerText: s.failures >= 2 });
  }
  s.failures = 0;

  const intent = X.detectIntent(text);

  // "Wait, change the date" works at any step after the story.
  if (intent === 'change' && !['story', 'done'].includes(s.stage)) {
    const field = X.detectField(text);
    if (field && s.case.type) { s.case[field] = null; return reply(s, askField(s, field)); }
    s.stage = 'changeWhich';
    return reply(s, t('whichChange', s.lang));
  }

  switch (s.stage) {
    case 'story':
      return handleStory(s, text);

    case 'type': {
      const type = X.classify(text);
      if (!type) { s.stage = 'unsupported'; return reply(s, t('unsupported', s.lang)); }
      s.case.type = type;
      const extra = X.extractFromStory(s.case.story);
      ['org', 'ref', 'date', 'amount'].forEach((f) => { if (!s.case[f]) s.case[f] = extra[f]; });
      return next(s);
    }

    case 'field':
      return fillField(s, s.asking, text);

    case 'readback': {
      if (intent === 'yes') { s.case[s.pending.field] = s.pending.value; s.pending = null; return next(s); }
      // Not a yes: if they said a new number, read that back; otherwise ask again.
      const field = s.pending.field;
      s.pending = null;
      const fresh = field === 'ref' ? X.extractRef(text) : X.extractAnyAmount(text);
      if (fresh !== null) return fillField(s, field, text);
      return reply(s, askField(s, field));
    }

    case 'disambig': {
      const [a, b] = s.options;
      const lower = text.toLowerCase();
      const pickSecond = ['second', 'இரண்டாவது', 'दूसरा', 'दूसरी'].some((w) => lower.includes(w))
        || b.toLowerCase().split(/\s+/).some((w) => w.length > 3 && !a.toLowerCase().includes(w) && lower.includes(w));
      s.case.org = pickSecond ? b : a;
      s.options = null;
      return next(s);
    }

    case 'changeWhich': {
      const field = X.detectField(text);
      if (!field) return reply(s, t('whichChange', s.lang));
      s.case[field] = null;
      return reply(s, askField(s, field));
    }

    case 'review': {
      if (intent === 'yes') return finish(s, text);
      if (intent === 'no') {
        // "No, the number is 98764" goes straight to that number's read-back.
        if (X.extractRef(text)) return fillField(s, 'ref', text);
        s.stage = 'changeWhich';
        return reply(s, t('whichChange', s.lang));
      }
      return reply(s, t('confirm', s.lang));
    }

    case 'unsupported':
      s.stage = 'story';
      s.case = newSession(s.lang).case;
      return handleStory(s, text);

    default:
      return reply(s, t('greet', s.lang));
  }
}

// Saves the spoken "yes" as consent and sets the escalation date.
function finish(s, phrase) {
  const now = new Date();
  s.stage = 'done';
  s.case.consent = { at: now.toISOString(), phrase };
  s.case.filedAt = now.toISOString();
  s.case.escalateAt = addDays(now, ESCALATION_DAYS).toISOString();
  s.case.complaint = compose(s.case, now);
  const say = t('saved', s.lang, { escalateDate: formatDate(s.case.escalateAt) });
  return reply(s, say, { done: true });
}

module.exports = { newSession, turn, publicCase, MIN_CONFIDENCE };
