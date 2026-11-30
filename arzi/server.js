// Arzi — file any complaint just by speaking.
// Express server: serves the voice app and runs the conversation.

const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { newSession, turn, publicCase } = require('./lib/conversation');
const { route, compose, escalationLetter, toPlainText, formatDate } = require('./lib/complaint');
const { SAY, LANGS, CASE_TYPES } = require('./lib/rules');
const llm = require('./lib/llm');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const CASES_FILE = path.join(DATA_DIR, 'cases.json');

const app = express();
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---- storage: a small JSON file, enough for a prototype ----
fs.mkdirSync(DATA_DIR, { recursive: true });
function loadCases() {
  try { return JSON.parse(fs.readFileSync(CASES_FILE, 'utf8')); } catch { return []; }
}
function saveCases(cases) {
  fs.writeFileSync(CASES_FILE, JSON.stringify(cases, null, 2));
}

const sessions = new Map();
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
setInterval(() => {
  const cutoff = Date.now() - SESSION_TTL_MS;
  for (const [id, s] of sessions) if (s.touched < cutoff) sessions.delete(id);
}, 10 * 60 * 1000).unref();

function getLang(value) {
  return LANGS.includes(value) ? value : 'ta';
}

// ---- API ----
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/config', (req, res) => {
  res.json({
    ai: llm.isConfigured(),
    mode: llm.isConfigured() ? 'Claude understanding on' : 'Demo mode: AI key not set, using built-in rules',
    languages: LANGS,
    caseTypes: Object.fromEntries(Object.entries(CASE_TYPES).map(([k, v]) => [k, v.label])),
  });
});

app.post('/api/session', (req, res) => {
  const id = crypto.randomUUID();
  const lang = getLang(req.body && req.body.lang);
  const s = newSession(lang);
  s.touched = Date.now();
  sessions.set(id, s);
  res.json({ sessionId: id, say: SAY.greet[lang], stage: s.stage, lang });
});

app.post('/api/turn', async (req, res) => {
  const { sessionId, text, confidence, event, lang } = req.body || {};
  const s = sessions.get(sessionId);
  if (!s) return res.status(404).json({ error: 'Session expired. Please start again.' });
  s.touched = Date.now();
  if (lang) s.lang = getLang(lang);
  try {
    const out = await turn(s, { text, confidence, event });
    if (out.done) {
      const cases = loadCases();
      const saved = { id: crypto.randomUUID().slice(0, 8), lang: s.lang, ...s.case };
      cases.unshift(saved);
      saveCases(cases);
      out.caseId = saved.id;
    }
    res.json(out);
  } catch (err) {
    console.error('[arzi] turn failed', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

app.get('/api/cases', (req, res) => {
  const now = Date.now();
  res.json(loadCases().map((c) => ({
    id: c.id,
    typeLabel: CASE_TYPES[c.type].label,
    org: c.org,
    ref: c.ref,
    amountText: c.amount ? '₹' + Number(c.amount).toLocaleString('en-IN') : null,
    filedAt: c.filedAt,
    escalateAt: c.escalateAt,
    daysLeft: Math.ceil((new Date(c.escalateAt) - now) / 86400000),
    route: route(c, 'en'),
    lang: c.lang,
  })));
});

app.get('/api/cases/:id', (req, res) => {
  const c = loadCases().find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Not found' });
  res.json({ ...publicCase(c), id: c.id, text: toPlainText(c) });
});

app.get('/api/cases/:id/escalation', (req, res) => {
  const c = loadCases().find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Not found' });
  const lang = getLang(c.lang);
  const reminder = {
    en: `${c.org || 'The organisation'} has not replied in 30 days. Your escalation letter is ready.`,
    ta: `${c.org || 'அந்த நிறுவனம்'} 30 நாட்களில் பதில் தரவில்லை. உங்கள் மேல்முறையீட்டு கடிதம் தயார்.`,
    hi: `${c.org || 'संस्था'} ने 30 दिनों में जवाब नहीं दिया। आपका अपील पत्र तैयार है।`,
  }[lang];
  res.json({ say: reminder, lang, letter: escalationLetter(c) });
});

// Demo helper: pretend 30 days have passed, so the escalation reminder can be shown in a demo.
app.post('/api/cases/:id/fast-forward', (req, res) => {
  const cases = loadCases();
  const c = cases.find((x) => x.id === req.params.id);
  if (!c) return res.status(404).json({ error: 'Not found' });
  c.escalateAt = new Date(Date.now() - 1000).toISOString();
  saveCases(cases);
  res.json({ ok: true });
});

// Printable complaint page: the user saves it as PDF from the browser's print dialog.
app.get('/complaint/:id', (req, res) => {
  const c = loadCases().find((x) => x.id === req.params.id);
  if (!c) return res.status(404).send('Complaint not found');
  const k = c.complaint || compose(c);
  const esc = (v) => String(v).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const lang = getLang(c.lang);
  const plain = require('./lib/complaint').summary(c, lang);
  res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(k.subject)}</title><link rel="stylesheet" href="/print.css"></head><body>
<div class="toolbar"><button onclick="window.print()">Save as PDF / Print</button><a href="/">Back to Arzi</a></div>
<section class="plain" lang="${lang}"><h2>${lang === 'en' ? 'In simple words' : lang === 'ta' ? 'எளிய வார்த்தைகளில்' : 'आसान शब्दों में'}</h2><p>${esc(plain)}</p></section>
<article><p><b>To:</b> ${esc(k.to)}</p><p><b>Subject:</b> ${esc(k.subject)}</p>
${k.sections.map((s, i) => `<h3>${i + 1}. ${esc(s.heading)}</h3><p>${esc(s.body).replace(/\n/g, '<br>')}</p>`).join('')}
<h3>Documents to attach</h3><ul>${k.documents.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
${c.consent ? `<p class="consent">Approved by the complainant by voice on ${esc(new Date(c.consent.at).toLocaleString('en-IN'))} ("${esc(c.consent.phrase)}").</p>` : ''}
<p class="note">Prepared with Arzi. The complainant submits this complaint themselves. This is not legal advice.</p></article>
</body></html>`);
});

app.listen(PORT, () => {
  console.log(`Arzi is running on http://localhost:${PORT}  (${llm.isConfigured() ? 'Claude key set' : 'demo mode: no AI key'})`);
});

module.exports = { formatDate };
