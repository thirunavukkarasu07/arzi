// Arzi — rule-based understanding (works with no API key).
// Turns what people say into case fields: type, organisation, reference number, date, amount.

const { CASE_TYPES, ORG_ALIASES, INTENT_WORDS, FIELD_WORDS } = require('./rules');

const TAMIL_DIGITS = '௦௧௨௩௪௫௬௭௮௯';
const DEVANAGARI_DIGITS = '०१२३४५६७८९';

// Spoken number words that speech recognition sometimes leaves as words.
const NUMBER_WORDS = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  'பூஜ்யம்': 0, 'ஒன்று': 1, 'இரண்டு': 2, 'மூன்று': 3, 'நான்கு': 4, 'ஐந்து': 5, 'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8, 'ஒன்பது': 9,
  'शून्य': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9,
};

const MULTIPLIERS = [
  { words: ['crore', 'கோடி', 'करोड़'], value: 10000000 },
  { words: ['lakh', 'lakhs', 'lac', 'லட்சம்', 'லட்ச', 'लाख'], value: 100000 },
  { words: ['thousand', 'ஆயிரம்', 'हज़ार', 'हजार'], value: 1000 },
];

const CURRENCY_WORDS = ['₹', 'rs', 'rs.', 'inr', 'rupees', 'rupee', 'ரூபாய்', 'ரூ', 'रुपये', 'रुपए', 'रुपया'];

function normalizeDigits(text) {
  return String(text || '')
    .replace(/[௦-௯]/g, (d) => String(TAMIL_DIGITS.indexOf(d)))
    .replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
}

function tokens(text) {
  return normalizeDigits(text).toLowerCase().split(/[\s,.!?।;:"'()]+/).filter(Boolean);
}

function includesPhrase(text, phrase) {
  const lower = normalizeDigits(text).toLowerCase();
  if (phrase.includes(' ')) return lower.includes(phrase);
  // Latin words must match a whole token; Tamil/Hindi words may carry suffixes (e.g. வங்கியில்).
  if (/^[a-z.\/]+$/.test(phrase)) return tokens(text).includes(phrase);
  return tokens(text).some((t) => t.startsWith(phrase));
}

function isCurrencyToken(tok) {
  if (tok.includes('₹')) return true;
  return CURRENCY_WORDS.some((c) => (/^[a-z.]+$/.test(c) ? tok.replace(/[^a-z.]/g, '') === c : tok.startsWith(c)));
}

function classify(text) {
  let best = null;
  let bestScore = 0;
  for (const [type, def] of Object.entries(CASE_TYPES)) {
    const score = def.keywords.filter((k) => includesPhrase(text, k)).length;
    if (score > bestScore) { best = type; bestScore = score; }
  }
  return best;
}

// Tamil / Hindi spellings of words that appear in organisation names.
const NAME_WORDS = {
  'இந்தியன்': 'indian', 'இந்தியா': 'india', 'इंडियन': 'indian', 'इंडिया': 'india',
  'யுனைடெட்': 'united', 'யுனைட்டட்': 'united', 'यूनाइटेड': 'united', 'நேஷனல்': 'national', 'नेशनल': 'national',
  'ஓரியண்டல்': 'oriental', 'ओरिएंटल': 'oriental', 'நியூ': 'new', 'न्यू': 'new', 'கனரா': 'canara', 'केनरा': 'canara',
  'ஓவர்சீஸ்': 'overseas', 'ओवरसीज': 'overseas', 'ஐசிஐசிஐ': 'icici', 'आईसीआईसीआई': 'icici', 'ஹெச்டிஎஃப்சி': 'hdfc', 'एचडीएफसी': 'hdfc',
  'ஆக்சிஸ்': 'axis', 'एक्सिस': 'axis', 'பரோடா': 'baroda', 'बड़ौदा': 'baroda', 'யூனியன்': 'union', 'यूनियन': 'union',
};

// Returns the list of organisations the text could mean (0, 1 or several).
function matchOrgs(rawText, type) {
  const extra = tokens(rawText).map((w) => NAME_WORDS[w]).filter(Boolean);
  const text = extra.length ? rawText + ' ' + extra.join(' ') : rawText;
  const lower = normalizeDigits(text).toLowerCase();
  const found = new Set();
  for (const [alias, name] of Object.entries(ORG_ALIASES)) {
    if (includesPhrase(text, alias) && (!type || CASE_TYPES[type].knownOrgs.includes(name))) found.add(name);
  }
  const pool = type ? CASE_TYPES[type].knownOrgs : Object.values(CASE_TYPES).flatMap((d) => d.knownOrgs);
  for (const name of pool) {
    if (includesPhrase(text, name.toLowerCase())) found.add(name);
  }
  if (found.size === 0) {
    // Partial match on a distinctive word, e.g. "India" -> several candidates.
    const words = tokens(text).filter((w) => w.length >= 4 && !['bank', 'insurance', 'company'].includes(w));
    for (const name of pool) {
      const nameWords = name.toLowerCase().split(/\s+/);
      if (words.some((w) => nameWords.includes(w))) found.add(name);
    }
  }
  return [...found];
}

// Joins digits spoken one by one ("4 5 1 2" or "four five one two") into "4512".
function collapseSpokenDigits(text) {
  const parts = normalizeDigits(text).split(/\s+/);
  const out = [];
  let run = '';
  for (const p of parts) {
    const clean = p.replace(/[,.]/g, '').toLowerCase();
    const word = NUMBER_WORDS[clean];
    if (/^\d$/.test(clean) || word !== undefined) {
      run += /^\d$/.test(clean) ? clean : String(word);
    } else {
      if (run) { out.push(run); run = ''; }
      out.push(p);
    }
  }
  if (run) out.push(run);
  return out.join(' ');
}

// Removes money amounts so they are not mistaken for reference numbers.
function stripAmounts(text) {
  return normalizeDigits(text)
    .replace(/₹\s*[\d,.]+/g, ' ')
    .replace(/\b(rs\.?|inr)\s*[\d,.]+/gi, ' ')
    .replace(/[\d,.]+\s*(rupees?|rs\b|ரூபாய்|ரூ|रुपये|रुपए|lakh|lakhs|லட்சம்|लाख|thousand|ஆயிரம்|हज़ार|हजार)/gi, ' ');
}

// Finds a reference / policy / PPO / transaction number: 4+ characters with at least 4 digits.
function extractRef(text) {
  const collapsed = collapseSpokenDigits(stripAmounts(text));
  const candidates = collapsed.match(/[A-Za-z0-9][A-Za-z0-9\/-]{3,}/g) || [];
  const scored = candidates
    .filter((c) => (c.match(/\d/g) || []).length >= 4)
    .filter((c) => !/^(19|20)\d{2}$/.test(c)); // a bare year is not a reference number
  if (!scored.length) return null;
  return scored.sort((a, b) => b.length - a.length)[0].toUpperCase();
}

function extractAmount(text) {
  const t = normalizeDigits(text).toLowerCase().replace(/(\d),(\d)/g, '$1$2');
  const toks = t.split(/\s+/);
  for (let i = 0; i < toks.length; i++) {
    const num = parseFloat(toks[i].replace(/[^\d.]/g, ''));
    if (Number.isNaN(num)) continue;
    const near = toks.slice(Math.max(0, i - 2), i + 3);
    const hasCurrency = near.some(isCurrencyToken);
    const mult = MULTIPLIERS.find((m) => m.words.some((w) => (toks[i + 1] || '').startsWith(w)));
    if (hasCurrency || mult) return Math.round(num * (mult ? mult.value : 1));
  }
  return null;
}

// Used when Arzi has just asked "how much?": any number in the answer is the amount.
function extractAnyAmount(text) {
  const withCurrency = extractAmount(text);
  if (withCurrency !== null) return withCurrency;
  const t = collapseSpokenDigits(text).replace(/(\d),(\d)/g, '$1$2');
  const m = t.match(/\d+(\.\d+)?/);
  if (!m) return null;
  const mult = MULTIPLIERS.find((x) => x.words.some((w) => t.toLowerCase().slice(m.index).includes(w)));
  return Math.round(parseFloat(m[0]) * (mult ? mult.value : 1));
}

const MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december';
function extractDate(text) {
  const t = normalizeDigits(text);
  const patterns = [
    /\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/,
    new RegExp(`\\b\\d{1,2}(st|nd|rd|th)?\\s+(${MONTHS})[a-z]*\\.?(\\s+\\d{4})?`, 'i'),
    new RegExp(`\\b(${MONTHS})[a-z]*\\.?\\s+\\d{1,2}(st|nd|rd|th)?(,?\\s+\\d{4})?`, 'i'),
    /(last|this)\s+(week|month|year)/i,
    /\d+\s+(days|weeks|months)\s+ago/i,
  ];
  for (const p of patterns) {
    const m = t.match(p);
    if (m) return m[0];
  }
  return null;
}

// Classifies a short reply as yes / no / change / null.
function detectIntent(text) {
  for (const intent of ['change', 'no', 'yes']) {
    if (INTENT_WORDS[intent].some((w) => includesPhrase(text, w))) return intent;
  }
  return null;
}

function detectField(text) {
  for (const [field, words] of Object.entries(FIELD_WORDS)) {
    if (words.some((w) => includesPhrase(text, w))) return field;
  }
  return null;
}

// Keeps only the last 4 digits if the number is described as an account number.
function maskIfAccount(ref, text) {
  const isAccount = ['account', 'a/c', 'கணக்கு', 'अकाउंट', 'खाता'].some((w) => normalizeDigits(text).toLowerCase().includes(w));
  if (!isAccount || !ref) return ref;
  return 'XXXX' + ref.slice(-4);
}

// Reads a number back digit by digit: "45127" -> "4-5-1-2-7".
function spellOut(value) {
  return String(value).split('').join('-');
}

// Words that come just before a reference number in a story ("policy number 4512789").
const REF_WORDS = ['policy', 'number', 'no', 'no.', 'ppo', 'transaction', 'txn', 'ref', 'reference', 'utr', 'id', 'complaint',
  'எண்', 'நம்பர்', 'பாலிசி', 'नंबर', 'पॉलिसी', 'संख्या'];

// In a free-form story, a number counts as a reference only when it is introduced as one.
function extractKeyedRef(text) {
  const toks = collapseSpokenDigits(stripAmounts(text)).split(/\s+/);
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i].replace(/[.,]$/, '');
    if ((tok.match(/\d/g) || []).length < 4 || /^(19|20)\d{2}$/.test(tok)) continue;
    const before = toks.slice(Math.max(0, i - 3), i).map((w) => w.toLowerCase().replace(/[:,]/g, ''));
    if (before.some((w) => REF_WORDS.some((r) => w === r || (!/^[a-z.]+$/.test(r) && w.startsWith(r))))) return tok.toUpperCase();
  }
  return null;
}

// In a story, a plain number of 100 or more that is not a reference, year or duration is the amount.
function extractStoryAmount(text, ref) {
  const withCurrency = extractAmount(text);
  if (withCurrency !== null) return withCurrency;
  const toks = normalizeDigits(text).replace(/(\d),(\d)/g, '$1$2').split(/\s+/);
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i].replace(/[.,]$/, '');
    if (!/^\d+$/.test(tok) || Number(tok) < 100 || tok === ref || /^(19|20)\d{2}$/.test(tok)) continue;
    if (/^(days?|weeks?|months?|years?|நாள்|மாத|வருட|दिन|महीने|साल)/i.test(toks[i + 1] || '')) continue;
    const mult = MULTIPLIERS.find((m) => m.words.some((w) => (toks[i + 1] || '').startsWith(w)));
    return Number(tok) * (mult ? mult.value : 1);
  }
  return null;
}

// Pulls everything it can from a free-form story.
function extractFromStory(text) {
  const type = classify(text);
  const orgs = matchOrgs(text, type);
  const ref = extractKeyedRef(text);
  return {
    type,
    org: orgs.length === 1 ? orgs[0] : null,
    ref: ref ? maskIfAccount(ref, text) : null,
    date: extractDate(text),
    amount: extractStoryAmount(text, ref),
  };
}

module.exports = {
  normalizeDigits, classify, matchOrgs, collapseSpokenDigits, extractRef, extractAmount,
  extractAnyAmount, extractDate, detectIntent, detectField, maskIfAccount, spellOut, extractFromStory,
};
