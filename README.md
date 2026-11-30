# Arzi — file any complaint just by speaking

**Voice-first grievance assistant for India.** Built for *India Runs on Voice*, the Scaler × Wispr Flow hackathon.
**Theme:** Public infrastructure and civic services.

When an insurance claim is rejected, a pension stops, or a bank refund never arrives, the only way to fight back is a written complaint: an English form with category codes, reference numbers and the right office to approach. People who can't type, or who aren't comfortable in English, give up or pay a middleman.

With Arzi they just talk, in **Tamil, English or Hindi**. Arzi asks the follow-up questions a caseworker would ask, reads numbers back digit by digit, picks the right forum from a fixed rulebook, and writes a properly structured complaint. It reads the complaint back, records the person's spoken "yes", and reminds them to escalate if no reply comes in 30 days.

---

## Run it (one command)

```bash
docker compose up --build
```

Open **http://localhost:3000** in **Google Chrome** and allow the microphone.

- **No API keys are needed.** Without a key Arzi runs in *demo mode*, using built-in rules for the three supported complaint types. The banner at the top says "AI key not set".
- **Optional:** to turn on Claude for free-form understanding and English translation of the story, copy `.env.example` to `.env` and add `ANTHROPIC_API_KEY`. Then run `docker compose up --build` again.

Without Docker: `npm install && npm start` (Node 18 or newer).

## Try this script (about 1 minute)

Choose **English**, tap the orange mic (or press the space bar), and say:

1. *"My mother's hospital claim was rejected by Star Health. The claim was eighty five thousand rupees."*
2. Arzi asks for the policy number. Say *"4 5 1 2 7 8 9"*. It reads it back digit by digit; say *"yes"*.
3. *"Twelfth October"* for the date.
4. *"Pay the full claim amount"* for the request.
5. Arzi tells you where the complaint goes (Star Health's grievance officer, then the Insurance Ombudsman), reads a summary and shows the complaint. Say *"yes"*.
6. Open the complaint (Save as PDF). In **My complaints**, tap **Demo: skip 30 days**, then **Hear reminder and letter** to see the escalation letter.

In Tamil, try: *"யுபிஐ பணம் கட் ஆச்சு ஆனா வரல, 2500 ரூபாய்"*, then *"இந்தியன்"*. Arzi asks: Indian Bank or Indian Overseas Bank?

No microphone? Use **⌨ Type instead**. The same conversation works by text.

## What the prototype does

| Step | What the user says | What Arzi does |
|---|---|---|
| Story | Their problem, in their own words | Detects the complaint type (insurance / pension / bank) and pulls out organisation, number, date, amount |
| Follow-up | Short answers | Asks one question at a time, at most six, in the user's language |
| Read-back | "yes" / "no, it's 98764" | Reads numbers and amounts back digit by digit before accepting them |
| Unclear name | "Indian" | Offers the two closest matches |
| Route | — | Picks the forum from a fixed table in `lib/rules.js` and explains why in one sentence |
| Complaint | — | Writes it in six sections: what was promised, what happened, proof, impact, request, reply-by date |
| Consent | "yes" / "ஆம்" / "हाँ" | Saves the spoken yes with a timestamp. Nothing is final without it |
| Track | — | "My complaints" shows a 30-day countdown, then a voice reminder with the escalation letter ready |

### When things go wrong
- **Noise / low confidence** (below 0.3; yes/no answers and numbers are always accepted): "I couldn't hear clearly. Please move closer and say it again." After two failures it offers typing, or asks a helper to speak.
- **Silence:** "Take your time. Tap the mic when you're ready."
- **Mixed languages:** Tamil-English and Hindi-English mixes are understood. Tamil and Devanagari digits and spoken number words ("four five one") are converted.
- **Corrections at any point:** "wait, change the date" reopens just that field.
- **Unsupported problems:** Arzi says so plainly, keeps the story, and points to the National Consumer Helpline.
- **Privacy:** account numbers are stored as the last four digits only. Aadhaar is never asked for.
- **No invented law:** forums and timelines come only from `lib/rules.js`.

### Routing table (`lib/rules.js`)
| Complaint | First | Then |
|---|---|---|
| Rejected insurance claim | Insurer's Grievance Redressal Officer | Insurance Ombudsman, if no reply in 30 days |
| Bank refund not received | Bank's grievance cell | RBI Ombudsman, if not resolved in 30 days |
| Central government pension stopped | CPGRAMS directly | CPGRAMS appeal |

## How it is built

```
server.js            Express server: sessions, API, saved complaints, printable complaint page
lib/rules.js         The rulebook: complaint types, routing, every sentence Arzi says in ta/en/hi
lib/extract.js       Rule-based understanding: type, organisation, numbers, amounts, dates, yes/no/change
lib/conversation.js  The voice conversation as a step-by-step state machine
lib/complaint.js     Complaint writer, plain-language summary, escalation letter
lib/llm.js           Optional Claude understanding (skipped when no key is set)
public/              Voice UI: Web Speech API for listening and speaking, no build step
test/flow.test.js    End-to-end conversation tests in all three languages (npm test)
```

- **Speech:** the browser's built-in Web Speech API (`ta-IN`, `en-IN`, `hi-IN`) for recognition and speech output. Free, no key, works best in Chrome.
- **Understanding:** built-in rules by default. With `ANTHROPIC_API_KEY`, Claude extracts fields from free-form stories and writes a neutral English account. If the API fails, Arzi falls back to rules automatically.
- **Storage:** a JSON file in a Docker volume (`/app/data`), enough for a prototype.

## Roadmap (Round 3)
- WhatsApp voice notes and a plain phone-call line, so it works on basic phones.
- Photograph the rejection letter: OCR reads it and explains it in the user's language.
- More complaint types (ration card, electricity, telecom) and more languages.
- Assisted mode for Common Service Centre operators.

---
Arzi helps people write and track their own complaints. The person always submits it themselves. It is not legal advice.
