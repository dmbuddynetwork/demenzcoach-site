// Kaufseite für Debbys WhatsApp-Link (Daniel, 7. Dez 2026: „vorgeschaltete Seite für Apple Pay, wenn es nicht geht, dann direkt
// Stripe“ + „den Preis gar nicht erst in der WhatsApp-Nachricht nennen und dem Nutzer auf der Paywall die Entscheidung“).
// Adresse aus dem Chat: /jetzt-freischalten/<Kauf-Kennung des Bots>[/jahr] (alt: /k/…) (der Worker liefert diese Seite direkt aus).
// Auch: /whatsapp/kaufen/?r=<Kennung>&p=quartal|jahr.
// - Geräte mit Apple Pay: Stripes Express-Knopf liegt unsichtbar über dem lila Knopf. Ein Tipp öffnet Apple Pay. Die Sitzung legt
//   der Server an (POST /whatsapp-session, Club-Preis + client_reference_id). Darunter „Andere Zahlungsmöglichkeiten“ = Stripe-Seite.
// - Ohne Apple Pay (oder solange Apple Pay noch lädt): der lila Knopf öffnet die Stripe-Seite (Sitzung vom Server, hosted:true).
// - 7 Tage gratis (Daniel, Karte „Ja, 7 Tage gratis“), nur beim ersten Abo je Chat. Meldet der Server trialDays 0, zeigt die Seite
//   die Texte ohne Probezeit. Die alten Zahlungslinks (ohne Probezeit) nutzt die Seite darum nicht mehr.
// - Nach dem Kauf: ?status=fertig öffnet WhatsApp von selbst („Ich habe gebucht“), wie die Weiterleitung der Zahlungslinks.
// Apple Pay also in Chrome/Edge/Firefox on a Mac (QR code), see applePayDevice.
// Tests: ?ap=1 erzwingt Apple Pay, ?ap=0 schaltet es ab. Zähler ohne Einwilligung (abo/zaehler.js): wa_view, wa_price (anderer Plan),
// wa_cta (Knopf getippt), wa_jahr (Kauf mit 1 Jahr begonnen), wa_checkout (zur Stripe-Seite), wa_applepay (Apple-Pay-Knopf getippt),
// wa_applepay_ok (Apple Pay bestätigt), wa_fertig (Kauf fertig). Gruppen b–d zählen als wab_*, wac_*, wad_*.
// Seit 20. Dez 2026 (Abbrüche sehen): wa_close (× oben getippt), wa_apready (Apple-Pay-Knopf erschien), wa_zurueck (von der
// Stripe-Seite ohne Kauf zurück). Planwechsel = wa_price. Fehler gehen an /v1/client-error (siehe reportFault).
// Seiten-Test (Daniel 8. Dez 2026): Gruppe a = „Jetzt kostenlos ausprobieren!“ + Zeitleiste, b = ohne Zeitleiste,
// c = Vergleichstabelle Gratis/Debby KI wie Life360, d = wie Facebook Plus (Adapty-Bibliothek: lila Kopf mit Bild, Blatt mit
// „Probiere Debby KI 7 Tage gratis“, Häkchen-Liste, fester Knopf „Für 0 € ausprobieren“ unten). Gleiche Preise in a–d.

const STRIPE_SRC = "https://js.stripe.com/dahlia/stripe.js";
const WHATSAPP = "https://wa.me/4915204771388";
const WHATSAPP_BOOKED = `${WHATSAPP}?text=${encodeURIComponent("Ich habe gebucht")}`;
// Preistests (Daniel 7. Dez 2026: „tracke die Seite so, dass wir auch Preisoptimierungstests machen können“).
// Jede Gruppe hat eigene Preise (Cent). a = heutige Preise. Eine neue Gruppe braucht drei Dinge:
// 1. hier die Preise, 2. die Stripe-Preis-IDs im Server (ENV WHATSAPP_PRICE_ARMS), 3. die Gruppe in ACTIVE_ARMS.
// Fehlt die Gruppe im Server, antwortet er mit Gruppe a; die Seite zeigt dann vor dem Bezahlen die Preise von a.
// Zuteilung: fest je Chat-Kennung (gleiche Person = gleiche Preise), ohne Kennung zufällig. ?t=b erzwingt eine Gruppe (Test).
// Messung je Gruppe: Zähler wa_* (a), wab_*, wac_*, wad_* und Stripe-Metadaten price_test (Abo, Probezeit, Zahlung).
// layout: zeitleiste (Heute → Nach 7 Tagen), ohne (keine Zeitleiste), tabelle (Gratis gegen Debby KI, wie Life360),
// facebook (wie Facebook Plus), color (wie Color Premium: Bild, Name, drei Striche, ein Satz, „Weiter“).
// Neue Preistests brauchen eine neue Gruppe f–h (Seite und Server-ENV; Zähler-Wege waf–wah kennt das Backend).
const ARMS = Object.freeze({
  a: { quartal: 2999, jahr: 7999, layout: "zeitleiste" },
  b: { quartal: 2999, jahr: 7999, layout: "ohne" },
  c: { quartal: 2999, jahr: 7999, layout: "tabelle" },
  d: { quartal: 2999, jahr: 7999, layout: "facebook" },
  e: { quartal: 2999, jahr: 7999, layout: "color" }
});
// Daniel 8. Dez 00:26 UTC: „stelle C live“ → alle sehen C (Tabelle). A, B, D, E bleiben als Vorschau (?t=a …).
// Für einen Test hier mehrere Gruppen eintragen (früher: „erstelle alle Varianten, so dass wir dann abtesten können“).
// Die E2E-Tests setzen window.__wkActiveArms, um alle Gruppen zu prüfen (nur eigene Ansicht, kein Einfluss auf andere).
const ACTIVE_ARMS = (() => {
  const testArms = Array.isArray(window.__wkActiveArms) ? window.__wkActiveArms.filter((key) => /^[a-e]$/.test(key)) : [];
  return testArms.length ? testArms : ["c"];
})();
// Nur die Preise einer Gruppe (die Seite darf eine andere sein).
const priceKey = (key) => `${(ARMS[key] || ARMS.a).quartal}|${(ARMS[key] || ARMS.a).jahr}`;
// Preis pro Tag wie auf /start/ (Daniel 8. Dez: „wenn wir Preisplan bei A+B anzeigen, dann mach es so“): immer 2 Stellen.
const perDay = (cents, days) => `${(cents / 100 / days).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const euro = (cents) => `${(cents / 100).toLocaleString("de-DE", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })} €`;
function plansFor(armKey) {
  const prices = ARMS[armKey] || ARMS.a;
  const q = euro(prices.quartal), j = euro(prices.jahr);
  return {
    quartal: { name: "3 Monate", line: `${q} alle 3 Monate`, perDay: perDay(prices.quartal, 91), badge: "Beliebt",
      head: `7 Tage gratis, dann ${q} alle 3 Monate`,
      trial: "inkl. MwSt. Mindestlaufzeit 3 Monate. Vorher kostenlos kündbar.",
      terms: `${q} alle 3 Monate, inkl. MwSt. Mindestlaufzeit 3 Monate, danach mit 1 Monat Frist kündbar.` },
    jahr: { name: "1 Jahr", line: `${j} im Jahr`, perDay: perDay(prices.jahr, 365), badge: "",
      head: `7 Tage gratis, dann ${j} im Jahr`,
      trial: "inkl. MwSt. Mindestlaufzeit 1 Jahr. Vorher kostenlos kündbar.",
      terms: `${j} im Jahr, inkl. MwSt. Mindestlaufzeit 1 Jahr, danach mit 1 Monat Frist kündbar.` }
  };
}
// Probezeit laut Server (7 Tage, 0 = diese Kennung hatte schon ein Abo).
let trialDays = 7;

const params = new URLSearchParams(location.search);
const short = /^\/(?:k|jetzt-freischalten)(?:\/([A-Za-z0-9_-]*))?(?:\/(quartal|jahr|weiter))?\/?$/.exec(location.pathname);
const rawRef = (short ? short[1] : params.get("r")) || "";
const ref = /^[A-Za-z0-9_-]{16,64}$/.test(rawRef) ? rawRef : "";
let plan = (short ? short[2] : params.get("p")) === "jahr" ? "jahr" : "quartal";
// …/weiter schickt der Bot nur, wenn die Kennung schon ein Abo hatte: dann gleich ohne „0 €“ und ohne Gratis-Tage zeigen
// (WhatsApp-Komplett-Test 8. Dez 2026: vorher „Für 0 € ausprobieren“ bis zum Tippen). Der Server entscheidet weiter.
if (short && short[2] === "weiter") trialDays = 0;
// Gruppe für Preistests (siehe ARMS). Der Zähler-Weg bleibt die zuerst gezeigte Gruppe.
let arm = (() => {
  const forced = params.get("t");
  if (forced && Object.hasOwn(ARMS, forced)) return forced;
  if (ACTIVE_ARMS.length < 2) return ACTIVE_ARMS[0] || "a";
  let n = 0;
  if (ref) for (const ch of ref) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  else n = Math.floor(Math.random() * 1e9);
  return ACTIVE_ARMS[n % ACTIVE_ARMS.length];
})();
let PLANS = plansFor(arm);
// Seite und Zähler-Weg bleiben die zuerst gezeigte Gruppe, auch wenn der Server zu Preisen von a verkauft.
const layout = (ARMS[arm] || ARMS.a).layout;
const way = arm === "a" ? "wa" : `wa${arm}`;
// Daniel 8. Dez: „Für 0 € ausprobieren“ überall (A, B, C wie D).
const CTA_TRIAL = "Für 0 € ausprobieren";
// Nach Stripe kommt der Kunde ohne Kennung zurück: Der Weg der gezeigten Seite liegt kurz im Speicher (für wa*_fertig).
const WAY_KEY = "demenzcoach.wk.way";
const rememberWay = () => { try { localStorage.setItem(WAY_KEY, JSON.stringify({ way, at: Date.now() })); } catch { /* privat */ } };
const storedWay = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(WAY_KEY) || "null");
    if (saved && /^wa[b-h]?$/.test(saved.way) && Date.now() - saved.at < 2 * 3600_000) return saved.way;
  } catch { /* privat */ }
  return null;
};
const config = window.DEMENZ_ABO_CONFIG || {};
const root = document.getElementById("wk");
const counter = window.DemenzZaehler || { once() {}, count() {} };

// Fehler der Kaufseite zählen (Daniel 20. Dez 2026, Karte „Ja, Messung einbauen“: „Kaufseite meldet Fehler (Apple Pay, Stripe)“).
// Wie abo/kasse.js: nur Art und ein fester Seitenname an /v1/client-error (backend/client-error-counter.mjs), nie Text, Konto
// oder Kennung. Die Kauf-Kennung steht im Pfad (/k/<ref>), darum immer „/jetzt-freischalten/“ statt location.pathname.
// Je Seitenaufruf jede Art einmal, höchstens 8. Arten: checkout_wa_session_<status>_<code> (Stripe-Seite), checkout_wa_stripejs,
// checkout_wa_ap_session_…, checkout_wa_ap_init_…, checkout_wa_ap_timeout, checkout_wa_ap_confirm_… (Apple Pay).
const FAULT_PAGE = "/jetzt-freischalten/";
const faults = new Set();
const faultName = (problem) => {
  if (problem?.name === "AbortError") return "timeout";
  if (problem instanceof TypeError && /fetch|network|load failed/iu.test(problem.message || "")) return "network";
  if (problem instanceof TypeError) return "typeerror";
  return [problem?.status, problem?.code || (problem?.status ? "" : problem?.message)].filter(Boolean).join("_").toLowerCase()
    .replace(/[^a-z0-9_]+/gu, "_").replace(/^_+|_+$/gu, "").slice(0, 36) || "error";
};
function reportFault(kind) {
  if (faults.has(kind) || faults.size >= 8) return;
  faults.add(kind);
  const gate = config.translatorGate?.endpoint || globalThis.SITE_BRAND?.backend?.translatorEndpoint || "https://europe-west1-dementica-df17b.cloudfunctions.net/api/v1/translator-web";
  try {
    fetch(gate.replace(/\/v1\/translator-web$/u, "/v1/client-error"), { method: "POST", headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ kind, page: FAULT_PAGE }), keepalive: true, credentials: "omit", referrerPolicy: "no-referrer" }).catch(() => {});
  } catch { /* Zählen darf nie etwas kaputt machen */ }
}
// Zurück von der Stripe-Seite ohne Kauf (Abbruch): Vor dem Sprung zu Stripe merkt sich die Seite kurz den Weg (Sitzungsspeicher).
// Kommt der Kunde ohne ?status=fertig zurück, zählt sie einmal <weg>_zurueck. Schritte ohne Einwilligung wie die übrigen Zähler.
const LEFT_KEY = "demenzcoach.wk.left";
const markLeft = () => { try { sessionStorage.setItem(LEFT_KEY, String(Date.now())); } catch { /* privat */ } };
const clearLeft = () => { try { sessionStorage.removeItem(LEFT_KEY); } catch { /* privat */ } };
function countReturn() {
  let at = 0;
  try { at = Number(sessionStorage.getItem(LEFT_KEY)) || 0; } catch { /* privat */ }
  clearLeft();
  if (at && Date.now() - at < 2 * 3600_000) counter.once(`${way}_zurueck`);
}

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? "" : value);
  }
  for (const child of [].concat(children)) if (child) node.append(child);
  return node;
}

// Apple Pay also works in Chrome, Edge and Firefox on a Mac: Stripe shows the Apple Pay button there and opens Apple's
// Apple Pay window with a QR code for the iPhone (paymentMethods.applePay "always"). Those browsers have no ApplePaySession,
// so an Apple device is enough to try. Stripe then decides (availablepaymentmethodschange); without Apple Pay the purple
// button keeps opening the Stripe page. Windows and Android are not supported by Stripe, so they skip the extra session.
const nativeApplePay = (() => { try { return window.ApplePaySession?.canMakePayments?.() === true; } catch { return false; } })();
const applePayDevice = (() => {
  if (params.get("ap") === "0") return false;
  if (params.get("ap") === "1") return true;
  return nativeApplePay || /Macintosh|Mac OS X|iPhone|iPad/.test(navigator.userAgent || "");
})();
// Outside Safari, Apple's button ignores taps while it is invisible (tested in Chrome on a Mac, 11 Dec 2026).
// There the real black Apple Pay button replaces the purple one instead of lying invisibly on top of it.
const visibleApplePay = !nativeApplePay;

// ---- Fertig und „schon ein Abo“ ------------------------------------------------------------------------------------
function finalScreen({ title, text, button, href, auto }) {
  root.replaceChildren(el("section", { class: "wk-done" }, [
    el("img", { src: "/assets/debby/debby-rund-192.webp", width: "96", height: "96", alt: "" }),
    el("h1", { text: title }),
    el("p", { class: "wk-sub", text }),
    el("a", { class: "wk-cta wk-green", href, text: button }),
    auto ? el("small", { text: "WhatsApp öffnet sich gleich von selbst." }) : null
  ]));
  if (auto) setTimeout(() => { location.href = href; }, 1500);
}


// ---- Kaufseite -----------------------------------------------------------------------------------------------------
function render() {
  counter.once(`${way}_view`);
  countReturn();
  const rows = Object.entries(PLANS).map(([key, item]) => el("button", {
    type: "button", class: "wk-plan", role: "radio", "aria-checked": String(key === plan), "data-plan": key,
    onclick: () => choose(key)
  }, [
    // Nur ein Abzeichen, am vorgewählten Plan (Daniel 7. Dez: „entweder beliebt oder günstiger“; wie Joy und BetterMe).
    item.badge ? el("span", { class: "wk-badge", text: item.badge }) : null,
    el("span", { class: "wk-radio", "aria-hidden": "true" }),
    // Kein „7 Tage gratis“ auf den Plänen (Daniel 8. Dez: „bei A und B 7 Tage gratis rausnehmen“), Karten wie /start/.
    el("span", {}, [el("b", { text: item.name }), el("small", { class: "wk-line", text: item.line })]),
    el("span", { class: "wk-price" }, [el("b", { class: "wk-day", text: item.perDay }), el("small", { text: "pro Tag" })])
  ]));
  const terms = el("p", { class: "wk-terms", id: "wk-terms" });
  const sub = el("p", { class: "wk-sub", text: layout === "ohne" ? "Schreib Debby, so oft du willst. Jeden Tag, auch nachts." : "Jeden Tag, auch nachts." });
  // 7 Tage gratis wie Headspace/Blinkist („How your trial works“) und Hallow/Calm (Gratis im Titel, auf dem Plan, Preiszeile
  // „7 Tage gratis, dann …“ unter dem Knopf). Daniel 8. Dez: „orientiere dich an den erfolgreichsten Paywalls“.
  // Kein Erinnerungs-Schritt in der Zeitleiste: Wir schicken keine Erinnerung vor Ende der Probezeit (Daniel: „schadet LTV“).
  const title = el("h1");
  const icon = (paths) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("width", "20"); svg.setAttribute("height", "20");
    svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "2.2");
    svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
    for (const d of paths) { const path = document.createElementNS("http://www.w3.org/2000/svg", "path"); path.setAttribute("d", d); svg.append(path); }
    return svg;
  };
  const step = (paths, when, what) => el("li", {}, [el("span", { class: "wk-step-icon", "aria-hidden": "true" }, [icon(paths)]),
    el("span", {}, [el("b", { text: when }), el("span", { text: what })])]);
  const free = el("ol", { class: "wk-steps", "aria-label": "So funktionieren die 7 Gratis-Tage" }, [
    step(["M7 11V8a5 5 0 0 1 9.6-2", "M5 11h14v10H5z"], "Heute", "Du zahlst 0\u00a0€. Schreib Debby, so oft du willst."),
    step(["M4 6h16v15H4z", "M4 10h16", "M8 3v4", "M16 3v4"], "Nach 7 Tagen", "Dein Abo beginnt. Vorher kostenlos kündbar.")
  ]);
  const cta = el("button", { type: "button", class: "wk-cta", id: "wk-cta", "aria-describedby": "wk-terms", onclick: () => toStripe("cta") });
  const slots = Object.fromEntries(Object.keys(PLANS).map((key) => [key, el("div", { class: visibleApplePay ? "wk-slot wk-slot-visible" : "wk-slot", "data-ap-slot": key, hidden: true })]));
  const alt = el("button", { type: "button", class: "wk-alt", hidden: true, text: "Andere Zahlungsmöglichkeiten", onclick: () => toStripe("alt") });
  const note = el("p", { class: "wk-note", role: "status", hidden: true });
  const table = layout === "tabelle";
  // Gruppe c: Vergleich wie Life360 („Free plan“ gegen „Gold“). Schloss nur dort, wo es in Gratis wirklich fehlt:
  // Gratis = 3 Fragen pro Woche (eine Antwort auf Debbys Rückfrage zählt nicht, nach dem Limit geht jede Nachricht in den Kauf-Weg). Sprachnachrichten und Hilfe in Notlagen hat auch Gratis.
  const mark = (yes) => {
    const svg = icon(yes ? ["M5 12.5l4.5 4.5L19 7.5"] : ["M7 11V8a5 5 0 0 1 10 0v3", "M5 11h14v10H5z"]);
    svg.setAttribute("width", "24"); svg.setAttribute("height", "24");
    return el("span", { class: yes ? "wk-yes" : "wk-lock", role: "img", "aria-label": yes ? "enthalten" : "nicht in Gratis" }, [svg]);
  };
  // Daniel 8. Dez: mehr Vorteile („dass man sofort Antworten bekommt etc“). Was Gratis auch hat, bekommt dort ein Häkchen.
  const compare = [
    ["Fragen an Debby", "3 pro Woche", "Unbegrenzt"],
    // Zeile „Nachfragen im Gespräch: zählen mit“ entfernt (8. Dez): Eine Antwort auf Debbys Frage zählt in Gratis nicht, das stimmte so nicht.
    ["Sofort Antwort, jedes Mal", false, true],
    ["Tag und Nacht, ohne Limit", false, true],
    ["Jeden Tag schreiben", false, true],
    ["Nicht bis Montag warten", false, true],
    ["Lange Gespräche", false, true],
    ["Sprachnachrichten", true, true],
    ["Debby merkt sich, um wen es geht", true, true],
    // Daniel 8. Dez: „anzahl situationen“. Die Seiten unter /de/demenz-situationen/ sind für alle frei, darum Häkchen in beiden Spalten.
    ["Tipps zu über 140 Situationen", true, true]
  ];
  const cell = (value, cls) => el("td", { class: cls }, [typeof value === "string" ? value : mark(value)]);
  const comparison = table ? el("table", { class: "wk-table" }, [
    el("thead", {}, [el("tr", {}, [el("th", { text: "Was du bekommst" }), el("th", { text: "Gratis" }),
      el("th", { class: "wk-plus" }, [el("span", { text: "Debby KI" })])])]),
    el("tbody", {}, compare.map(([label, freeValue, plusValue]) => el("tr", {}, [el("th", { scope: "row", text: label }),
      cell(freeValue, "wk-free"), cell(plusValue, "wk-plus")])))
  ]) : null;
  // „Vielleicht später“ entfernt (Daniel 8. Dez). Das × oben führt zurück zu WhatsApp. Der Knopf bleibt unten stehen wie bei Life360.
  const later = null;
  const other = () => (plan === "quartal" ? "jahr" : "quartal");
  const switcher = table ? el("button", { type: "button", class: "wk-switch", onclick: () => choose(other()) }) : null;
  if (table) {
    document.querySelector(".wk-who")?.setAttribute("hidden", "");
    root.append(el("div", { class: "wk-top" }, [
      // Nur das Profilbild, ohne Schriftzug: der Titel nennt Debby schon (Daniel 8. Dez).
      el("span", { class: "wk-brand" }, [el("img", { src: "/assets/debby/debby-rund-192.webp", width: "56", height: "56", alt: "Debby" })]),
      el("a", { class: "wk-close", href: WHATSAPP, "aria-label": "Schließen, zurück zu WhatsApp", text: "×", onclick: () => counter.once(`${way}_close`) })
    ]));
  }
  // Gruppe d: wie Facebook Plus. Alles, was in der Liste steht, ist im Abo wirklich dabei.
  const fb = layout === "facebook";
  const fbPrice = fb ? el("p", { class: "wk-fbprice" }) : null;
  const fbPlans = fb ? el("div", { class: "wk-plans", role: "radiogroup", "aria-label": "Laufzeit wählen", hidden: true }, rows) : null;
  const allPlans = fb ? el("button", { type: "button", class: "wk-allplans", "aria-expanded": "false", text: "Alle Abos",
    onclick: () => { fbPlans.hidden = !fbPlans.hidden; allPlans.setAttribute("aria-expanded", String(!fbPlans.hidden)); if (!fbPlans.hidden) fbPlans.scrollIntoView({ block: "center", behavior: "smooth" }); } }) : null;
  const fbCancel = fb ? el("p", { class: "wk-fbcancel" }) : null;
  if (fb) {
    document.querySelector(".wk-who")?.setAttribute("hidden", "");
    root.classList.add("wk-fbmode");
    const benefits = ["Fragen an Debby, so oft du willst", "Nachfragen, so viele du brauchst", "Jeden Tag, auch nachts",
      "Lange Gespräche, Schritt für Schritt", "Schreiben oder Sprachnachricht", "Kündigen per Nachricht „Abo“"];
    const check = () => { const svg = icon(["M5 12.5l4.5 4.5L19 7.5"]); svg.setAttribute("width", "22"); svg.setAttribute("height", "22"); return svg; };
    root.append(
      el("div", { class: "wk-hero" }, [
        el("a", { class: "wk-hero-close", href: WHATSAPP, "aria-label": "Schließen, zurück zu WhatsApp", text: "×", onclick: () => counter.once(`${way}_close`) }),
        // „Alle Abos“ oben rechts entfernt (Daniel 8. Dez). D verkauft 3 Monate, der Link /k/<ref>/jahr zeigt 1 Jahr.
        el("img", { src: "/assets/debby/debby-rund-192.webp", width: "112", height: "112", alt: "" })
      ]),
      el("section", { class: "wk-sheet" }, [
        el("span", { class: "wk-handle", "aria-hidden": "true" }),
        title,
        el("p", { class: "wk-fbsub", text: "Schreib Debby, so oft du willst." }),
        fbPrice,
        el("span", { class: "wk-pill", text: "Direkt in WhatsApp" }),
        fbPlans,
        el("ul", { class: "wk-checks" }, benefits.map((text) => el("li", {}, [el("span", { class: "wk-yes", "aria-hidden": "true" }, [check()]), text]))),
        el("p", { class: "wk-fine" }, [
          "Debby ist eine KI, kein Mensch. Keine medizinische Beratung. Im Notfall: 112.", el("br"),
          el("a", { href: "/abo/widerruf.html", text: "Widerruf" }), " · ",
          el("a", { href: "/datenschutz.html#whatsapp", text: "Datenschutz" }), " · ",
          el("a", { href: "/impressum.html", text: "Impressum" })
        ]),
        el("div", { class: "wk-foot" }, [terms, el("div", { class: "wk-cta-wrap" }, [cta, ...Object.values(slots)]), fbCancel, alt, note])
      ])
    );
  }
  // Gruppe e: wie Color Premium (Adapty-Bibliothek). Weiß, großes Bild, Name, drei Striche, Preis-Satz, „Weiter“, kleine Links.
  const color = layout === "color";
  const colorOffer = color ? el("p", { class: "wk-coffer" }) : null;
  const colorMin = color ? el("span") : null;
  if (color) {
    document.querySelector(".wk-who")?.setAttribute("hidden", "");
    root.classList.add("wk-colormode");
    root.append(
      el("img", { class: "wk-cimg", src: "/assets/debby/debby-rund-192.webp", width: "168", height: "168", alt: "" }),
      el("h1", { text: "Debby KI" }),
      el("ul", { class: "wk-cdash" }, ["Frag Debby, so oft du willst", "Jeden Tag, auch nachts", "Direkt in WhatsApp"].map((text) => el("li", { text: `- ${text}` }))),
      colorOffer,
      el("div", { class: "wk-cta-wrap" }, [cta, ...Object.values(slots)]),
      alt,
      note,
      el("p", { class: "wk-clinks" }, [
        el("a", { href: "/nutzungsbedingungen.html", text: "Nutzungsbedingungen" }), " ",
        el("a", { href: "/abo/widerruf.html", text: "Widerruf" }), " ",
        el("a", { href: "/datenschutz.html#whatsapp", text: "Datenschutz" }), " ",
        el("a", { href: "/impressum.html", text: "Impressum" }), el("br"),
        colorMin, "Debby ist eine KI · Notfall 112"
      ])
    );
  }
  // root.append schreibt null als Text „null“: leere Teile (later, switcher) vorher entfernen.
  if (!fb && !color) root.append(...[
    title,
    ...(table ? [comparison] : [free, sub, el("div", { class: "wk-plans", role: "radiogroup", "aria-label": "Laufzeit wählen" }, rows)]),
    // Text UNTER dem Knopf, freie Fläche darüber (Daniel 7. Dez, wie /start/).
    table ? el("div", { class: "wk-cfoot" }, [el("div", { class: "wk-cta-wrap" }, [cta, ...Object.values(slots)])])
      : el("div", { class: "wk-cta-wrap" }, [cta, ...Object.values(slots)]),
    later,
    terms,
    switcher,
    alt,
    note,
    el("p", { class: "wk-fine" }, [
      "Debby ist eine KI, kein Mensch. Keine medizinische Beratung. Im Notfall: 112.", el("br"),
      el("a", { href: "/nutzungsbedingungen.html", text: "Nutzungsbedingungen" }), " · ",
      el("a", { href: "/abo/widerruf.html", text: "Widerruf" }), " · ",
      el("a", { href: "/datenschutz.html#whatsapp", text: "Datenschutz" }), " · ",
      el("a", { href: "/impressum.html", text: "Impressum" })
    ])
  ].filter(Boolean));

  const ready = {};
  const mounting = {};
  let leaving = false;
  const sync = () => {
    for (const row of rows) {
      row.setAttribute("aria-checked", String(row.dataset.plan === plan));
      row.querySelector(".wk-line").textContent = PLANS[row.dataset.plan].line;
      row.querySelector(".wk-day").textContent = PLANS[row.dataset.plan].perDay;
    }
    if (color) {
      // Zweizeilig wie Color („Try 3 days for free. / Then $9.99/week. Cancel anytime.“), Daniel 8. Dez.
      const min = plan === "jahr" ? "Mindestlaufzeit 1 Jahr" : "Mindestlaufzeit 3 Monate";
      colorOffer.replaceChildren(...(trialDays ? ["Probiere 7 Tage gratis.", el("br"), `Dann ${PLANS[plan].line}. Vorher kündbar.`]
        : [`${PLANS[plan].line}.`, el("br"), `${min}, dann mit 1 Monat Frist kündbar.`]));
      colorMin.textContent = trialDays ? `${min} · ` : "";
    }
    if (fb) {
      // Wie Facebook: Bedingungen über dem Knopf, „Cancel anytime“ darunter (bei uns ehrlich: nur in der Probezeit jederzeit).
      // Zweizeilig (Daniel 8. Dez): Preiszeile fett, darunter Mindestlaufzeit und Bedingungen.
      terms.replaceChildren(el("b", { class: "wk-line1", text: `${trialDays ? PLANS[plan].head : PLANS[plan].line}.` }),
        el("span", { class: "wk-line2" }, [plan === "jahr" ? "Mindestlaufzeit 1 Jahr · " : "Mindestlaufzeit 3 Monate · ",
          el("a", { href: "/nutzungsbedingungen.html", text: "Nutzungsbedingungen" })]));
      title.replaceChildren(...(trialDays ? ["Probiere ", el("span", { text: "Debby\u00a0KI" }), el("br"), "7\u00a0Tage gratis"] : [el("span", { text: "Debby\u00a0KI" }), el("br"), "schreib, so oft du willst"]));
      fbPrice.textContent = `${trialDays ? "Danach " : ""}${PLANS[plan].line} · inkl. MwSt.`;
      fbCancel.textContent = trialDays ? "In den 7 Tagen jederzeit kostenlos kündbar." : "Mit 1 Monat Frist zum Laufzeitende kündbar.";
    } else
    terms.replaceChildren(...(trialDays ? [el("b", { class: "wk-head", text: PLANS[plan].head }), PLANS[plan].trial] : [PLANS[plan].terms]));
    if (!fb && !color) { // C-Titel wie Life360 „Reclaim your peace of mind with Gold trial“ (Daniel 8. Dez: „passende Übersetzung und Adaptierung“).
    // Titel (Daniel 8. Dez: „Nie mehr allein mit schwierigen Momenten mit Debby, die Demenz Coach KI“, dann ohne Schriftzug darüber), ohne „7 Tage gratis“ („macht doch auch nicht Life360“); die Gratis-Tage stehen klein unter dem Knopf.
    if (table) title.replaceChildren("Nie mehr allein mit schwierigen Momenten", el("br"), el("span", { class: "wk-tsub", text: "mit Debby, der Demenz\u00a0Coach\u00a0KI" }));
    else title.textContent = trialDays ? "Probiere Debby\u00a0KI 7\u00a0Tage gratis aus" : "Schreib Debby, so oft du willst";
    }
    if (switcher) {
      const next = plansFor(arm)[other()];
      switcher.textContent = other() === "jahr" ? `Lieber 1 Jahr für ${next.line.replace(" im Jahr", "")}?` : `Lieber 3 Monate für ${next.line.replace(" alle 3 Monate", "")}?`;
    }
    for (const tag of root.querySelectorAll(".wk-gratis")) tag.hidden = !trialDays;
    free.hidden = !trialDays || layout === "ohne";
    sub.hidden = Boolean(trialDays) && layout !== "ohne";
    if (!leaving) cta.textContent = color ? "Weiter" : trialDays ? (fb ? "Für 0 € ausprobieren" : CTA_TRIAL) : "Jetzt freischalten →";
    for (const [key, slot] of Object.entries(slots)) slot.hidden = key !== plan || !ready[key];
    cta.classList.toggle("wk-under-ap", visibleApplePay && Boolean(ready[plan]));
    alt.hidden = !ready[plan];
  };
  function choose(key) {
    if (key === plan) return;
    plan = key;
    counter.count(`${way}_price`);
    note.hidden = true;
    sync();
    mount(key);
  }
  // Stripe-Seite (Karte, Google Pay, PayPal …): Sitzung mit Probezeit und Kennung vom Server, dann Weiterleitung.
  // Meldet der Server eine andere Probezeit als angezeigt (Kennung hatte schon ein Abo), leitet die Seite nicht sofort weiter:
  // Sie zeigt erst die richtigen Texte. Der nächste Tipp nutzt dieselbe Stripe-Seite.
  let waiting = null;
  async function toStripe(why) {
    if (leaving) return;
    if (waiting && waiting.plan === plan) { leaving = true; counter.once(`${way}_checkout`); rememberWay(); markLeft(); location.href = waiting.url; setTimeout(() => { leaving = false; }, 4000); return; }
    leaving = true;
    note.hidden = true;
    counter.once(`${way}_cta`);
    if (plan === "jahr") counter.once(`${way}_jahr`);
    cta.textContent = "Einen Moment …";
    try {
      const shownKey = () => `${trialDays}|${priceKey(arm)}`;
      const shown = shownKey();
      const session = await createSession(plan, { hosted: true });
      if (session?.subscribed) return;
      if (!session?.url) throw new Error("no_url");
      if (shownKey() !== shown) {
        waiting = { plan, url: session.url };
        leaving = false;
        sync();
        note.textContent = shown.startsWith(`${trialDays}|`) ? "Bitte prüfe den Preis noch einmal. Tippe dann noch einmal."
          : trialDays ? "Gute Nachricht: Die ersten 7 Tage sind gratis. Tippe noch einmal."
          : "Du hattest schon einmal ein Abo. Darum gibt es keine Gratis-Tage. Tippe noch einmal, um weiterzumachen.";
        note.hidden = false;
        return;
      }
      counter.once(`${way}_checkout`);
      rememberWay();
      markLeft();
      location.href = session.url;
      // Zurück-Taste aus Stripe (bfcache): Knopf wieder freigeben.
      setTimeout(() => { leaving = false; sync(); }, 4000);
    } catch (problem) {
      reportFault(`checkout_wa_session_${faultName(problem)}`);
      leaving = false;
      sync();
      note.textContent = "Das hat nicht geklappt. Du hast nichts bezahlt. Bitte tippe noch einmal.";
      note.hidden = false;
    }
    void why;
  }
  onSubscribed = () => finalScreen({ title: "Du hast schon ein Abo", text: "Schreib Debby einfach weiter in WhatsApp. Zum Verwalten oder Kündigen schreib ihr „Abo“.",
    button: "Zurück zu WhatsApp", href: WHATSAPP, auto: false });
  onTrial = () => sync();
  // Zurück-Taste aus Stripe mit bfcache: Das Modul läuft nicht neu, darum hier den Abbruch zählen.
  addEventListener("pageshow", (event) => { if (event.persisted) countReturn(); leaving = false; sync(); });

  async function mount(key) {
    if (!applePayDevice || ready[key] || mounting[key]) return;
    mounting[key] = (async () => {
      try {
        const shown = await mountApplePay(slots[key], key, {
          onError: (message) => { note.textContent = message; note.hidden = false; }
        });
        if (shown) { ready[key] = true; counter.once(`${way}_apready`); sync(); }
      } finally { mounting[key] = null; }
    })();
  }
  sync();
  mount(plan);
}

// ---- Apple Pay (Stripe Express Checkout, Checkout-Sitzung vom Server) -----------------------------------------------
function loadStripe() {
  if (window.Stripe) return Promise.resolve();
  if (window.__dcStripeLoading) return window.__dcStripeLoading;
  window.__dcStripeLoading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = STRIPE_SRC;
    script.onload = resolve;
    script.onerror = () => { window.__dcStripeLoading = null; reject(new Error("stripe.js failed")); };
    document.head.append(script);
  });
  return window.__dcStripeLoading;
}

async function post(path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${config.endpoint}${path}`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: controller.signal, credentials: "omit" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.message || `HTTP ${response.status}`), { code: data.code, status: response.status });
    return data;
  } finally { clearTimeout(timer); }
}

// Fassung der Nutzungsbedingungen, die diese Seite verlinkt. Spart den Abruf von /config (schneller Apple Pay).
// Ändert der Server die Fassung, antwortet er terms_outdated; dann holt die Seite die neue Fassung einmal von /config.
let termsVersion = "2026-11-08-web-terms-v1";
async function currentTermsVersion() {
  if (termsVersion) return termsVersion;
  const response = await fetch(`${config.endpoint}/config`, { credentials: "omit" });
  const data = await response.json();
  termsVersion = data?.textVersions?.terms;
  if (!termsVersion) throw new Error("no_terms_version");
  return termsVersion;
}

// Sitzung beim Server. Antwortet er „schon ein Abo“, zeigt die Seite den Hinweis; neue Fassung der Bedingungen: einmal neu holen.
let onSubscribed = () => {};
let onTrial = () => {};
async function createSession(planKey, { hosted }) {
  const ask = async () => post("/whatsapp-session", { plan: planKey, ref: ref || undefined, arm, termsVersion: await currentTermsVersion(), ...(hosted ? { hosted: true } : {}) });
  let session;
  try { session = await ask(); }
  catch (problem) {
    if (problem.code === "already_subscribed") { onSubscribed(); return { subscribed: true }; }
    if (problem.code !== "terms_outdated") throw problem;
    termsVersion = null;
    session = await ask();
  }
  let changed = false;
  if (Number.isInteger(session?.trialDays) && session.trialDays !== trialDays) { trialDays = session.trialDays; changed = true; }
  // Gruppe ohne Preise im Server: Er verkauft zu den Preisen von a. Die Seite zeigt dann diese Preise.
  if (typeof session?.arm === "string" && session.arm !== arm && Object.hasOwn(ARMS, session.arm)) {
    if (priceKey(session.arm) !== priceKey(arm)) changed = true;
    arm = session.arm;
    PLANS = plansFor(arm);
  }
  if (changed) onTrial();
  return session;
}

async function mountApplePay(slot, planKey, { onError }) {
  if (!config.endpoint) return false;
  try {
    const tag = (where) => (problem) => { throw Object.assign(problem instanceof Error ? problem : new Error(String(problem)), { where }); };
    const [session] = await Promise.all([createSession(planKey, { hosted: false }).catch(tag("session")), loadStripe().catch(tag("stripejs"))]);
    if (session?.subscribed) return false;
    if (!session?.clientSecret || !session.publishableKey) return false;
    const stripe = window.Stripe(session.publishableKey, { locale: "de" });
    const init = stripe.initCheckoutElementsSdk ?? stripe.initCheckout;
    const checkout = await init.call(stripe, { clientSecret: session.clientSecret,
      elementsOptions: { appearance: { theme: "stripe", variables: { colorPrimary: "#47408c", borderRadius: "999px" } } } });
    const express = checkout.createExpressCheckoutElement({
      buttonType: { applePay: "subscribe" }, buttonHeight: 55, layout: { maxColumns: 1, maxRows: 1, overflow: "auto" },
      paymentMethods: { applePay: "always", googlePay: "never", link: "never", paypal: "never", amazonPay: "never", klarna: "never" }
    });
    const visible = new Promise((resolve) => {
      let answered = false;
      express.on("availablepaymentmethodschange", ({ paymentMethods }) => { answered = true; resolve(Boolean(paymentMethods?.applePay)); });
      setTimeout(() => { if (!answered) reportFault("checkout_wa_ap_timeout"); resolve(false); }, 12_000);
    });
    express.on("confirm", async (event) => {
      counter.once(`${way}_applepay_ok`);
      rememberWay();
      try {
        const loaded = await checkout.loadActions?.();
        const result = await (loaded?.actions ?? checkout).confirm({ expressCheckoutConfirmEvent: event });
        if (result?.type === "error" || result?.error) reportFault(`checkout_wa_ap_confirm_${faultName({ code: result?.error?.code || result?.error?.type || "error" })}`);
        if (result?.type === "error" || result?.error) onError("Die Zahlung hat nicht geklappt. Du hast nichts bezahlt. Versuch es noch einmal oder tippe auf „Andere Zahlungsmöglichkeiten“.");
      } catch (problem) {
        reportFault(`checkout_wa_ap_confirm_${faultName(problem)}`);
        onError("Die Zahlung hat nicht geklappt. Du hast nichts bezahlt. Versuch es noch einmal oder tippe auf „Andere Zahlungsmöglichkeiten“.");
      }
    });
    // Tipp auf Stripes Apple-Pay-Knopf (iframe): Der Fokus wandert ins iframe, das Fenster verliert ihn. Nur für die Zähler.
    addEventListener("blur", () => {
      if (!slot.contains(document.activeElement)) return;
      counter.once(`${way}_cta`); counter.once(`${way}_applepay`);
      if (planKey === "jahr") counter.once(`${way}_jahr`);
    });
    express.mount(slot);
    return await visible;
  } catch (problem) {
    if (params.has("debug")) console.warn("apple pay", problem?.code || problem?.message);
    // 429 bei der Vorbereitung ist gewollt (Limit) und kein Fehler für den Kunden, wie in abo/kasse.js.
    if (problem?.where === "stripejs") reportFault("checkout_wa_stripejs");
    else if (problem?.where === "session") { if (problem?.code !== "already_subscribed" && problem?.status !== 429) reportFault(`checkout_wa_ap_session_${faultName(problem)}`); }
    else reportFault(`checkout_wa_ap_init_${faultName(problem)}`);
    // Apple Pay geht nicht: Der lila Knopf öffnet weiter die Stripe-Seite. Nichts für den Kunden zu tun.
    return false;
  }
}

// ---- Start (am Ende: alle Werte oben sind dann initialisiert) -------------------------------------------------------
if (params.get("status") === "fertig") {
  // Weg der gezeigten Seite (Speicher). Sonst aus ?t= (Server: Gruppe mit eigenen Preisen), sonst a.
  clearLeft();
  const backArm = params.get("t");
  counter.once(`${storedWay() || (backArm && /^[b-h]$/.test(backArm) ? `wa${backArm}` : "wa")}_fertig`);
  finalScreen({ title: "Danke! Dein Kauf hat geklappt.", text: "Schreib Debby jetzt einfach weiter in WhatsApp. Du kannst so oft fragen, wie du willst.",
    button: "Zurück zu WhatsApp", href: WHATSAPP_BOOKED, auto: true });
} else {
  render();
}
