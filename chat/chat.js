// Website-Chat mit Debby (/chat/, Daniel 7. Dez 2026). Seite = /de/ mit allen Abschnitten, oben der Chat statt der Eingabe
// (Daniel: „nicht 1:1 wie WhatsApp“, „in unsere Webseite eingebunden“, „alle Website-Elemente behalten“). Bau: scripts/build-chat-page.mjs. Der Server (/v1/translator-web/chat) antwortet wie der WhatsApp-Bot:
// zwei kurze Nachrichten, am Ende eine offene Frage. Kontingent wie der Übersetzer: 1 Antwort ohne Konto, dann kostenloses
// Konto (Anmelde-Karte im Chat), danach unbegrenzt mit der Angebotsseite als Layer (30 Min Pause, max. 3 am Tag, ki-freigabe.js).
// Der Verlauf liegt nur in diesem Browser (24 Stunden, „Verlauf löschen“ im Menü oder „Löschen“ schreiben).
(() => {
  'use strict';
  const config = window.DEMENZ_ABO_CONFIG || {};
  const gate = config.translatorGate?.endpoint || window.SITE_BRAND?.backend?.translatorEndpoint || 'https://europe-west1-dementica-df17b.cloudfunctions.net/api/v1/translator-web';
  const endpoint = `${gate}/chat`;
  const freigabe = () => window.DemenzKiFreigabe;
  const zaehler = window.DemenzZaehler || { count() {}, once() {} };
  const track = (name, params = {}) => { try { window.DemenzWebExperiments?.track?.(name, params); window.gtag?.('event', name, params); } catch { /* Zählen stört nie */ } };
  const storeKey = 'demenzcoach.chat.v1';
  const keepMs = 24 * 3600 * 1000;
  const log = document.getElementById('log');
  const chat = document.getElementById('chat');
  const form = document.getElementById('form');
  const field = document.getElementById('chat-text');
  const send = document.getElementById('send');
  const status = document.getElementById('status');
  const statusIdle = status.textContent;
  const welcome = 'Hallo! Ich bin Debby, die KI vom Demenz Coach. 💜 Ob ein schwieriger Moment mit deinem Angehörigen mit Demenz oder die Frage, wie du selbst durchhältst: Ich bin da, Tag und Nacht. Was ist gerade los?';

  // ---------- Zustand (nur im Browser) ----------
  let state = { messages: [], context: { earlier: '', question: '', previous: '', opener: '' }, pending: '', at: Date.now() };
  const save = () => { try { state.at = Date.now(); localStorage.setItem(storeKey, JSON.stringify(state)); } catch { /* privater Modus */ } };
  const load = () => {
    try {
      const value = JSON.parse(localStorage.getItem(storeKey) || 'null');
      if (value && Array.isArray(value.messages) && Date.now() - value.at < keepMs) return { ...state, ...value, messages: value.messages.slice(-60) };
    } catch { /* kaputt oder privat */ }
    return null;
  };
  const clearAll = () => { try { localStorage.removeItem(storeKey); } catch {} state = { messages: [], context: { earlier: '', question: '', previous: '', opener: '' }, pending: '', at: Date.now() }; };

  // ---------- Darstellung ----------
  const time = (at) => new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  // Telefonnummern und Links in Debbys Text antippbar machen (nur Text, nie fremdes HTML).
  const richText = (node, text) => {
    const pattern = /(https?:\/\/[^\s)]+[^\s).,!?])|(\b(?:112|116 ?117|0800[ \d]{6,12}\d|0\d{2,4}[ /]?\d{5,9})\b)/gu;
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      node.append(document.createTextNode(text.slice(last, match.index)));
      const link = document.createElement('a');
      link.textContent = match[0];
      link.href = match[1] ? match[1] : `tel:${match[0].replace(/[^\d+]/g, '')}`;
      if (match[1]) { link.target = '_blank'; link.rel = 'noopener'; }
      node.append(link);
      last = match.index + match[0].length;
    }
    node.append(document.createTextNode(text.slice(last)));
  };
  const scrollDown = () => requestAnimationFrame(() => { chat.scrollTop = chat.scrollHeight; });
  const lastBubble = () => [...log.querySelectorAll('.cb-msg')].pop();
  function bubble(message) {
    const { from, text, at = Date.now(), notice = false, failed = false } = message;
    const node = document.createElement('div');
    const previous = lastBubble();
    const first = !previous || !previous.classList.contains(from) || previous.nextElementSibling;
    node.className = `cb-msg ${from}${first ? ' first' : ''}${notice ? ' notice' : ''}${failed ? ' failed' : ''}${message.gate ? ' gate' : ''}`;
    if (from === 'in' && first) { const label = document.createElement('span'); label.className = 'cb-label'; label.textContent = 'Debby · KI'; node.append(label); }
    const body = document.createElement('span');
    body.className = 'cb-text';
    richText(body, String(text));
    const meta = document.createElement('span');
    meta.className = 'cb-meta';
    meta.textContent = time(at);
    node.append(body, meta);
    log.append(node);
    scrollDown();
    return node;
  }
  function addMessage(message, { store = true } = {}) {
    message.at ??= Date.now();
    const node = bubble(message);
    if (store) { state.messages.push(message); save(); }
    return node;
  }
  let typingNode = null;
  const typing = (on) => {
    status.textContent = on ? 'schreibt …' : statusIdle;
    if (on && !typingNode) {
      typingNode = document.createElement('div');
      typingNode.className = 'cb-typing';
      typingNode.setAttribute('aria-label', 'Debby schreibt');
      typingNode.innerHTML = '<i></i><i></i><i></i>';
      log.append(typingNode); scrollDown();
    } else if (!on && typingNode) { typingNode.remove(); typingNode = null; }
  };
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  function card(node) {
    if (!node) return;
    for (const old of log.querySelectorAll('.cb-card')) old.remove();
    const holder = document.createElement('div');
    holder.className = 'cb-card';
    holder.append(node);
    log.append(holder); scrollDown();
  }

  // ---------- Angebot und Anmeldung ----------
  async function openOffer(where) {
    try {
      const { openFunnelLayer } = await import('/abo/funnel-layer.js');
      if (document.querySelector('dialog[open]')) return;
      const layer = openFunnelLayer({ paywall: true, returnFocus: field });
      if (layer) { zaehler.once('chat_offer'); track('chat_offer', { where }); }
    } catch { location.href = '/start/?direkt=1&src=chat'; }
  }
  // Öffnet sich die Angebotsseite als Layer (auch über ki-freigabe.js nach einer Antwort), zählt das einmal.
  new MutationObserver(() => { if (document.querySelector('dialog.dc-funnel-layer[open]')) zaehler.once('chat_offer'); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
  function signupCard(sentence) {
    const view = freigabe()?.offerCard?.({ reason: 'signup_required', sentence, delay: 0 });
    if (view) { card(view); zaehler.once('chat_signup'); track('chat_signup_shown'); }
  }

  // ---------- Senden ----------
  let busy = false;
  async function ask(text, { retryNode = null } = {}) {
    busy = true; send.disabled = true;
    const outNode = retryNode || addMessage({ from: 'out', text, at: Date.now() });
    zaehler.count('chat_ask'); track('chat_ask', { follow: state.context.question ? 1 : 0 });
    // Anfrage sofort starten (7. Dez 2026: live erste Antwort zu langsam). Die „schreibt …“-Anzeige kommt kurz danach.
    const requestID = crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    const context = freigabe()?.createAccessContext?.();
    const body = { text, ...Object.fromEntries(Object.entries(state.context).filter(([, value]) => value)) };
    const pending = (async () => {
      let result = null, httpStatus = 0;
      try {
        const request = async (fresh = false) => fetch(endpoint, {
          method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
          headers: { 'Content-Type': 'application/json', ...await (freigabe()?.requestContext?.({ requestID, accessContext: context, fresh }) || {}) },
          body: JSON.stringify(body), signal: AbortSignal.timeout(40000)
        });
        let response = await request();
        if (response.status === 401) { const first = await response.clone().json().catch(() => ({})); if (first.code === 'authentication_required') response = await request(true); }
        httpStatus = response.status;
        result = await response.json().catch(() => null);
        if (result && context) result = freigabe()?.bindAccessResult?.(result, context) || result;
      } catch { result = null; }
      return { result, httpStatus };
    })();
    await wait(400);
    typing(true);
    const { result, httpStatus } = await pending;
    typing(false);
    try {
      if (!result || !Array.isArray(result.messages)) throw new Error('unavailable');
      if (result.kind === 'access') {
        state.pending = text; save();
        addMessage({ from: 'in', text: result.messages[0], gate: true });
        if (result.code === 'payment_required') { card(freigabe()?.offerCard?.({ reason: 'payment_required', value: result.access })); openOffer('payment'); }
        else signupCard(text);
        return;
      }
      if (result.kind === 'failed' || httpStatus >= 400) throw new Error('failed');
      state.pending = '';
      if (result.notice) addMessage({ from: 'in', text: `⚠️ ${result.notice}`, notice: true });
      for (const [index, message] of result.messages.entries()) {
        if (index > 0) { typing(true); await wait(Math.min(1800, 500 + message.length * 6)); typing(false); }
        addMessage({ from: 'in', text: message, notice: result.kind === 'safety' });
      }
      if (result.kind === 'safety') {
        const call = document.createElement('a');
        call.className = 'cb-cta'; call.href = 'tel:112'; call.textContent = '📞 112 anrufen';
        log.append(call); scrollDown();
      }
      if (result.action === 'clear') { clearAll(); setTimeout(() => location.reload(), 1200); return; }
      if (result.action === 'offer') openOffer('price');
      if (result.action === 'refresh') freigabe()?.refresh?.().catch(() => {});
      if (['answer', 'self_support'].includes(result.kind)) {
        state.context = { earlier: result.earlier || '', question: result.question || '', previous: result.previous || '', opener: result.opener || '' };
        save();
        zaehler.once('chat_answer'); track('chat_answer', { styled: result.styled ? 1 : 0, kind: result.kind });
        // Ohne Konto bleibt der Chat nach der ersten Antwort frei (Debby hat gerade gefragt). Die Anmeldung kommt mit der
        // nächsten Nachricht (Server: signup_required). Mit Konto: die Angebotsseite als Layer, mit Pause (ki-freigabe.js).
        if (result.access?.verified === true && result.access?.paid !== true) freigabe()?.afterAnswer?.(result, document, { sentence: text });
        else if (result.access) freigabe()?.accept?.(result.access);
      } else if (result.kind === 'safety' || result.kind === 'clarification' || result.kind === 'off_topic') {
        state.context = { ...state.context, question: '' }; save();
      }
    } catch {
      outNode.classList.add('failed');
      const meta = outNode.querySelector('.cb-meta'); if (meta) meta.textContent = 'Nicht gesendet';
      const retry = document.createElement('button');
      retry.type = 'button'; retry.className = 'cb-retry'; retry.textContent = 'Nochmal senden';
      retry.addEventListener('click', () => { retry.remove(); outNode.classList.remove('failed'); if (meta) meta.textContent = time(Date.now()); if (!busy) ask(text, { retryNode: outNode }); });
      outNode.append(retry);
      addMessage({ from: 'in', text: 'Gerade klappt die Antwort leider nicht. Tippe bei deiner Nachricht auf „Nochmal senden“.' }, { store: false });
    } finally {
      busy = false; send.disabled = false;
    }
  }

  const grow = () => { field.style.height = 'auto'; field.style.height = `${Math.min(field.scrollHeight, 140)}px`; };
  field.addEventListener('input', grow);
  field.addEventListener('keydown', (event) => {
    // Enter sendet auf dem Computer, Umschalt+Enter macht eine neue Zeile. Auf dem Handy bleibt Enter die Senden-Taste der Tastatur.
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy) return;
    const text = field.value.trim() || (state.messages.some((item) => item.from === 'out') ? '' : (window.DcBeispiele?.current?.(field) || ''));
    if ([...text].length < 2) { field.focus(); return; }
    field.value = ''; grow();
    ask(text.slice(0, 200));
  });

  // Menü
  const menu = document.getElementById('menu');
  const list = document.getElementById('menu-list');
  const closeMenu = () => { list.hidden = true; menu.setAttribute('aria-expanded', 'false'); };
  menu.addEventListener('click', (event) => { event.stopPropagation(); list.hidden = !list.hidden; menu.setAttribute('aria-expanded', String(!list.hidden)); });
  document.addEventListener('click', (event) => { if (!list.contains(event.target)) closeMenu(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeMenu(); });
  document.getElementById('clear').addEventListener('click', () => { closeMenu(); clearAll(); location.reload(); });

  // Kacheln der Seite (Will nach Hause …): statt der Übersetzer-Antwort geht der Satz als Nachricht in den Chat.
  let tileSays = {};
  try { tileSays = JSON.parse(document.getElementById('chat-tiles')?.textContent || '{}'); } catch { tileSays = {}; }
  document.addEventListener('click', (event) => {
    const tile = event.target.closest?.('[data-translator-key]');
    const says = tile && tileSays[tile.dataset.translatorKey];
    if (!says || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (phone.matches) enterFull(); else document.getElementById('chat-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    zaehler.once('chat_tile'); track('chat_tile', { tile: tile.dataset.translatorKey.slice(0, 30) });
    if (!busy) ask(`„${says}“ Was sage ich da?`);
  }, true);
  // „Mit deiner Situation ausprobieren“ und andere Knöpfe der Seite führen zum Chat.
  window.DemenzChat = { focus() { if (phone.matches) { enterFull(); field.focus({ preventScroll: true }); return; } document.getElementById('chat-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => field.focus({ preventScroll: true }), 450); } };

  // ---------- Vollbild auf dem Handy ----------
  const box = document.getElementById('chat-box');
  const closeButton = document.getElementById('chat-close');
  const phone = matchMedia('(max-width: 720px)');
  const isFull = () => document.documentElement.classList.contains('cb-full');
  const fit = () => {
    if (!isFull() || !window.visualViewport) return;
    box.style.height = `${Math.round(visualViewport.height)}px`;
    box.style.top = `${Math.round(visualViewport.offsetTop)}px`;
  };
  function enterFull() {
    if (!phone.matches || isFull() || !box) return;
    document.documentElement.classList.add('cb-full');
    closeButton.hidden = false;
    try { history.pushState({ ...(history.state || {}), chatFull: true }, ''); } catch { /* ohne Verlauf */ }
    fit(); scrollDown();
    track('chat_fullscreen');
  }
  function leaveFull({ fromHistory = false } = {}) {
    if (!isFull()) return;
    document.documentElement.classList.remove('cb-full');
    closeButton.hidden = true;
    box.style.height = ''; box.style.top = '';
    field.blur();
    if (!fromHistory && history.state?.chatFull) history.back();
    box.scrollIntoView({ block: 'start' });
  }
  closeButton?.addEventListener('click', () => leaveFull());
  window.addEventListener('popstate', () => leaveFull({ fromHistory: true }));
  window.visualViewport?.addEventListener('resize', () => { fit(); if (isFull()) scrollDown(); });
  window.visualViewport?.addEventListener('scroll', fit);
  field.addEventListener('focus', enterFull);
  log.addEventListener('click', (event) => { if (!event.target.closest('a, button')) enterFull(); });
  phone.addEventListener?.('change', () => { if (!phone.matches) leaveFull(); });

  // ---------- Start ----------
  const restored = load();
  if (restored) {
    state = restored;
    for (const message of state.messages) bubble(message);
  } else {
    addMessage({ from: 'in', text: welcome });
  }
  // Beispiele im leeren Feld wie auf /de/ (eingabe-beispiele.js), nur solange noch nichts geschrieben wurde.
  const attachExamples = () => window.DcBeispiele?.attach?.(field, { prefix: innerWidth < 480 ? '' : 'z. B. ', maxChars: innerWidth < 480 ? 24 : 46 });
  if (!state.messages.some((item) => item.from === 'out')) { if (window.DcBeispiele) attachExamples(); else window.addEventListener('load', attachExamples, { once: true }); }
  zaehler.once('chat_view'); track('chat_view', { restored: restored ? 1 : 0 });
  freigabe()?.warm?.();
  // Nach der Anmeldung (Google im Fenster oder E-Mail-Link zurück auf /chat/): die wartende Nachricht noch einmal senden.
  const resendPending = () => {
    if (!state.pending || busy) return;
    const text = state.pending; state.pending = '';
    zaehler.once('chat_konto');
    // Der Anmelde-Hinweis verschwindet, die wartende Nachricht wird ohne neue Sprechblase noch einmal gesendet.
    state.messages = state.messages.filter((item) => !item.gate); save();
    for (const node of log.querySelectorAll('.cb-card, .cb-msg.gate')) node.remove();
    const outs = [...log.querySelectorAll('.cb-msg.out')];
    const same = outs.reverse().find((node) => node.querySelector('.cb-text')?.textContent === text);
    ask(text, { retryNode: same || null });
  };
  window.addEventListener('demenz-auth-changed', () => setTimeout(async () => {
    try { const access = await freigabe()?.refresh?.(); if (access?.verified || access?.paid) resendPending(); } catch { /* bleibt stehen */ }
  }, 300));
  if (state.pending) freigabe()?.refresh?.().then((access) => { if (access?.verified || access?.paid) resendPending(); }).catch(() => {});
  scrollDown();
})();
