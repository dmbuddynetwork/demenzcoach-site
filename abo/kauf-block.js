// Kauf-Block für Inhaltsseiten (Kaufweg-Test, Daniel, 1. Dez 2026: „Behebe alle Dinge aus dem Kaufweg-Test“).
// Vorher: Situationsseiten hatten keinen Kauf-Block (nur „Persönliche Hilfe ansehen“ etwa 5 Bildschirme tiefer, dann /start/),
// die Weihnachtsseite schickte erst auf /start/. Jetzt wie auf /de/: Knopf öffnet sofort die Kasse (abo/kasse.js), Apple Pay
// direkt auf dem Knopf, gleicher Willkommenspreis (abo/angebot.js, 49,99 € im ersten Jahr, ohne Uhr).
//
//   DemenzKaufBlock.place({ source })        Situationsseiten: Block unter den Sätzen (nach dem Listen-Kasten) und unter KI-Antworten.
//   DemenzKaufBlock.button(anchor, { source, count })  macht aus einem Angebots-Link einen Kaufknopf mit Preiszeile.
// Ohne Kasse (kein Endpunkt, Skriptfehler) bleibt der Link bzw. führt der Knopf zu /start/?direkt=1.
const config = window.DEMENZ_ABO_CONFIG || {};
const V = '20261201a';
const el = (tag, attrs = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.filter(Boolean));
  return node;
};
const track = (name, extra = {}) => { try { window.DemenzConsent?.track?.(name, extra); } catch { /* ohne Einwilligung nichts */ } };
const load = src => new Promise(resolve => { const s = document.createElement('script'); s.src = src; s.onload = s.onerror = resolve; document.head.append(s); });
if (!document.querySelector('link[data-kauf-block]')) document.head.append(el('link', { rel: 'stylesheet', href: `/abo/kauf-block.css?v=${V}`, 'data-kauf-block': '' }));

// ---- Preise: feste Werte, dann Server (wie /de/) --------------------------------------------------------------------------
let offer = { yearly: 6999, monthly: 1299, trialDays: 7 };
let offersOn = true;
let introPending = true;
let provisional = { firstYear: 4999 };
const settleWaiters = [];
const deal = () => (offersOn ? window.DemenzAngebot?.current?.() || (introPending ? provisional : null) : null);
const firstYear = () => deal()?.firstYear ?? offer.yearly;
const euro = cents => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(cents / 100);
const trial = () => offer.trialDays > 0;
const startText = () => (trial() ? `${offer.trialDays} Tage kostenlos testen` : 'Jetzt starten');
const terms = () => `${trial() ? `${offer.trialDays} Tage kostenlos, dann ` : ''}${deal() ? `${euro(firstYear())} im ersten Jahr` : `${euro(offer.yearly)} im Jahr`}. Online kündbar.`;
const checkoutOffer = () => (offersOn ? window.DemenzAngebot?.forCheckout?.() || null : null);
const offerSettled = () => (introPending && offersOn ? new Promise(resolve => { const t = setTimeout(() => { if (introPending) { introPending = false; refresh(); } resolve(); }, 6000); settleWaiters.push(() => { clearTimeout(t); resolve(); }); }) : Promise.resolve());

const refresh = () => {
  for (const node of document.querySelectorAll('[data-kb-terms]')) node.textContent = terms();
  for (const node of document.querySelectorAll('[data-kb-buy]')) node.textContent = startText();
  for (const node of document.querySelectorAll('[data-kb-price]')) node.replaceChildren(el('strong', { text: `${euro(Math.round(firstYear() / 12))} im Monat` }), el('span', { text: deal() ? `${euro(firstYear())} im ersten Jahr` : `${euro(offer.yearly)} im Jahr` }));
};
if (config.endpoint) {
  fetch(`${config.endpoint}/config`).then(response => (response.ok ? response.json() : null)).then(data => {
    if (!data?.plans?.yearly?.amount || !data?.plans?.monthly?.amount) return;
    offer = { yearly: data.plans.yearly.amount, monthly: data.plans.monthly.amount, trialDays: data.trialDays ?? 7 };
    offersOn = Boolean(data.offers?.intro || data.offers?.exit);
    if (Number.isInteger(data.offers?.intro?.firstYear)) provisional = { firstYear: data.offers.intro.firstYear };
    refresh();
  }).catch(() => { /* feste Preise bleiben */ });
}

// ---- Kasse -------------------------------------------------------------------------------------------------------------------
let kasseReady = null;
const kasse = () => (kasseReady ||= import('/abo/kasse.js').then(() => window.DemenzKasse).catch(() => null));
const fallback = source => `/start/?direkt=1&src=${encodeURIComponent(source)}`;
async function buy(source, where, count, stripePage = false) {
  track('kauf_block_checkout', { where, source });
  count?.('cta');
  const api = await kasse();
  await offerSettled();
  if (!api?.open || !config.firebase?.apiKey) { location.href = fallback(source); return; }
  count?.('kasse');
  history.pushState({ sheet: true }, '', location.href);
  api.open({ plan: 'yearly', source, offer: checkoutOffer(), stripePage, track: name => track(name, { where, source }),
    onClose: () => { if (history.state?.sheet) history.back(); },
    onOfferExpired: () => { const gone = window.DemenzAngebot?.current?.(); if (gone) window.DemenzAngebot.drop(gone.kind); refresh(); remountApplePay(); } });
}
addEventListener('popstate', () => { if (window.DemenzKasse?.isOpen?.()) window.DemenzKasse.close(); });

// Apple Pay: Stripes unsichtbarer Express-Knopf liegt über unserem Knopf (wie /de/). Erst wenn der Preis feststeht.
const canApplePay = (() => { try { if (window.ApplePaySession?.canMakePayments?.() === true) return true; } catch { /* Apple-Gerät prüfen */ } return /Macintosh|Mac OS X|iPhone|iPad|iPod/.test(navigator.userAgent || ''); })();
const slotOptions = new WeakMap();
async function mountSlot(slot) {
  const options = slotOptions.get(slot);
  if (!slot || !options || slot.dataset.mounted) return;
  slot.dataset.mounted = '1';
  const api = await kasse();
  if (!api?.mountApplePay || !config.firebase?.apiKey) { delete slot.dataset.mounted; return; }
  await offerSettled();
  if (!document.body.contains(slot)) return;
  slot.dataset.offerKind = checkoutOffer()?.kind || '';
  const alt = slot.closest('.kb-cta')?.querySelector('.kb-alt');
  api.mountApplePay(slot, { plan: 'yearly', offer: checkoutOffer(), source: options.source,
    track: name => { if (name === 'apple_pay_quick_tap') options.count?.('applepay'); if (name === 'apple_pay_quick_confirm') options.count?.('applepay_ok'); track(name, { where: options.where, source: options.source }); },
    onError: message => { const note = slot.closest('.kb-cta')?.querySelector('[data-kb-terms]'); if (note) note.textContent = message; } })
    .then(shown => { if (shown) { slot.hidden = false; if (alt) alt.hidden = false; } else delete slot.dataset.mounted; });
}
function remountApplePay() {
  const kind = checkoutOffer()?.kind || '';
  for (const slot of document.querySelectorAll('.kb-ap[data-mounted]')) {
    if (slot.dataset.offerKind === undefined || slot.dataset.offerKind === kind) continue;
    slot.replaceChildren(); slot.hidden = true; delete slot.dataset.mounted; delete slot.dataset.offerKind;
    const alt = slot.closest('.kb-cta')?.querySelector('.kb-alt'); if (alt) alt.hidden = true;
    mountSlot(slot);
  }
}
// Apple Pay erst vorbereiten, wenn der Kaufblock 1 s lang wirklich im Bild ist (Daniel, 17. Dez 2026). Vorher reichten 400 px
// Abstand: Wer Situationsseiten schnell durchklickte, legte je Seite eine Stripe-Sitzung an. Nach 10 in 10 Minuten kam 429
// (16. Dez 2026, 11× checkout_quick_429_rate_limited). Der Kaufknopf selbst funktioniert immer, auch ohne vorbereitetes Apple Pay.
const AP_DWELL_MS = 1000;
let apObserver = null;
const apTimers = new WeakMap();
const watchSlot = (wrap, slot) => {
  if (!canApplePay) return;
  if (!('IntersectionObserver' in window)) { mountSlot(slot); return; }
  apObserver ||= new IntersectionObserver(entries => {
    for (const entry of entries) {
      clearTimeout(apTimers.get(entry.target));
      if (!entry.isIntersecting) continue;
      apTimers.set(entry.target, setTimeout(() => { apObserver.unobserve(entry.target); mountSlot(entry.target.querySelector('.kb-ap')); }, AP_DWELL_MS));
    }
  }, { threshold: 0.5 });
  apObserver.observe(wrap);
};
// Knopf + Apple-Pay-Platz + Preiszeile + „andere Zahlart“.
function cta({ source, where, count, className = 'kb-btn' }) {
  const button = el('button', { type: 'button', class: className, 'data-kb-buy': '', text: startText() });
  button.addEventListener('click', event => { event.preventDefault(); buy(source, where, count); });
  button.addEventListener('pointerdown', () => { kasse().then(api => offerSettled().then(() => api?.prepare?.({ plan: 'yearly', source, offer: checkoutOffer() }))); }, { passive: true });
  const slot = el('div', { class: 'kb-ap', hidden: true });
  slotOptions.set(slot, { source, where, count });
  const wrap = el('div', { class: 'kb-wrap' }, [button, slot]);
  const alt = el('button', { type: 'button', class: 'kb-alt', hidden: true, text: 'Mit Karte oder anderer Zahlart bezahlen' });
  alt.addEventListener('click', () => buy(source, `${where}_andere`, count, true));
  const box = el('div', { class: 'kb-cta' }, [wrap, el('p', { class: 'kb-terms', 'data-kb-terms': '', text: terms() }), alt]);
  watchSlot(wrap, slot);
  return box;
}

const ICON = {
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 4.4 3 8.3 7 10 4-1.7 7-5.6 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/></svg>'
};
function block({ source, where }) {
  return el('aside', { class: 'kb', 'aria-label': 'Demenz Coach freischalten' }, [
    el('h3', { text: 'Hol dir solche Antworten, wann immer du sie brauchst' }),
    el('ul', { class: 'kb-list' }, ['Passende Worte für jede Situation', 'Nachfragen und Gespräche üben', 'Tag und Nacht sofort da']
      .map(text => el('li', {}, [el('span', { class: 'kb-ico', html: ICON.check }), el('span', { text })]))),
    el('p', { class: 'kb-price', 'data-kb-price': '' }),
    cta({ source, where }),
    el('p', { class: 'kb-seal' }, [el('span', { class: 'kb-ico', html: ICON.shield }), el('span', { text: '30 Tage Geld‑zurück‑Garantie' })])
  ]);
}

// ---- Situationsseiten: Block unter den Sätzen und unter KI-Antworten ---------------------------------------------------------
function place({ source }) {
  const root = document.getElementById('translator-result');
  if (!root) return;
  let viewed = false;
  const run = () => {
    if (window.DemenzKiFreigabe?.isPaid?.()) { document.querySelectorAll('.kb').forEach(node => node.remove()); return; }
    if (document.querySelector('#translator-result > .safety-note:not(.safety-quiet)')) return;
    let added = false;
    const card = root.querySelector(':scope > .translator-answer');
    if (card && !card.querySelector(':scope > .kb')) {
      // Nach dem offenen Listen-Kasten unter den Sätzen (Daniel, 28. Nov), sonst direkt nach den Sätzen.
      const anchor = card.querySelector(':scope > .translator-signup') || card.querySelector(':scope > .translator-phrases');
      if (anchor) { anchor.after(block({ source, where: 'situation' })); added = true; }
    }
    for (const answer of root.querySelectorAll('.translator-goal-answer .translator-ai-answer')) {
      const box = answer.closest('.translator-goal-answer > *');
      if (!box || box.parentElement.querySelector(':scope > .kb') || box.querySelector('.safety-note')) continue;
      box.after(block({ source, where: 'situation_ki' })); added = true;
    }
    // Der alte Link „Persönliche Hilfe ansehen“ (→ /start/) ist dann doppelt.
    if (root.querySelector('.kb')) document.querySelectorAll('aside.translator-plan-cta').forEach(node => node.remove());
    if (added) { refresh(); if (!viewed) { viewed = true; track('kauf_block_view', { source }); } }
  };
  new MutationObserver(run).observe(root, { childList: true, subtree: true });
  run();
}

// Angebots-Link (z. B. Weihnachtsseite) → Kaufknopf mit Preiszeile; Klassen des Links bleiben.
function button(anchor, { source, count, where = 'angebot' }) {
  if (!anchor || anchor.dataset.kbDone) return;
  anchor.dataset.kbDone = '1';
  const box = cta({ source, where, count, className: anchor.className || 'kb-btn' });
  box.classList.add('kb-cta-inline');
  anchor.replaceWith(box);
  refresh();
}

// ---- Willkommenspreis holen und frisch halten -------------------------------------------------------------------------------
const settle = () => { introPending = false; settleWaiters.splice(0).forEach(done => done()); refresh(); remountApplePay(); };
const angebotReady = window.DemenzAngebot ? Promise.resolve() : load(`/abo/angebot.js?v=${V}`);
angebotReady.then(() => {
  const angebot = window.DemenzAngebot;
  if (!angebot || angebot.ended('intro')) return settle();
  angebot.start('intro').catch(() => null).then(() => { settle(); angebot.keepFresh(() => { refresh(); remountApplePay(); }); });
});

window.DemenzKaufBlock = Object.freeze({ place, button, refresh });
document.dispatchEvent(new CustomEvent('demenz:kauf-block'));
