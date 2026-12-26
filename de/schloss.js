// „Schloss auf der Antwort“ (Daniel, 3. Dez 2026: „Nur /de/, Test 50/50“; seit 16. Dez 2026 für alle).
// Arm b: Der erste Satz der Antwort ist lesbar, der Rest verschwommen mit Schloss. „Kostenlos freischalten“ öffnet das
// bestehende Anmelde-Fenster. Nach der Anmeldung ist die ganze Antwort sichtbar, danach kommt der Kauf-Block wie heute.
// Arm a: alles wie heute (ganze Antwort, Anmelde-Fenster nach 6 s). Nur auf /de/ (verkauf.js lädt dieses Modul).
// Nie gesperrt: Sicherheits- und Notfallhinweise, Antworten zur eigenen Entlastung, Mitglieder und angemeldete Nutzer.
// Die Sperre ist nur Darstellung: Der Text liegt im Browser. Der Server zählt nur Summen je Tag (abo/zaehler.js).
const armKey = 'demenzcoach.schlossTest.v1';
const pendingKey = 'demenzcoach.schlossOffen.v1';
const pendingMaxAge = 24 * 3600000;
const LOCK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
// Unter einer gesperrten Antwort steht nur der Sicherheitshinweis. Kauf-Block und weitere Angebote kommen nach der Anmeldung.
const hiddenWhileLocked = ['.hs-answer-buy', '.translator-next', '.translator-retry', '.translator-other-goals', '.translator-feedback',
  '.translator-plan-cta', '.translator-app-cta', '.translator-extra-offers', '.translator-more-group', '.translator-signup'];

const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* privater Modus */ } },
  remove(key) { try { localStorage.removeItem(key); } catch { /* privater Modus */ } }
};

// Test beendet (Daniel, 16. Dez 2026, Karte „Ja, so umsetzen“): Alle sehen das Schloss (Arm b). Gezählt wird weiter als
// schlossb_* (Antwort, Freischalten-Tipp, Konto, Kaufknopf). Ein früher gespeicherter Arm a zählt nicht mehr.
// ?schloss=a|b legt die Ansicht für diesen Aufruf fest und zählt dann nicht (zum Vergleichen).
export function chooseArm({ params = new URLSearchParams(location.search) } = {}) {
  const forced = params.get('schloss') || document.documentElement.dataset.schloss;
  if (forced === 'a' || forced === 'b') return { arm: forced, forced: true };
  if (storage.get(armKey) === 'a') storage.remove(armKey);
  return { arm: 'b', forced: false };
}

export function mountLockTest({ answerBuy, track = () => {}, counterReady = Promise.resolve(), appFirst = false } = {}) {
  const root = document.getElementById('translator-result');
  if (!root || document.documentElement.lang !== 'de') return null;
  // iPhone (Daniel, 26. Dez 2026): Die Antwort ist offen, darunter steht der Knopf zur App. Kein Schloss, kein Anmelde-Fenster
  // von selbst. ?schloss=a|b gewinnt zum Vergleichen.
  if (appFirst && !document.documentElement.dataset.schloss) { openForApp(root); track('schloss_arm', { schloss_arm: 'app' }); return { arm: 'app', forced: false }; }
  const { arm, forced } = chooseArm();
  const way = `schloss${arm}`;
  const counted = new Set();
  const tally = stage => {
    if (forced || counted.has(stage)) return;
    counted.add(stage);
    counterReady.then(() => window.DemenzZaehler?.once(`${way}_${stage}`));
  };
  addStyles();

  let member = storage.get('demenzcoach.schlossFrei.v1') === '1' || window.DemenzKiFreigabe?.isPaid?.() === true;
  let memberKnown = false;
  let answerSeen = false;
  const locks = new Set();

  const verifiedUser = async () => {
    try {
      const { webAuth } = await import('/abo/web-auth.js');
      const { auth } = await webAuth({ anonymous: false });
      const user = auth.currentUser;
      return Boolean(user && user.isAnonymous === false && user.emailVerified === true);
    } catch { return false; }
  };
  const checkMember = async () => {
    const verified = await verifiedUser();
    member = verified || window.DemenzKiFreigabe?.isPaid?.() === true;
    memberKnown = true;
    if (member) storage.set('demenzcoach.schlossFrei.v1', '1'); else storage.remove('demenzcoach.schlossFrei.v1');
    return member;
  };

  // ---- Antworten finden ---------------------------------------------------------------------------------------------
  const answers = () => {
    const found = [];
    const card = root.querySelector(':scope > .translator-answer');
    // Geprüfte Antwort (Kachel oder Katalog). Nicht bei Sicherheitshinweis über der Antwort.
    if (card && !root.querySelector(':scope > .safety-note:not(.safety-quiet), :scope > .safety-urgent')) found.push(card);
    for (const node of root.querySelectorAll('.translator-ai-answer')) {
      if (node.classList.contains('translator-ai-self-support') || node.querySelector('.translator-ai-label, .safety-note, .translator-general-safety-info')) continue;
      if (node.closest('[data-goal-safety-history]')) continue;
      const slot = node.closest('.translator-goal-answer');
      if (slot?.querySelector('.safety-note, .translator-general-safety-info')) continue;
      found.push(node);
    }
    return found.filter(node => node.querySelector('.translator-phrases > .translator-phrase'));
  };

  // Text der Antwort für die Rückkehr nach dem E-Mail-Link (nur in diesem Browser, 24 Stunden, nur Text).
  const snapshot = container => {
    const said = (root.querySelector('.translator-said-bubble')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const blocks = [];
    const walk = node => {
      for (const child of node.children) {
        if (child.matches('.translator-goal-row, .translator-signup, .translator-scene-art, .translator-notes, .translator-feedback, .translator-phrase-actions, .translator-trick-links, .dz-lock, button, img, .translator-ai-label')) continue;
        if (child.matches('h2.translator-step, h3')) blocks.push(['h', child.textContent.trim()]);
        else if (child.matches('.translator-phrase')) blocks.push(['q', (child.querySelector('q')?.textContent || child.textContent).trim()]);
        else if (child.matches('p, li')) { const text = child.textContent.replace(/\s+/g, ' ').trim(); if (text) blocks.push(['p', text]); }
        else walk(child);
      }
    };
    walk(container);
    return { said, blocks: blocks.filter(([, text]) => text).slice(0, 40).map(([kind, text]) => [kind, text.slice(0, 600)]) };
  };
  const remember = container => {
    const value = { arm, at: Date.now(), ...(arm === 'b' && container ? snapshot(container) : {}) };
    storage.set(pendingKey, JSON.stringify(value));
  };

  // ---- Sperren und Freischalten -------------------------------------------------------------------------------------
  const syncMode = () => {
    root.classList.toggle('dz-schloss-zu', [...locks].some(entry => entry.box.isConnected));
    for (const entry of [...locks]) if (!entry.box.isConnected) locks.delete(entry);
  };
  const lock = container => {
    if (container.dataset.dzSchloss) return;
    container.dataset.dzSchloss = 'zu';
    const phrases = container.querySelector('.translator-phrases');
    const rest = [...phrases.children].slice(1);
    const moved = [];
    for (let next = phrases.nextElementSibling; next; next = next.nextElementSibling) {
      if (!next.matches('.translator-notes, .translator-feedback, .safety-note')) moved.push(next);
    }
    const blur = document.createElement('div'); blur.className = 'dz-blur'; blur.setAttribute('aria-hidden', 'true'); blur.inert = true;
    const restList = document.createElement('div'); restList.className = 'translator-phrases'; restList.append(...rest);
    blur.append(restList, ...moved);
    const count = rest.length;
    const panel = document.createElement('div'); panel.className = 'dz-lock';
    panel.innerHTML = `<span class="dz-lock-icon">${LOCK_SVG}</span><p class="dz-lock-title">Deine ganze Antwort ist fertig</p>`;
    const sub = document.createElement('p'); sub.className = 'dz-lock-sub';
    sub.textContent = count === 1 ? 'Noch ein Satz, was du jetzt tun kannst und warum es hilft' : count > 1 ? `${count} weitere Sätze, was du jetzt tun kannst und warum es hilft` : 'Was du jetzt tun kannst und warum es hilft';
    const button = document.createElement('button'); button.type = 'button'; button.className = 'dz-lock-button'; button.textContent = 'Kostenlos freischalten';
    panel.append(sub, button);
    const box = document.createElement('div'); box.className = 'dz-locked'; box.append(blur, panel);
    phrases.after(box);
    const entry = { container, phrases, rest, moved, box };
    locks.add(entry);
    button.addEventListener('click', () => { tally('tipp'); track('schloss_tipp'); remember(container); openSignup(button); });
    // Das Anmelde-Fenster von ki-freigabe.js käme sonst nach 6 Sekunden von selbst. Im Schloss-Arm öffnet es nur der Knopf.
    for (const autoCard of container.parentElement?.querySelectorAll(':scope > .ki-angebot') || []) {
      if (autoCard.querySelector('a.ki-angebot-knopf[href*="konto"]')) autoCard.remove();
    }
    syncMode();
  };
  const unlock = entry => {
    if (!entry.box.isConnected) { locks.delete(entry); return; }
    entry.phrases.append(...entry.rest);
    entry.box.replaceWith(...entry.moved);
    entry.container.dataset.dzSchloss = 'frei';
    const note = document.createElement('p'); note.className = 'dz-unlocked'; note.setAttribute('role', 'status');
    note.textContent = '✓ Freigeschaltet. Hier ist deine ganze Antwort.';
    const anchor = entry.container.querySelector(':scope > .translator-goal-row, :scope > .translator-chosen-ai-goal');
    if (anchor) anchor.after(note); else entry.container.prepend(note);
    locks.delete(entry);
  };
  const unlockAll = () => { for (const entry of [...locks]) unlock(entry); syncMode(); };

  let signupOpen = false;
  const openSignup = async returnFocus => {
    if (signupOpen) return;
    signupOpen = true;
    try {
      const { mountInlineSignup } = await import('/abo/inline-signup.js');
      const holder = document.createElement('span'); holder.hidden = true;
      returnFocus.closest('.dz-lock').append(holder);
      await mountInlineSignup(holder, { bonus: 3, en: false, purpose: 'intro', returnTo: '/de/', stayAfterEmail: true, returnFocus });
    } catch { window.location.assign('/abo/konto.html?returnTo=%2Fde%2F'); }
    finally { signupOpen = false; }
  };

  // ---- Beobachten ---------------------------------------------------------------------------------------------------
  const reopenSilently = () => {
    for (const entry of [...locks]) {
      if (entry.box.isConnected) { entry.phrases.append(...entry.rest); entry.box.replaceWith(...entry.moved); }
      entry.container.dataset.dzSchloss = 'mitglied'; locks.delete(entry);
    }
    syncMode();
  };
  const scan = async () => {
    syncMode();
    const found = answers().filter(node => !node.dataset.dzSchloss);
    if (!found.length) return;
    // Sofort sperren (kein Aufblitzen der ganzen Antwort), dann den Zugang prüfen. Mitglieder sehen die Antwort ohne Zeile „Freigeschaltet“.
    const assumeMember = member;
    if (arm === 'b' && !assumeMember) found.forEach(lock);
    else found.forEach(node => { node.dataset.dzSchloss = assumeMember ? 'mitglied' : 'a'; });
    if (!memberKnown) {
      if (await checkMember()) { reopenSilently(); return; }
      if (assumeMember && arm === 'b') found.forEach(node => { delete node.dataset.dzSchloss; if (node.isConnected) lock(node); });
      if (assumeMember && arm === 'a') found.forEach(node => { node.dataset.dzSchloss = 'a'; });
    } else if (member) return;
    if (!answerSeen) { answerSeen = true; tally('antwort'); remember(arm === 'b' ? found[0] : null); }
  };
  new MutationObserver(() => { void scan(); }).observe(root, { childList: true, subtree: true });

  // Kaufknopf unter der Antwort (beide Arme).
  document.addEventListener('click', event => {
    if (answerSeen && event.target.closest?.('[data-hs-buy^="antwort"]')) tally('cta');
  }, true);

  // Anmeldung fertig (Google auf dieser Seite, oder E-Mail-Link in einem anderen Tab desselben Browsers).
  // Erst freischalten, wenn das Anmelde-Fenster zu ist: Es hängt an einem Platzhalter im Schloss und meldet dort den Erfolg.
  const sheetClosed = () => new Promise(resolve => {
    const started = Date.now();
    const check = () => (!document.querySelector('dialog.dc-signup-sheet[open]') || Date.now() - started > 8000 ? resolve() : setTimeout(check, 250));
    check();
  });
  window.addEventListener('demenz-auth-changed', async () => {
    if (!(await checkMember())) return;
    if (answerSeen) { tally('konto'); storage.remove(pendingKey); }
    await sheetClosed();
    unlockAll();
  });

  // Rückkehr über den E-Mail-Link: dieselbe Antwort oben zeigen, frei.
  const restore = async () => {
    let pending;
    try { pending = JSON.parse(storage.get(pendingKey) || 'null'); } catch { pending = null; }
    if (!pending || !Number.isFinite(pending.at) || Date.now() - pending.at > pendingMaxAge || Date.now() < pending.at) { if (pending) storage.remove(pendingKey); return; }
    if (!(await checkMember())) return;
    storage.remove(pendingKey);
    if (pending.arm !== arm) return; // anderer Arm auf diesem Gerät: nicht zählen
    tally('konto');
    if (arm !== 'b' || !Array.isArray(pending.blocks) || !pending.blocks.length) return;
    showRestored(pending);
  };
  const showRestored = pending => {
    const card = document.createElement('section'); card.className = 'dz-restored'; card.setAttribute('aria-label', 'Deine freigeschaltete Antwort');
    const note = document.createElement('p'); note.className = 'dz-unlocked'; note.textContent = '✓ Freigeschaltet. Hier ist deine ganze Antwort.';
    card.append(note);
    if (pending.said) { const said = document.createElement('p'); said.className = 'dz-restored-said'; said.textContent = pending.said; card.append(said); }
    const answer = document.createElement('div'); answer.className = 'translator-answer';
    let list = null;
    for (const [kind, text] of pending.blocks) {
      if (typeof text !== 'string') continue;
      if (kind === 'q') {
        if (!list) { list = document.createElement('div'); list.className = 'translator-phrases'; answer.append(list); }
        const phrase = document.createElement('div'); phrase.className = 'translator-phrase'; const q = document.createElement('q'); q.textContent = text.replace(/^[„"]|[“"]$/gu, ''); phrase.append(q); list.append(phrase);
        continue;
      }
      list = null;
      const node = document.createElement(kind === 'h' ? 'h2' : 'p'); node.className = kind === 'h' ? 'translator-step' : 'translator-meaning'; node.textContent = text; answer.append(node);
    }
    card.append(answer);
    const buy = typeof answerBuy === 'function' && window.DemenzKiFreigabe?.isPaid?.() !== true ? answerBuy() : null;
    if (buy) card.append(buy);
    const form = document.getElementById('translator-form');
    (form?.parentElement || root.parentElement).insertBefore(card, form || root);
    requestAnimationFrame(() => card.scrollIntoView({ block: 'start', behavior: 'instant' }));
    track('schloss_zurueck');
  };
  void restore();
  track('schloss_arm', { schloss_arm: arm });
  return { arm, forced };
}

// Das Anmelde-Fenster aus abo/ki-freigabe.js käme 6 Sekunden nach der Antwort und läge über dem Knopf zur App.
// Nur die Einladung direkt neben einer fertigen Antwort entfällt; ohne Antwort (Zugang nötig) bleibt sie stehen.
function openForApp(root) {
  const clean = () => {
    for (const card of root.querySelectorAll('.ki-angebot')) {
      if (card.querySelector('a.ki-angebot-knopf[href*="konto"]') && card.parentElement?.querySelector(':scope > .translator-ai-answer')) card.remove();
    }
  };
  new MutationObserver(clean).observe(root, { childList: true, subtree: true });
}

function addStyles() {
  if (document.getElementById('dz-schloss-style')) return;
  const style = document.createElement('style'); style.id = 'dz-schloss-style';
  style.textContent = `
.dz-locked{position:relative;margin-top:14px;border-radius:16px;overflow:hidden;max-height:340px;min-height:280px}
.dz-blur{filter:blur(7px);user-select:none;pointer-events:none;opacity:.7}
.dz-blur .translator-signup,.dz-blur .translator-scene-art{display:none}
.dz-lock{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:12px;padding:18px;text-align:center;background:linear-gradient(rgba(255,255,255,.25),rgba(255,255,255,.9) 45%)}
.dz-lock-icon{display:grid;place-items:center;width:52px;height:52px;border-radius:50%;background:#47408c;color:#fff}
.dz-lock-icon svg{width:26px;height:26px}
.dz-lock-title{font-size:1.25rem;font-weight:800;line-height:1.25;margin:0;color:#1d1b2e}
.dz-lock-sub{font-size:1.0625rem;line-height:1.35;margin:0;max-width:26ch;color:#3b3950}
.dz-lock-button{min-height:56px;padding:0 30px;border:0;border-radius:999px;background:#47408c;color:#fff;font:700 1.125rem/1 inherit;font-family:inherit;cursor:pointer;box-shadow:0 6px 18px rgba(71,64,140,.28)}
.dz-lock-button:focus-visible{outline:3px solid #1d1b2e;outline-offset:3px}
.dz-unlocked{margin:0 0 8px;padding:10px 14px;border-radius:12px;background:#e7f4ea;color:#1f6b35;font-weight:700;font-size:1.0625rem}
.dz-restored{max-width:760px;margin:0 auto 24px;display:flex;flex-direction:column;gap:12px}
.dz-restored-said{margin:0;font-size:1.25rem;font-weight:800}
${hiddenWhileLocked.map(selector => `#translator-result.dz-schloss-zu ${selector}`).join(',')}{display:none!important}`;
  document.head.append(style);
}
