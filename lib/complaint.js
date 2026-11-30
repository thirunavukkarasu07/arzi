// Arzi — writes the complaint the way an auditor writes a finding:
// what was promised, what happened, the proof, the impact, the request, and the deadline.

const { CASE_TYPES, SAY, ESCALATION_DAYS } = require('./rules');

function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (values[k] !== undefined && values[k] !== null ? values[k] : `{${k}}`));
}

function formatAmount(amount) {
  if (amount === null || amount === undefined || amount === '') return null;
  return '₹' + Number(amount).toLocaleString('en-IN');
}

function formatDate(d) {
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

// Where this complaint goes, from the fixed rulebook only.
function route(c, lang = 'en') {
  const def = CASE_TYPES[c.type];
  const org = c.org || def.orgLabel.en;
  const level1 = fill(def.route.level1[lang], { org });
  const level2 = def.route.level2[lang];
  const explain = def.direct ? SAY.routeDirect[lang] : fill(SAY.routeTwoStep[lang], { level1, level2 });
  return {
    level1: fill(def.route.level1.en, { org }),
    level2: def.route.level2.en,
    direct: Boolean(def.direct),
    explain,
  };
}

// Short plain-language read-back in the user's language.
function summary(c, lang) {
  const def = CASE_TYPES[c.type];
  const none = SAY.notProvided[lang];
  return fill(SAY.summary[lang], {
    org: c.org || none,
    refLabel: def.refLabel[lang],
    ref: c.ref || none,
    amount: formatAmount(c.amount) || none,
    date: c.date || none,
    outcome: c.outcome || none,
  });
}

// The formal English complaint, as structured sections.
function compose(c, now = new Date()) {
  const def = CASE_TYPES[c.type];
  const r = route(c, 'en');
  const amount = formatAmount(c.amount) || 'the amount due';
  const replyBy = addDays(now, ESCALATION_DAYS);
  const happened = c.happenedEn
    ? c.happenedEn
    : `In my own words, as recorded by voice: "${(c.story || '').trim()}"`;

  const proof = [
    `My spoken statement, recorded and confirmed by me on ${formatDate(now)}.`,
    c.ref ? `${def.refLabel.en[0].toUpperCase() + def.refLabel.en.slice(1)}: ${c.ref}.` : null,
    ...def.documents.map((d) => `Attached: ${d}.`),
  ].filter(Boolean);

  const sections = [
    { heading: 'What was promised', body: fill(def.promised, { ref: c.ref || '(number not given)', org: c.org || 'the organisation', amount }) },
    { heading: 'What happened', body: happened + (c.date ? ` This happened on or around ${c.date}.` : '') },
    { heading: 'Proof', body: proof.map((p) => '• ' + p).join('\n') },
    { heading: 'Impact', body: `${amount} that is due to me remains unpaid${c.date ? ` since ${c.date}` : ''}, causing financial hardship.` },
    { heading: 'What I request', body: c.outcome || `Payment of ${amount} at the earliest.` },
    { heading: 'Reply needed by', body: `${formatDate(replyBy)} (${ESCALATION_DAYS} days from today).${r.direct ? '' : ` If I do not receive a satisfactory reply by then, I will approach the ${r.level2}.`}` },
  ];

  return {
    to: r.level1,
    subject: `Complaint: ${def.label.en}${c.ref ? ' – ' + c.ref : ''}`,
    sections,
    documents: def.documents,
    replyBy: replyBy.toISOString(),
  };
}

// The next letter, drafted in advance for the day the waiting period ends.
function escalationLetter(c) {
  const def = CASE_TYPES[c.type];
  const r = route(c, 'en');
  const filed = formatDate(c.filedAt);
  return {
    to: r.level2,
    subject: `Escalation: ${def.label.en}${c.ref ? ' – ' + c.ref : ''}`,
    body: [
      `I filed a complaint with the ${r.level1} on ${filed}.`,
      `${ESCALATION_DAYS} days have passed without a satisfactory resolution.`,
      `My original complaint is attached. ${c.outcome ? 'I request: ' + c.outcome : ''}`.trim(),
      'I request that you take up this complaint.',
    ].join('\n\n'),
  };
}

function toPlainText(c) {
  const k = c.complaint;
  const lines = [`To: ${k.to}`, `Subject: ${k.subject}`, ''];
  k.sections.forEach((s, i) => lines.push(`${i + 1}. ${s.heading}`, s.body, ''));
  lines.push('Documents to attach:', ...k.documents.map((d) => `- ${d}`), '');
  if (c.consent) lines.push(`Approved by the complainant by voice on ${new Date(c.consent.at).toLocaleString('en-IN')} ("${c.consent.phrase}").`);
  return lines.join('\n');
}

module.exports = { fill, formatAmount, formatDate, addDays, route, summary, compose, escalationLetter, toPlainText };
