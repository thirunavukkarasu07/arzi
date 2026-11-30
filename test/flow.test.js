// End-to-end conversation tests in demo mode (no AI key). Run: npm test
delete process.env.ANTHROPIC_API_KEY;
const assert = require('assert');
const { newSession, turn } = require('../lib/conversation');
const X = require('../lib/extract');

async function talk(lang, lines) {
  const s = newSession(lang);
  const log = [];
  let out;
  for (const line of lines) {
    out = await turn(s, typeof line === 'string' ? { text: line } : line);
    log.push(`  user: ${line.text ?? line}\n  arzi: ${out.say}`);
  }
  return { s, out, log };
}

(async () => {
  // Extraction basics
  assert.strictEqual(X.collapseSpokenDigits('my number is 4 5 1 2 7'), 'my number is 45127');
  assert.strictEqual(X.extractRef('policy number four five one two seven eight'), '451278');
  assert.strictEqual(X.extractAmount('they cut ₹2,500 from my account'), 2500);
  assert.strictEqual(X.extractAmount('claim of 1.5 lakh rupees'), 150000);
  assert.strictEqual(X.extractAmount('this happened 2 years ago'), null);
  assert.strictEqual(X.classify('என் பென்ஷன் மூன்று மாதமாக வரவில்லை'), 'pension');
  assert.strictEqual(X.classify('मेरा बीमा क्लेम रिजेक्ट हो गया'), 'insurance');
  assert.strictEqual(X.detectIntent('ஆம்'), 'yes');
  assert.strictEqual(X.detectIntent('not correct'), 'no');
  assert.strictEqual(X.detectIntent('wait change the date'), 'change');
  assert.deepStrictEqual(X.matchOrgs('indian', 'bank').sort(), ['Indian Bank', 'Indian Overseas Bank']);
  assert.strictEqual(X.maskIfAccount('123456789012', 'my account number'), 'XXXX9012');

  // 1. English insurance claim, full flow with read-back and consent
  let r = await talk('en', [
    "My mother's hospital claim was rejected by Star Health, they said papers were incomplete",
    '4 5 1 2 7 8 9', 'yes',
    '12 October 2026',
    '85,000 rupees', 'yes',
    'Pay the claim amount',
    'yes',
  ]);
  console.log('Insurance (en):\n' + r.log.join('\n'));
  assert.strictEqual(r.out.done, true);
  assert.strictEqual(r.s.case.org, 'Star Health');
  assert.strictEqual(r.s.case.ref, '4512789');
  assert.strictEqual(r.s.case.amount, 85000);
  assert.ok(r.s.case.consent && r.s.case.escalateAt);
  assert.strictEqual(r.s.case.complaint.to, 'Grievance Redressal Officer of Star Health');

  // 2. Tamil bank refund with an unclear bank name and a misheard number corrected
  r = await talk('ta', [
    'யுபிஐ பணம் கட் ஆச்சு ஆனா வரல, ₹2500',
    'இந்தியன்', 'இரண்டாவது',
    '9 8 7 6 5', 'இல்லை, 9 8 7 6 4', 'ஆம்',
    'நேற்று',
    'பணத்தை திருப்பி தர வேண்டும்',
    'ஆம்',
  ]);
  console.log('\nBank (ta):\n' + r.log.join('\n'));
  assert.strictEqual(r.out.done, true);
  assert.strictEqual(r.s.case.type, 'bank');
  assert.strictEqual(r.s.case.org, 'Indian Overseas Bank');
  assert.strictEqual(r.s.case.ref, '98764');
  assert.strictEqual(r.s.case.amount, 2500);
  assert.strictEqual(r.s.case.complaint.sections[5].heading, 'Reply needed by');

  // 3. Hindi pension, story unclear at first, noise, silence, and a change at review
  r = await talk('hi', [
    'मुझे बहुत परेशानी है',
    'पेंशन',
    { text: 'kuch', confidence: 0.2 },
    { event: 'silence' },
    'रेलवे',
    '1 2 3 4 5 6', 'हाँ',
    'अगस्त से',
    '18000', 'हाँ',
    'मेरी पेंशन फिर से शुरू हो',
    'बदलो तारीख',
    'जुलाई से',
    'हाँ',
  ]);
  console.log('\nPension (hi):\n' + r.log.join('\n'));
  assert.strictEqual(r.out.done, true);
  assert.strictEqual(r.s.case.org, 'Railways');
  assert.strictEqual(r.s.case.date, 'जुलाई से');
  assert.ok(r.s.case.complaint.to.startsWith('CPGRAMS'));

  // 4. Story with a bare amount and no "rupees"; a low-confidence "yes" is still accepted
  r = await talk('en', [
    "my mother's Hospital claim was rejected by Star Health the claim was 85000",
    '4 5 1 2 7 8 9', { text: 'yes', confidence: 0.12 },
    'three days ago', 'pay the claim', 'yes',
  ]);
  console.log('\nBare amount (en):\n' + r.log.join('\n'));
  assert.strictEqual(r.out.done, true);
  assert.strictEqual(r.s.case.amount, 85000);
  assert.strictEqual(r.s.case.ref, '4512789');
  assert.strictEqual(X.extractFromStory('Star Health rejected my claim, policy number 4512789').org, 'Star Health');

  // 5. Unsupported problem
  r = await talk('en', ['My neighbour is playing loud music', 'no idea']);
  assert.strictEqual(r.out.stage, 'unsupported');

  console.log('\nAll tests passed.');
})().catch((e) => { console.error(e); process.exit(1); });
