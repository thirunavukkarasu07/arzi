// Arzi — browser side: microphone, speech, and the screens.
// Speech recognition and speech output use the browser's built-in Web Speech API (no key needed).

(() => {
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const SPEECH_LANG = { ta: 'ta-IN', en: 'en-IN', hi: 'hi-IN' };
  const YES_WORD = { ta: 'ஆம்', en: 'yes', hi: 'हाँ' };
  const CHANGE_WORD = { ta: 'மாற்று', en: 'change', hi: 'बदलो' };

  const UI = {
    en: {
      tagline: 'File any complaint just by speaking', tabTalk: 'Talk', tabCases: 'My complaints',
      yes: 'Yes, correct', change: 'Change something', openComplaint: 'Open complaint (PDF)', newComplaint: 'New complaint',
      tapToSpeak: 'Tap to speak', listening: 'Listening… tap again to stop', thinking: 'Arzi is thinking…',
      replay: '🔊 Hear again', typeInstead: '⌨ Type instead', send: 'Send', typeHere: 'Type here…',
      noVoice: 'Voice input is not available in this browser. Please use Chrome, or type below.',
      micBlocked: 'Microphone is blocked. Allow the microphone in the browser, or type below.',
      noCases: 'No complaints yet. Go to Talk and tell Arzi your problem.',
      filed: 'Filed', daysLeft: '{n} days until escalation', escalateNow: 'Time to escalate',
      open: 'Open', simulate: 'Demo: skip 30 days', hearReminder: '🔊 Hear reminder and letter',
      to: 'To', subject: 'Subject', docs: 'Documents to attach', sentTo: 'Goes to',
    },
    ta: {
      tagline: 'பேசினாலே போதும், புகார் தயார்', tabTalk: 'பேசுங்கள்', tabCases: 'என் புகார்கள்',
      yes: 'ஆம், சரி', change: 'மாற்ற வேண்டும்', openComplaint: 'புகாரைத் திற (PDF)', newComplaint: 'புதிய புகார்',
      tapToSpeak: 'பேச அழுத்துங்கள்', listening: 'கேட்கிறேன்… நிறுத்த மீண்டும் அழுத்துங்கள்', thinking: 'யோசிக்கிறேன்…',
      replay: '🔊 மீண்டும் கேள்', typeInstead: '⌨ டைப் செய்', send: 'அனுப்பு', typeHere: 'இங்கே டைப் செய்யுங்கள்…',
      noVoice: 'இந்த பிரவுசரில் குரல் வசதி இல்லை. Chrome பயன்படுத்துங்கள், அல்லது கீழே டைப் செய்யுங்கள்.',
      micBlocked: 'மைக் அனுமதி இல்லை. பிரவுசரில் மைக்கை அனுமதியுங்கள், அல்லது டைப் செய்யுங்கள்.',
      noCases: 'இன்னும் புகார்கள் இல்லை. "பேசுங்கள்" பகுதியில் உங்கள் பிரச்சனையைச் சொல்லுங்கள்.',
      filed: 'பதிவு', daysLeft: 'மேல்முறையீட்டுக்கு இன்னும் {n} நாட்கள்', escalateNow: 'மேல்முறையீடு செய்யும் நேரம்',
      open: 'திற', simulate: 'டெமோ: 30 நாட்கள் தாண்டு', hearReminder: '🔊 நினைவூட்டல், கடிதம் கேள்',
      to: 'பெறுநர்', subject: 'பொருள்', docs: 'இணைக்க வேண்டிய ஆவணங்கள்', sentTo: 'அனுப்பப்படுவது',
    },
    hi: {
      tagline: 'बस बोलिए, शिकायत तैयार', tabTalk: 'बोलिए', tabCases: 'मेरी शिकायतें',
      yes: 'हाँ, सही है', change: 'कुछ बदलना है', openComplaint: 'शिकायत खोलें (PDF)', newComplaint: 'नई शिकायत',
      tapToSpeak: 'बोलने के लिए दबाइए', listening: 'सुन रहा हूँ… रोकने के लिए फिर दबाइए', thinking: 'सोच रहा हूँ…',
      replay: '🔊 फिर से सुनें', typeInstead: '⌨ टाइप करें', send: 'भेजें', typeHere: 'यहाँ टाइप करें…',
      noVoice: 'इस ब्राउज़र में आवाज़ की सुविधा नहीं है। Chrome इस्तेमाल करें, या नीचे टाइप करें।',
      micBlocked: 'माइक की अनुमति नहीं है। ब्राउज़र में माइक की अनुमति दें, या टाइप करें।',
      noCases: 'अभी कोई शिकायत नहीं। "बोलिए" में जाकर अपनी समस्या बताइए।',
      filed: 'दर्ज', daysLeft: 'अपील में {n} दिन बाकी', escalateNow: 'अपील का समय',
      open: 'खोलें', simulate: 'डेमो: 30 दिन आगे', hearReminder: '🔊 याद-दिहानी और पत्र सुनें',
      to: 'प्रति', subject: 'विषय', docs: 'संलग्न करने के दस्तावेज़', sentTo: 'भेजी जाएगी',
    },
  };

  const state = { sessionId: null, lang: 'ta', lastSay: '', listening: false, busy: false, caseId: null };
  const tr = (key, vars = {}) => (UI[state.lang][key] || UI.en[key]).replace(/\{(\w+)\}/g, (_, k) => vars[k]);

  // ---------- speaking ----------
  function speak(text, lang = state.lang) {
    state.lastSay = text;
    if (!('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = SPEECH_LANG[lang];
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang === SPEECH_LANG[lang])
      || window.speechSynthesis.getVoices().find((v) => v.lang && v.lang.startsWith(lang));
    if (voice) u.voice = voice;
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  }

  // ---------- listening ----------
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  let finalText = '';
  let finalConfidence = null;

  function startListening() {
    if (!Recognition) { showTyping(tr('noVoice')); return; }
    if (state.busy) return;
    window.speechSynthesis && window.speechSynthesis.cancel();
    rec = new Recognition();
    rec.lang = SPEECH_LANG[state.lang];
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    finalText = '';
    finalConfidence = null;

    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          finalText += r[0].transcript + ' ';
          finalConfidence = r[0].confidence;
        } else {
          interim += r[0].transcript;
        }
      }
      $('#live').textContent = (finalText + interim).trim();
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech') { stopUi(); send({ event: 'silence' }); }
      else if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { stopUi(); showTyping(tr('micBlocked')); }
      else if (e.error === 'aborted') { stopUi(); }
      else { stopUi(); send({ text: '' }); }
      finalText = '__handled__';
    };
    rec.onend = () => {
      stopUi();
      if (finalText === '__handled__') return;
      const text = finalText.trim();
      if (text) send({ text, confidence: finalConfidence });
      else send({ text: '' });
    };
    rec.start();
    state.listening = true;
    $('#mic').classList.add('on');
    $('#micHint').textContent = tr('listening');
    $('#live').textContent = '';
  }

  function stopListening() { if (rec) rec.stop(); }

  function stopUi() {
    state.listening = false;
    $('#mic').classList.remove('on');
    $('#micHint').textContent = tr('tapToSpeak');
  }

  // ---------- conversation ----------
  function bubble(who, text) {
    const li = document.createElement('li');
    li.className = 'msg ' + who;
    li.textContent = text;
    $('#chat').appendChild(li);
    li.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }

  async function api(path, body) {
    const res = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  async function startSession() {
    $('#chat').innerHTML = '';
    $('#reviewCard').hidden = true;
    $('#doneCard').hidden = true;
    $('.dock').hidden = false;
    const data = await api('/api/session', { lang: state.lang });
    state.sessionId = data.sessionId;
    bubble('bot', data.say);
    speak(data.say);
  }

  async function send(payload) {
    if (state.busy) return;
    if (payload.text) bubble('user', payload.text);
    state.busy = true;
    $('#micHint').textContent = tr('thinking');
    try {
      const out = await api('/api/turn', { sessionId: state.sessionId, lang: state.lang, ...payload });
      bubble('bot', out.say);
      speak(out.say, out.lang);
      if (out.offerText) showTyping();
      $('#reviewCard').hidden = out.stage !== 'review';
      if (out.stage === 'review') renderReview(out.case);
      if (out.done) renderDone(out);
    } catch (err) {
      if (/expired/i.test(err.message)) { await startSession(); } else { bubble('bot', err.message); }
    } finally {
      state.busy = false;
      if (!state.listening) $('#micHint').textContent = tr('tapToSpeak');
    }
  }

  function esc(v) { return String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function renderReview(c) {
    const k = c.complaint;
    if (!k) return;
    $('#reviewType').textContent = c.typeLabel ? (c.typeLabel[state.lang] || c.typeLabel.en) : '';
    $('#reviewRoute').textContent = `${tr('sentTo')}: ${k.to}`;
    $('#reviewBody').innerHTML = `
      <p class="subject"><b>${esc(tr('subject'))}:</b> ${esc(k.subject)}</p>
      ${k.sections.map((s) => `<div class="sec"><h4>${esc(s.heading)}</h4><p>${esc(s.body).replace(/\n/g, '<br>')}</p></div>`).join('')}`;
    $('#reviewCard').scrollIntoView({ behavior: 'smooth' });
  }

  function renderDone(out) {
    state.caseId = out.caseId;
    $('#reviewCard').hidden = true;
    $('#doneCard').hidden = false;
    $('#doneText').textContent = out.say;
    $('#btnOpen').href = '/complaint/' + out.caseId;
    $('.dock').hidden = true;
  }

  function showTyping(message) {
    if (message) bubble('bot', message);
    $('#typeForm').hidden = false;
    $('#typeInput').focus();
  }

  // ---------- my complaints ----------
  async function loadCases() {
    const list = await api('/api/cases');
    const box = $('#caseList');
    $('#escalation').hidden = true;
    if (!list.length) { box.innerHTML = `<p class="empty">${esc(tr('noCases'))}</p>`; return; }
    box.innerHTML = list.map((c) => {
      const due = c.daysLeft <= 0;
      const pct = Math.max(0, Math.min(100, ((30 - c.daysLeft) / 30) * 100));
      return `<article class="case ${due ? 'due' : ''}">
        <div class="case-top"><span class="badge">${esc(c.typeLabel[state.lang] || c.typeLabel.en)}</span>
          <span class="when">${esc(tr('filed'))}: ${new Date(c.filedAt).toLocaleDateString('en-IN')}</span></div>
        <h3>${esc(c.org || '')}</h3>
        <p class="meta">${esc(c.ref || '')} ${c.amountText ? '· ' + esc(c.amountText) : ''}</p>
        <p class="meta">${esc(tr('sentTo'))}: ${esc(c.route.level1)}</p>
        <div class="bar"><span style="width:${pct}%"></span></div>
        <p class="count">${due ? '⚠ ' + esc(tr('escalateNow')) : esc(tr('daysLeft', { n: c.daysLeft }))}</p>
        <div class="case-actions">
          <a class="small" href="/complaint/${c.id}" target="_blank" rel="noopener">${esc(tr('open'))}</a>
          ${due ? `<button class="small warn" data-escalate="${c.id}">${esc(tr('hearReminder'))}</button>`
                : `<button class="small ghost" data-ff="${c.id}">${esc(tr('simulate'))}</button>`}
        </div></article>`;
    }).join('');
  }

  async function showEscalation(id) {
    const data = await api(`/api/cases/${id}/escalation`);
    speak(data.say, data.lang);
    const L = data.letter;
    const box = $('#escalation');
    box.hidden = false;
    box.innerHTML = `<p class="say">🔔 ${esc(data.say)}</p>
      <div class="letter"><p><b>${esc(tr('to'))}:</b> ${esc(L.to)}</p><p><b>${esc(tr('subject'))}:</b> ${esc(L.subject)}</p>
      <p>${esc(L.body).replace(/\n/g, '<br>')}</p></div>`;
    box.scrollIntoView({ behavior: 'smooth' });
  }

  // ---------- wiring ----------
  function applyLanguage() {
    document.documentElement.lang = state.lang;
    $$('[data-i18n]').forEach((el) => { el.textContent = tr(el.dataset.i18n); });
    $('#typeInput').placeholder = tr('typeHere');
    $$('.chip').forEach((c) => c.classList.toggle('on', c.dataset.lang === state.lang));
  }

  $('#mic').addEventListener('click', () => (state.listening ? stopListening() : startListening()));
  $('#replay').addEventListener('click', () => speak(state.lastSay));
  $('#typeToggle').addEventListener('click', () => showTyping());
  $('#typeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('#typeInput').value.trim();
    if (!text) return;
    $('#typeInput').value = '';
    send({ text });
  });
  $('#btnYes').addEventListener('click', () => send({ text: YES_WORD[state.lang] }));
  $('#btnChange').addEventListener('click', () => send({ text: CHANGE_WORD[state.lang] }));
  $('#btnNew').addEventListener('click', startSession);

  $$('.chip').forEach((chip) => chip.addEventListener('click', () => {
    state.lang = chip.dataset.lang;
    applyLanguage();
    // Before the story starts, greet again in the new language; later, just answer in it.
    if ($('#chat').children.length <= 1) startSession();
  }));

  $$('.tab').forEach((tab) => tab.addEventListener('click', () => {
    $$('.tab').forEach((x) => x.classList.toggle('on', x === tab));
    $('#talk').hidden = tab.dataset.view !== 'talk';
    $('#cases').hidden = tab.dataset.view !== 'cases';
    if (tab.dataset.view === 'cases') loadCases();
  }));

  $('#caseList').addEventListener('click', async (e) => {
    const ff = e.target.closest('[data-ff]');
    const escBtn = e.target.closest('[data-escalate]');
    if (ff) { await api(`/api/cases/${ff.dataset.ff}/fast-forward`, {}); loadCases(); }
    if (escBtn) showEscalation(escBtn.dataset.escalate);
  });

  // Space bar toggles the mic on a laptop (handy for demos).
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && document.activeElement.tagName !== 'INPUT' && !$('#talk').hidden) {
      e.preventDefault();
      state.listening ? stopListening() : startListening();
    }
  });

  async function init() {
    applyLanguage();
    if ('speechSynthesis' in window) window.speechSynthesis.onvoiceschanged = () => {};
    try {
      const cfg = await api('/api/config');
      const banner = $('#modeBanner');
      banner.textContent = cfg.ai ? '● ' + cfg.mode : '○ ' + cfg.mode;
      banner.className = 'mode ' + (cfg.ai ? 'ai' : 'demo');
      banner.hidden = false;
    } catch { /* config is informational only */ }
    if (!Recognition) $('#typeForm').hidden = false;
    await startSession();
  }

  init();
})();
