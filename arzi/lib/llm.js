// Arzi — optional AI understanding with Claude.
// If ANTHROPIC_API_KEY is not set, Arzi runs in demo mode with rule-based understanding only.

const API_URL = 'https://api.anthropic.com/v1/messages';

function isConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_API_KEY.trim());
}

const SYSTEM = `You help people in India file grievances. You receive what a person said (Tamil, Hindi, English or mixed).
Return ONLY a JSON object with these keys:
"type": one of "insurance", "pension", "bank", or null if it is none of these,
"org": the organisation the complaint is against, or null,
"ref": policy / PPO / transaction / complaint number exactly as spoken (digits only, no spaces), or null,
"date": when it happened, as said, or null,
"amount": amount in rupees as a number, or null,
"outcome": what the person wants done, in English, or null,
"happened_en": a neutral, factual 2-3 sentence English account of what happened, in first person.
Never guess a value that was not said. Use null instead.`;

async function understand(story) {
  if (!isConfigured()) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY.trim(),
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: process.env.ARZI_MODEL || 'claude-sonnet-5-5',
        max_tokens: 600,
        system: SYSTEM,
        messages: [{ role: 'user', content: story }],
      }),
    });
    if (!res.ok) {
      console.warn(`[arzi] Claude API returned ${res.status}; falling back to rules.`);
      return null;
    }
    const data = await res.json();
    const text = (data.content || []).map((c) => c.text || '').join('');
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    return JSON.parse(json);
  } catch (err) {
    console.warn(`[arzi] Claude call failed (${err.message}); falling back to rules.`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { isConfigured, understand };
