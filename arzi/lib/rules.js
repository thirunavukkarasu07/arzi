// Arzi — the fixed rulebook.
// Everything Arzi says about where a complaint goes comes from this file.
// Arzi never invents a forum or a rule that is not listed here.

const LANGS = ['ta', 'en', 'hi'];

// Order in which Arzi asks for missing details.
const FIELD_ORDER = ['org', 'ref', 'date', 'amount', 'outcome'];

// Fields that are read back digit by digit before Arzi accepts them.
const CRITICAL_FIELDS = ['ref', 'amount'];

const MAX_QUESTIONS = 6;
const ESCALATION_DAYS = 30;

const CASE_TYPES = {
  insurance: {
    label: { en: 'Rejected insurance claim', ta: 'நிராகரிக்கப்பட்ட காப்பீட்டு க்ளைம்', hi: 'अस्वीकृत बीमा दावा' },
    keywords: ['insurance', 'insurer', 'claim', 'policy', 'mediclaim', 'hospital bill', 'tpa',
      'காப்பீடு', 'இன்சூரன்ஸ்', 'க்ளைம்', 'கிளைம்', 'பாலிசி', 'बीमा', 'इंश्योरेंस', 'क्लेम', 'दावा', 'पॉलिसी'],
    refLabel: { en: 'policy number', ta: 'பாலிசி எண்', hi: 'पॉलिसी नंबर' },
    orgLabel: { en: 'insurance company', ta: 'காப்பீட்டு நிறுவனம்', hi: 'बीमा कंपनी' },
    knownOrgs: ['New India Assurance', 'United India Insurance', 'Oriental Insurance', 'National Insurance',
      'LIC', 'Star Health', 'HDFC ERGO', 'ICICI Lombard', 'Niva Bupa', 'Care Health', 'Bajaj Allianz'],
    route: {
      level1: { en: 'Grievance Redressal Officer of {org}', ta: '{org} குறை தீர்ப்பு அலுவலர்', hi: '{org} के शिकायत निवारण अधिकारी' },
      level2: { en: 'Insurance Ombudsman', ta: 'Insurance Ombudsman', hi: 'बीमा लोकपाल (Insurance Ombudsman)' },
    },
    promised: 'Settlement of my claim under policy {ref} with {org}, as per the terms of the policy.',
    documents: ['Policy copy', 'Claim rejection letter', 'Hospital bills and discharge summary', 'Any letters or emails from the insurer'],
  },
  pension: {
    label: { en: 'Stopped pension', ta: 'நிறுத்தப்பட்ட ஓய்வூதியம்', hi: 'रुकी हुई पेंशन' },
    keywords: ['pension', 'pensioner', 'ppo', 'retired', 'retirement', 'life certificate', 'jeevan pramaan',
      'ஓய்வூதியம்', 'பென்ஷன்', 'பென்சன்', 'ஓய்வு', 'पेंशन', 'रिटायर', 'सेवानिवृत्त'],
    refLabel: { en: 'PPO number', ta: 'PPO எண்', hi: 'PPO नंबर' },
    orgLabel: { en: 'department that pays your pension', ta: 'ஓய்வூதியம் வழங்கும் துறை', hi: 'पेंशन देने वाला विभाग' },
    knownOrgs: ['EPFO', 'Railways', 'Defence (SPARSH)', 'Department of Posts', 'Central Government Treasury'],
    route: {
      level1: { en: 'CPGRAMS (Centralised Public Grievance Redress and Monitoring System)', ta: 'CPGRAMS (மத்திய அரசு குறை தீர்ப்பு தளம்)', hi: 'CPGRAMS (केंद्रीय लोक शिकायत पोर्टल)' },
      level2: { en: 'CPGRAMS appeal', ta: 'CPGRAMS மேல்முறையீடு', hi: 'CPGRAMS अपील' },
    },
    direct: true,
    promised: 'Regular monthly payment of my pension under PPO {ref} by {org}.',
    documents: ['PPO copy', 'Bank passbook pages showing the missing payments', 'Life certificate (Jeevan Pramaan) receipt', 'Aadhaar-linked mobile for OTP (do not share the Aadhaar number)'],
  },
  bank: {
    label: { en: 'Bank refund not received', ta: 'வங்கி பணம் திரும்ப வரவில்லை', hi: 'बैंक रिफंड नहीं मिला' },
    keywords: ['bank', 'refund', 'upi', 'atm', 'debited', 'deducted', 'transaction', 'account', 'failed payment',
      'வங்கி', 'பேங்க்', 'ரீஃபண்ட்', 'பணம் போச்சு', 'கணக்கு', 'யுபிஐ', 'बैंक', 'रिफंड', 'खाता', 'पैसे कट', 'यूपीआई'],
    refLabel: { en: 'transaction or complaint number', ta: 'பரிவர்த்தனை அல்லது புகார் எண்', hi: 'लेन-देन या शिकायत नंबर' },
    orgLabel: { en: 'bank', ta: 'வங்கி', hi: 'बैंक' },
    knownOrgs: ['State Bank of India', 'Indian Bank', 'Indian Overseas Bank', 'Canara Bank', 'HDFC Bank',
      'ICICI Bank', 'Axis Bank', 'Bank of Baroda', 'Punjab National Bank', 'Union Bank of India', 'Kotak Mahindra Bank'],
    route: {
      level1: { en: 'Grievance cell of {org}', ta: '{org} குறை தீர்ப்பு பிரிவு', hi: '{org} की शिकायत शाखा' },
      level2: { en: 'RBI Ombudsman', ta: 'RBI Ombudsman', hi: 'RBI लोकपाल (RBI Ombudsman)' },
    },
    promised: 'Refund or credit of the amount of {amount} by {org} for transaction {ref}.',
    documents: ['Bank statement showing the debit', 'Transaction SMS or screenshot', 'Earlier complaint number given by the bank, if any'],
  },
};

// Short aliases people actually say, mapped to the official name.
const ORG_ALIASES = {
  'sbi': 'State Bank of India', 'state bank': 'State Bank of India', 'எஸ்பிஐ': 'State Bank of India', 'ஸ்டேட் பேங்க்': 'State Bank of India', 'स्टेट बैंक': 'State Bank of India', 'एसबीआई': 'State Bank of India',
  'iob': 'Indian Overseas Bank', 'pnb': 'Punjab National Bank', 'bob': 'Bank of Baroda', 'kotak': 'Kotak Mahindra Bank',
  'இந்தியன் வங்கி': 'Indian Bank', 'இந்தியன் பேங்க்': 'Indian Bank', 'கனரா': 'Canara Bank',
  'எல்ஐசி': 'LIC', 'एलआईसी': 'LIC', 'life insurance corporation': 'LIC', 'star health': 'Star Health', 'ஸ்டார் ஹெல்த்': 'Star Health',
  'new india': 'New India Assurance', 'united india': 'United India Insurance', 'oriental': 'Oriental Insurance', 'national insurance': 'National Insurance',
  'pf': 'EPFO', 'provident fund': 'EPFO', 'railway': 'Railways', 'ரயில்வே': 'Railways', 'रेलवे': 'Railways',
  'army': 'Defence (SPARSH)', 'defence': 'Defence (SPARSH)', 'sparsh': 'Defence (SPARSH)', 'post office': 'Department of Posts', 'தபால்': 'Department of Posts', 'डाकघर': 'Department of Posts',
  'treasury': 'Central Government Treasury', 'கருவூலம்': 'Central Government Treasury',
};

// Everything Arzi says, in three languages. {x} placeholders are filled at runtime.
const SAY = {
  greet: {
    en: 'Hello. Tell me your problem in your own words.',
    ta: 'வணக்கம். உங்கள் பிரச்சனையை உங்கள் சொந்த வார்த்தைகளில் சொல்லுங்கள்.',
    hi: 'नमस्ते। अपनी समस्या अपने शब्दों में बताइए।',
  },
  askType: {
    en: 'Is this about an insurance claim, a pension, or a bank refund?',
    ta: 'இது காப்பீட்டு க்ளைம், ஓய்வூதியம், அல்லது வங்கி பணம் பற்றியதா?',
    hi: 'यह बीमा दावे, पेंशन, या बैंक रिफंड के बारे में है?',
  },
  unsupported: {
    en: 'I can help with insurance claims, pensions and bank refunds right now. I have saved your story. For other problems, the National Consumer Helpline can help.',
    ta: 'இப்போது காப்பீடு, ஓய்வூதியம், வங்கி புகார்களுக்கு மட்டும் உதவ முடியும். உங்கள் விவரத்தை சேமித்துள்ளேன். மற்ற பிரச்சனைகளுக்கு National Consumer Helpline உதவும்.',
    hi: 'अभी मैं बीमा, पेंशन और बैंक रिफंड में मदद कर सकता हूँ। आपकी बात सेव कर ली है। दूसरी समस्याओं के लिए National Consumer Helpline मदद करेगी।',
  },
  ask_org: { en: 'Which {orgLabel}?', ta: 'எந்த {orgLabel}?', hi: 'कौन सा {orgLabel}?' },
  ask_ref: {
    en: 'What is your {refLabel}? You can say the digits one by one.',
    ta: 'உங்கள் {refLabel} என்ன? எண்களை ஒவ்வொன்றாகச் சொல்லலாம்.',
    hi: 'आपका {refLabel} क्या है? अंक एक-एक करके बोल सकते हैं।',
  },
  ask_date: { en: 'When did this happen?', ta: 'இது எப்போது நடந்தது?', hi: 'यह कब हुआ?' },
  ask_amount: { en: 'How much money is involved?', ta: 'எவ்வளவு தொகை?', hi: 'कितनी राशि है?' },
  ask_outcome: {
    en: 'What do you want them to do?',
    ta: 'அவர்கள் என்ன செய்ய வேண்டும் என்று எதிர்பார்க்கிறீர்கள்?',
    hi: 'आप चाहते हैं कि वे क्या करें?',
  },
  readback: { en: 'I heard {label}: {value}. Is that correct?', ta: 'நான் கேட்டது, {label}: {value}. இது சரியா?', hi: 'मैंने सुना, {label}: {value}। क्या यह सही है?' },
  disambig: { en: 'Did you mean {a} or {b}?', ta: '{a} அல்லது {b}, எது?', hi: 'क्या आपका मतलब {a} है या {b}?' },
  notHeard: {
    en: "I couldn't hear clearly. Please move closer and say it again.",
    ta: 'தெளிவாக கேட்கவில்லை. அருகில் வந்து மீண்டும் சொல்லுங்கள்.',
    hi: 'साफ़ सुनाई नहीं दिया। पास आकर फिर से बोलिए।',
  },
  offerText: {
    en: 'You can also type it, or ask someone near you to speak.',
    ta: 'நீங்கள் டைப் செய்யலாம், அல்லது அருகில் உள்ளவரை பேசச் சொல்லலாம்.',
    hi: 'आप टाइप भी कर सकते हैं, या पास के किसी व्यक्ति से बोलने को कह सकते हैं।',
  },
  silence: {
    en: "Take your time. Tap the mic when you're ready.",
    ta: 'நேரம் எடுத்துக்கொள்ளுங்கள். தயாரானதும் மைக்கை அழுத்துங்கள்.',
    hi: 'आराम से बोलिए। तैयार हों तो माइक दबाइए।',
  },
  routeTwoStep: {
    en: 'This goes first to the {level1}. If there is no reply in 30 days, we escalate to the {level2}.',
    ta: 'இது முதலில் {level1}க்குச் செல்லும். 30 நாட்களில் பதில் இல்லையென்றால், {level2}-க்கு மேல்முறையீடு செய்வோம்.',
    hi: 'यह पहले {level1} के पास जाएगी। 30 दिनों में जवाब न मिले तो हम {level2} के पास जाएँगे।',
  },
  routeDirect: {
    en: 'Central government pension complaints go directly to CPGRAMS.',
    ta: 'மத்திய அரசு ஓய்வூதிய புகார்கள் நேரடியாக CPGRAMS-க்குச் செல்லும்.',
    hi: 'केंद्र सरकार की पेंशन शिकायतें सीधे CPGRAMS पर जाती हैं।',
  },
  summary: {
    en: 'Your complaint against {org}. {refLabel} {ref}. Amount {amount}. Date {date}. You are asking: {outcome}.',
    ta: '{org} மீது உங்கள் புகார். {refLabel} {ref}. தொகை {amount}. தேதி {date}. நீங்கள் கேட்பது: {outcome}.',
    hi: '{org} के खिलाफ आपकी शिकायत। {refLabel} {ref}। राशि {amount}। तारीख {date}। आप माँग रहे हैं: {outcome}।',
  },
  confirm: {
    en: "Is this correct? Say 'yes', or say 'change'.",
    ta: "இது சரியா? 'ஆம்' என்று சொல்லுங்கள், அல்லது 'மாற்று' என்று சொல்லுங்கள்.",
    hi: "क्या यह सही है? 'हाँ' बोलिए, या 'बदलो' बोलिए।",
  },
  whichChange: {
    en: 'What should I change? Say company, number, date, amount, or request.',
    ta: 'எதை மாற்ற வேண்டும்? நிறுவனம், எண், தேதி, தொகை, அல்லது கோரிக்கை என்று சொல்லுங்கள்.',
    hi: 'क्या बदलूँ? कंपनी, नंबर, तारीख, राशि, या माँग बोलिए।',
  },
  saved: {
    en: 'Your complaint is ready. I will remind you on {escalateDate} if there is no reply.',
    ta: 'உங்கள் புகார் தயார். பதில் வரவில்லையென்றால் {escalateDate} அன்று நினைவூட்டுவேன்.',
    hi: 'आपकी शिकायत तैयार है। जवाब न आया तो मैं {escalateDate} को याद दिलाऊँगा।',
  },
  notProvided: { en: 'not given', ta: 'சொல்லப்படவில்லை', hi: 'नहीं बताया' },
};

// Words people use for yes / no / change, in all three languages.
const INTENT_WORDS = {
  yes: ['yes', 'yeah', 'yep', 'correct', 'right', 'ok', 'okay', 'sure', 'confirm',
    'ஆம்', 'ஆமா', 'ஆமாம்', 'சரி', 'சரிதான்', 'கரெக்ட்', 'aamaa', 'aama', 'sari',
    'हाँ', 'हां', 'हा', 'जी', 'सही', 'ठीक', 'haan', 'han', 'theek'],
  no: ['no', 'nope', 'wrong', 'not correct', 'incorrect', 'இல்லை', 'இல்ல', 'தப்பு', 'தவறு', 'illa', 'नहीं', 'नही', 'गलत', 'ग़लत', 'nahi'],
  change: ['change', 'edit', 'wait', 'correct it', 'மாற்று', 'மாத்து', 'மாற்றம்', 'திருத்து', 'बदलो', 'बदल', 'बदलें', 'सुधार'],
};

// Words that point to a specific field when the user asks to change something.
const FIELD_WORDS = {
  org: ['company', 'bank', 'insurer', 'department', 'name', 'நிறுவனம்', 'வங்கி', 'கம்பெனி', 'துறை', 'कंपनी', 'बैंक', 'विभाग'],
  ref: ['number', 'policy', 'ppo', 'transaction', 'reference', 'எண்', 'நம்பர்', 'பாலிசி', 'नंबर', 'संख्या', 'पॉलिसी'],
  date: ['date', 'day', 'when', 'தேதி', 'நாள்', 'तारीख', 'दिन'],
  amount: ['amount', 'money', 'rupees', 'தொகை', 'பணம்', 'ரூபாய்', 'राशि', 'पैसे', 'रुपये'],
  outcome: ['request', 'want', 'outcome', 'demand', 'கோரிக்கை', 'தேவை', 'माँग', 'मांग', 'चाहिए'],
};

module.exports = {
  LANGS, FIELD_ORDER, CRITICAL_FIELDS, MAX_QUESTIONS, ESCALATION_DAYS,
  CASE_TYPES, ORG_ALIASES, SAY, INTENT_WORDS, FIELD_WORDS,
};
