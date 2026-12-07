// KI-Zielklärung und Antwort für eingetippte Situationen. Bewusst geöffnete
// vorbereitete Situationsseiten bleiben lokal. Gesendet wird
// der eingegebene Satz (höchstens 200 Zeichen) und Sprache/Anrede. Bei aktiviertem
// Web-Zugang prüft der Server zusätzlich das Firebase-Konto und das Antwortkontingent.
// Teilen schickt allein die bereinigte Fassung der KI (mit Sprachkürzel außer Deutsch) zurück.
// Der Server (Demenz Coach, Firebase) prüft Notfälle, fragt OpenAI ohne
// Speicherung (store: false) und gibt nur geprüfte, kurze Antworten zurück.
(function (root) {
  const endpoint = root.SITE_BRAND?.backend?.translatorEndpoint || 'https://europe-west1-dementica-df17b.cloudfunctions.net/api/v1/translator-web';
  // Spinoff-Marke für gemeinsame Vorschau-Adressen (workers.dev mit ?marke=). Eigene Domains bestimmt der Server selbst. Demenz sendet nichts.
  const brandQuery = root.SITE_BRAND?.id && root.SITE_BRAND.id !== 'demenz' ? `&brand=${encodeURIComponent(root.SITE_BRAND.id)}` : '';
  const outcomesContract = 'outcomes-v1';
  // Englische Seiten (<html lang="en">) bitten um eine englische Antwort. Deutsch schickt kein Sprachfeld.
  const language = typeof document !== 'undefined' && /^en(?:-|$)/i.test(document.documentElement?.lang || '') ? 'en' : '';
  // Exact server templates approved independently; arbitrary medical text is not
  // promoted to a trusted general-information panel.
  const generalSafetyTexts = Object.freeze({
    de: 'Allgemeine Warnzeichen bei Schluckproblemen sind Husten oder Verschlucken beim Essen oder Trinken sowie eine feucht oder gurgelnd klingende Stimme oder Atemprobleme nach dem Essen oder Trinken. Schluckprobleme gehören ärztlich oder durch entsprechend qualifiziertes Fachpersonal abgeklärt. Bei schwerer Atemnot, fehlender Atmung oder Bewusstlosigkeit ruf sofort den örtlichen Notruf.',
    en: 'General warning signs of swallowing difficulties include coughing or choking when eating or drinking, or a wet or gurgly voice or breathing problems after eating or drinking. Swallowing difficulties need assessment by a doctor or appropriately qualified professional. If the person has severe trouble breathing, is not breathing or becomes unconscious, call the local emergency number immediately.'
  });
  const generalSafetyInfo = value => value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).sort().join(',') === 'text,topic' && value.topic === 'swallowing'
    && value.text === generalSafetyTexts[language || 'de'] ? { topic: 'swallowing', text: value.text } : null;
  const validFixedSafety = value => value?.kind === 'safety' && (value.safetyLevel === 'urgent'
    || value.safetyLevel === 'concern' && typeof value.message === 'string' && value.message.trim().length > 0);

  // Fehler-Zähler (28. Nov 2026, Daniel: „Tracke solche Fehler auch, damit wir sie beheben können“).
  // Gesendet werden nur Art und Seitenpfad, ohne Satz, Antwort, Kennung oder Konto. Der Server zählt Summen je Tag
  // (backend/client-error-counter.mjs im App-Repo). Je Seitenaufruf jede Art höchstens einmal, insgesamt höchstens 8.
  const faultEndpoint = endpoint.replace(/\/v1\/translator-web$/u, '/v1/client-error');
  const reportedFaults = new Set();
  const reportFault = kind => {
    try {
      const value = String(kind || '').toLowerCase().replace(/[^a-z0-9_]+/gu, '_').replace(/^_+|_+$/gu, '').slice(0, 60);
      if (!value || reportedFaults.has(value) || reportedFaults.size >= 8 || typeof fetch !== 'function') return;
      reportedFaults.add(value);
      const page = String(root.location?.pathname || '/').slice(0, 120);
      fetch(faultEndpoint, { method: 'POST', body: JSON.stringify({ kind: value, page }), keepalive: true,
        credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
    } catch { /* Zählen darf die Seite nie stören */ }
  };
  const errorCode = value => /^[a-z_]{1,40}$/u.test(String(value || '')) ? value : 'unknown';
  // Skriptfehler unserer eigenen Dateien (nicht von Fremdskripten): Art = js_<dateiname>.
  root.addEventListener?.('error', event => {
    try {
      const file = String(event?.filename || '');
      if (!file.startsWith(root.location.origin + '/')) return;
      reportFault('js_' + file.split('?')[0].split('/').pop().replace(/\.js$/u, ''));
    } catch { /* nie stören */ }
  });

  const normalizedText = text => String(text).normalize('NFC').trim();
  const bodyFor = (text, { formal = false, goal, previous } = {}) => ({ text,
    formal: language === 'en' ? false : formal === true, ...(language ? { language } : {}), ...(goal ? { goal } : {}),
    ...(typeof previous === 'string' && previous ? { previous } : {}),
    // Daniel 7. Dez: Die Antwort nach der Zielwahl darf wieder die anonyme, von der KI bereinigte Fassung
    // speichern (unter der Antwort sichtbar, mit „Nicht speichern“). Zielvorschläge, Nachfragen und
    // Antworten ohne Ziel speichern nichts.
    ...(goal && !(typeof previous === 'string' && previous) ? {} : { share: false }) });
  // Nachfragen (Text „Situation: „…“ Nachfrage: …“) schicken die zuletzt gezeigte Antwort als „previous“ mit (höchstens 400 Zeichen),
  // damit die KI sich nicht wiederholt. Nur im Speicher, nur bei Nachfragen.
  const followUpPattern = /^Situation: „[\s\S]*“ (?:Nachfrage|Follow-up): /u;
  let lastAnswer = '';
  const previousFrom = result => {
    const clean = value => typeof value === 'string' ? value.normalize('NFC').replace(/\s+/gu, ' ').trim() : '';
    const doLabel = language === 'en' ? ' Do: ' : ' Tun: ';
    let text = '';
    if (result?.kind === 'answer' && Array.isArray(result.phrases)) text = result.phrases.map(clean).filter(Boolean).join(' ') + (clean(result.nextStep) ? doLabel + clean(result.nextStep) : '');
    else if (result?.kind === 'self_support' && Array.isArray(result.steps)) text = result.steps.map(clean).filter(Boolean).join(' ') + (clean(result.nextStep) ? doLabel + clean(result.nextStep) : '');
    else if (result?.kind === 'clarification') text = clean(result.question);
    return Array.from(text.trim()).slice(0, 400).join('');
  };
  const remember = result => { const text = previousFrom(result); if (text) lastAnswer = text; };
  const previousFor = text => followUpPattern.test(text) ? lastAnswer : '';
  // Shared by goals and answers: transmit the complete normalized text or reject it.
  const requestIssue = (text, options = {}) => {
    const value = normalizedText(text);
    if (Array.from(value).length > 200) return 'text_too_long';
    if (new TextEncoder().encode(JSON.stringify(bodyFor(value, options))).byteLength > 2048) return 'body_too_large';
    return '';
  };
  // Optional answer-link chain: send the previous proof, report the new one. Both stay in memory only.
  const snapshotHeaders = snapshot => typeof snapshot?.context === 'string' && snapshot.context ? { 'X-Translator-Snapshot-Context': snapshot.context } : {};
  const reportSnapshot = (snapshot, response) => {
    if (typeof snapshot?.onResult !== 'function') return;
    try { snapshot.onResult({ proof: response.headers.get('X-Translator-Snapshot-Proof') || null, error: response.headers.get('X-Translator-Snapshot-Error') || null }); } catch { /* sharing never blocks care */ }
  };
  let lastFault = '';
  const ask = async (text, options = {}) => {
    lastFault = '';
    const result = await askOnce(text, options);
    if (lastFault) reportFault(lastFault);
    remember(result); return result;
  };
  const askOnce = async (text, { formal = false, correctionOf = "", requestID = "", goal, snapshot } = {}) => {
    const accessContext = root.DemenzKiFreigabe?.createAccessContext?.();
    const finish = result => root.DemenzKiFreigabe?.bindAccessResult?.(result, accessContext) || result;
    const value = normalizedText(text);
    const previous = previousFor(value);
    const issue = requestIssue(value, { formal, goal, previous });
    if (issue) return { kind: 'error', reason: issue };
    const payload = bodyFor(value, { formal, goal, previous });
    if (!requestID && root.DemenzKiFreigabe?.enabled()) requestID = root.crypto.randomUUID();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const send = async (fresh = false) => fetch(endpoint + '?response_contract=clarification-v1&goal_contract=' + outcomesContract + brandQuery, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json', ...await root.DemenzKiFreigabe?.requestContext({ requestID, accessContext, fresh }), ...(correctionOf ? { 'X-Translator-Correction-Of': correctionOf } : {}), ...snapshotHeaders(snapshot) },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      let response = await send();
      // 28. Nov 2026: War die Anmeldung im Browser noch nicht fertig, sagt der Server 401 (nichts wurde verbraucht).
      // Dann einmal mit frischem Ausweis neu fragen, statt die Fehlerkarte zu zeigen.
      if (response.status === 401 && root.DemenzKiFreigabe?.enabled()) {
        const first = await response.clone().json().catch(() => ({}));
        if (first.code === 'authentication_required') { reportFault('answer_auth_retry'); response = await send(true); }
      }
      if (response.status === 429) { lastFault = 'answer_busy'; return { kind: 'error', reason: 'busy' }; }
      if (response.ok) reportSnapshot(snapshot, response);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        if (!['signup_required', 'payment_required'].includes(error.code)) lastFault = `answer_${response.status}_${errorCode(error.code)}`;
        if ([401, 402, 409, 410, 503].includes(response.status) && ['signup_required', 'payment_required', 'authentication_required', 'access_unavailable', 'request_in_progress', 'request_completed', 'correction_unavailable', 'answer_recovery_credit', 'answer_unavailable'].includes(error.code)) return finish({ kind: 'access', reason: error.code, access: error.access });
        return { kind: 'error', reason: 'unavailable' };
      }
      const result = await response.json();
      const hasText = (value) => typeof value === 'string' && value.trim().length > 0;
      const receivedGeneralInfo = generalSafetyInfo(result?.generalSafetyInfo);
      const invalid = () => (lastFault = 'answer_invalid', { kind: 'error', reason: 'unavailable', safetyLevel: result?.safetyLevel,
        safetyMessage: hasText(result?.safetyMessage) ? result.safetyMessage : '',
        ...(receivedGeneralInfo ? { generalSafetyInfo: receivedGeneralInfo } : {}) });
      if (!result || typeof result.kind !== 'string') return invalid();
      if (result.kind === 'safety') return validFixedSafety(result) ? result : { kind: 'error', reason: 'unavailable' };
      if (Object.hasOwn(result, 'generalSafetyInfo') && !generalSafetyInfo(result.generalSafetyInfo)) return invalid();
      if (result.kind === 'clarification') {
        const within = (value, min, max) => hasText(value) && Array.from(value.normalize('NFC').trim()).length >= min && Array.from(value.normalize('NFC').trim()).length <= max;
        if (!within(result.question, 3, 180) || !result.question.trim().endsWith('?')
          || !within(result.meaning, 12, 420) || !within(result.nextStep, 8, 300)
          || result.safetyLevel !== 'standard' || result.safetyMessage !== null
          || ['phrases', 'avoid', 'share', 'publicSentence', 'requestID'].some(key => Object.hasOwn(result, key))) return invalid();
        return finish({ ...result, question: normalizedText(result.question), meaning: normalizedText(result.meaning), nextStep: normalizedText(result.nextStep) });
      }
      if (result.kind === 'self_support') {
        if (!hasText(result.meaning) || !hasText(result.avoid) || !hasText(result.nextStep)
          || !Array.isArray(result.steps) || result.steps.length < 1 || result.steps.length > 3 || !result.steps.every(hasText)
          || Object.hasOwn(result, 'phrases') || result.safetyLevel !== 'standard' || result.safetyMessage !== null) return invalid();
        return finish(result);
      }
      if (result.kind === 'answer') {
        const usable = hasText(result.meaning) && hasText(result.avoid)
          && Array.isArray(result.phrases) && result.phrases.length > 0 && result.phrases.every(hasText)
          && (result.nextStep == null || typeof result.nextStep === 'string')
          && (result.safetyMessage == null || typeof result.safetyMessage === 'string')
          && (result.safetyLevel == null || ['standard', 'concern', 'urgent'].includes(result.safetyLevel));
        // Eine beschädigte Antwort ist kein Erfolg. Bereits empfangene Sicherheitssignale
        // bleiben für die Fehleransicht erhalten; fehlende Beratung wird nicht ergänzt.
        if (!usable) return invalid();
      }
      // Alle Antworttypen benutzen denselben Textvertrag, auch error/off_topic
      // oder unbekannte Typen mit einem bereits empfangenen Sicherheitssignal.
      return finish({ ...result, safetyMessage: hasText(result.safetyMessage) ? result.safetyMessage : '' });
    } catch (error) {
      lastFault = error?.name === 'AbortError' ? 'answer_timeout' : 'answer_network';
      return { kind: 'error', reason: 'unavailable' };
    } finally {
      clearTimeout(timer);
    }
  };

  // Freiwillig und erst nach Antippen von „Anonym teilen“: Zurück geht nur die von der KI
  // bereinigte Fassung samt Server-Prüfzeichen, nie der eingegebene Satz.
  // Andere Sprachen als Deutsch schicken ihr Kürzel mit (der Server prüft es mit dem Prüfzeichen).
  const share = async ({ sentence, token, language: shareLanguage, undo = false } = {}) => {
    if (typeof sentence !== 'string' || typeof token !== 'string') return false;
    const payload = { sentence, token };
    if (typeof shareLanguage === 'string' && shareLanguage !== 'de') payload.language = shareLanguage;
    if (undo === true) payload.undo = true;
    try {
      const response = await fetch(`${endpoint}/share`, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return response.ok;
    } catch {
      return false;
    }
  };

  const askGoals = async (text, { formal = false, snapshot } = {}) => {
    const textValue = normalizedText(text);
    const previous = previousFor(textValue);
    const issue = requestIssue(textValue, { formal, previous });
    if (issue) return { kind: 'error', reason: issue };
    // Die Anmeldung schon jetzt starten: Während die Ziele laden, wird der Ausweis für die Antwort fertig.
    root.DemenzKiFreigabe?.warm?.();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(`${endpoint}/goals?goal_contract=${outcomesContract}${brandQuery}`, { method: 'POST', mode: 'cors', credentials: 'omit',
        referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/json', ...snapshotHeaders(snapshot) },
        body: JSON.stringify(bodyFor(textValue, { formal, previous })), signal: controller.signal });
      if (response.ok) reportSnapshot(snapshot, response);
      if (!response.ok) { reportFault(`goals_${response.status}`); return { kind: 'error', reason: response.status === 429 ? 'busy' : 'unavailable' }; }
      const value = await response.json();
      if (validFixedSafety(value)) return value;
      if (value && Object.hasOwn(value, 'generalSafetyInfo') && !generalSafetyInfo(value.generalSafetyInfo)) return { kind: 'error', reason: 'unavailable' };
      // Accept both generations during the coordinated Site/API rollout.
      const ids = ['choice_1','choice_2','choice_3','act_now','prepare_talk','rephrase','understand','organize','self_care'];
      if (value?.contract === outcomesContract) {
        if (value.kind === 'off_topic') return value;
        if (value.kind === 'goal_clarification') return typeof value.question === 'string' && value.question.trim().endsWith('?')
          && Array.from(value.question.normalize('NFC').trim()).length >= 3 && Array.from(value.question.normalize('NFC').trim()).length <= 200 && Array.isArray(value.goals) && value.goals.length === 0
          ? value : { kind: 'error', reason: 'unavailable' };
        if (value.kind !== 'goals' || !['explicit','guessed'].includes(value.selectionMode) || !Array.isArray(value.goals)
          || value.goals.length < 1 || value.goals.length > (value.selectionMode === 'explicit' ? 1 : 3)
          || value.goals.some(g => !ids.includes(g?.goal) || typeof g.label !== 'string' || !g.label.trim() || Array.from(g.label.normalize('NFC').trim()).length > 64)
          || new Set(value.goals.map(g => g.goal)).size !== value.goals.length
          || new Set(value.goals.map(g => g.label.normalize('NFC').trim().toLocaleLowerCase())).size !== value.goals.length) return { kind: 'error', reason: 'unavailable' };
        return value;
      }
      if (value?.contract != null) return { kind: 'error', reason: 'unavailable' };
      if (value?.kind !== 'goals' || !Array.isArray(value.goals)
        || !(value.noSituation === true && value.goals.length === 0 || value.noSituation === false && value.goals.length === 3)
        || value.goals.some(g => !ids.includes(g?.goal) || typeof g.label !== 'string' || !g.label.trim() || g.label.length > 64)
        || new Set(value.goals.map(g => g.goal)).size !== value.goals.length) return { kind: 'error', reason: 'unavailable' };
      return value;
    } catch (error) { reportFault(error?.name === 'AbortError' ? 'goals_timeout' : 'goals_network'); return { kind: 'error', reason: 'unavailable' }; }
    finally { clearTimeout(timer); }
  };
  root.DemenzTranslatorAI = { ask, askGoals, share, requestIssue, generalSafetyInfo, endpoint, remember, reportFault };
})(typeof window !== 'undefined' ? window : globalThis);
