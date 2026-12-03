// Willkommenspreis im Web (Daniel, 8. Nov 2026: „1. Jahr 49,99 €, Ausstieg 39,99 €“).
//
// Die Angebote kommen vom Server (POST {endpoint}/offer) mit fester Ablaufzeit und Signatur. Die Kasse
// (POST /session) wendet den Stripe-Gutschein nur an, solange das Angebot gilt (7 Tage, nur als technisches Fenster).
// Uhr „reserviert für 14:59“ (Daniel, 9. Nov 2026): nur mit echtem Ende (UWG Anhang Nr. 7). Der Server bindet das
// Willkommensfenster (15 Minuten) an einen Prüfwert der E-Mail; dieselbe E-Mail bekommt nie ein neues Fenster, auch nicht
// nach gelöschtem Browser-Speicher oder auf einem anderen Gerät. Danach gilt der normale Preis.
// Ein Ausstiegsangebot erscheint höchstens einmal pro Browser.
// Ohne E-Mail (Daniel, 1. Dez 2026, Kaufweg-Test: „Korrigiere Preisfehler“): Willkommenspreis 49,99 € für alle Einstiege,
// ohne Uhr und ohne Frist. Das technische Fenster (15 Minuten) wird vor dem Ablauf still erneuert (keepFresh), damit der
// Preis auf der Seite nie plötzlich auf 69,99 € springt und die Kasse immer ein gültiges Angebot bekommt.
(function (root) {
  "use strict";
  const config = root.DEMENZ_ABO_CONFIG || {};
  const storageKey = "demenzCoachAngebot";
  const kinds = ["exit", "intro"]; // bestes zuerst

  function read() {
    try {
      const value = JSON.parse(root.localStorage.getItem(storageKey) || "null");
      return value && typeof value === "object" ? value : {};
    } catch { return {}; }
  }
  function write(patch) {
    try { root.localStorage.setItem(storageKey, JSON.stringify({ ...read(), ...patch })); } catch { /* privates Fenster */ }
  }
  const valid = (offer) => Boolean(offer && typeof offer.token === "string" && Number(offer.expiresAt) > Date.now() && Number.isInteger(offer.firstYear));

  // Holt (oder setzt fort) ein Angebot beim Server. Ohne Verbindung: kein Angebot, normaler Preis.
  // Mit E-Mail: Fenster gilt für diese Adresse (Server). Antwort 409 = Fenster vorbei, dann kein Angebot mehr.
  let pending = Promise.resolve(null);
  const keepers = new Set();
  function start(kind, options = {}) {
    const run = startNow(kind, options);
    run.then((offer) => { if (offer) keepers.forEach((arm) => arm()); }, () => {});
    pending = run.catch(() => null);
    return run;
  }
  // fresh: ein neues Fenster ohne das alte Zeichen (nur ohne E-Mail, für keepFresh).
  async function startNow(kind, { email = "", fresh = false } = {}) {
    if (!config.endpoint) return null;
    const saved = fresh ? null : read()[kind];
    const response = await fetch(`${config.endpoint}/offer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, ...(saved ? { expiresAt: saved.expiresAt, token: saved.token } : {}), ...(email ? { email } : {}) })
    }).catch(() => null);
    if (response?.status === 409) { drop(kind); write({ [`${kind}Ended`]: true }); return null; }
    if (!response?.ok) return null;
    const offer = await response.json().catch(() => null);
    if (!valid(offer)) return null;
    const keep = { kind: offer.kind, expiresAt: offer.expiresAt, token: offer.token, firstYear: offer.firstYear, regular: offer.regular, emailBound: offer.emailBound === true };
    write({ [kind]: keep });
    return keep;
  }

  // Das beste noch gültige Angebot (Ausstieg vor Willkommen), sonst null.
  function current() {
    const saved = read();
    for (const kind of kinds) if (valid(saved[kind])) return saved[kind];
    return null;
  }
  const forCheckout = () => {
    const offer = current();
    return offer ? { kind: offer.kind, expiresAt: offer.expiresAt, token: offer.token } : null;
  };
  function drop(kind) {
    const saved = read();
    delete saved[kind];
    try { root.localStorage.setItem(storageKey, JSON.stringify(saved)); } catch { /* */ }
  }
  const ended = (kind) => read()[`${kind}Ended`] === true;
  // Wartet, bis die zuletzt gestartete Anfrage beantwortet ist (höchstens maxMs). Apple Pay wird erst danach vorbereitet,
  // sonst entsteht eine Sitzung ohne Gutschein, während die Seite schon 49,99 € zeigt.
  const settled = (maxMs = 4000) => Promise.race([pending, new Promise((resolve) => root.setTimeout(resolve, maxMs))]).then(() => current());
  // Hält ein Angebot ohne E-Mail frisch: eine Minute vor dem Ablauf ein neues Fenster holen. Ein an die E-Mail gebundenes
  // Fenster endet wirklich (echte Uhr); dann fällt es weg. onChange(offer|null) bei jeder Änderung. Gibt eine Stopp-Funktion zurück.
  function keepFresh(onChange) {
    let timer = null, stopped = false;
    const arm = () => {
      root.clearTimeout(timer);
      const offer = current();
      if (stopped || !offer) return;
      const wait = Math.max(0, offer.expiresAt - Date.now() - (offer.emailBound ? -500 : 60_000));
      timer = root.setTimeout(async () => {
        if (stopped) return;
        const now = current();
        if (!now || now.token !== offer.token) return arm();
        if (now.emailBound) { drop(now.kind); onChange?.(current()); return arm(); }
        const next = await start(now.kind, { fresh: true }).catch(() => null);
        if (!next && Number(now.expiresAt) <= Date.now() + 1000) drop(now.kind);
        onChange?.(current());
        // Ohne neues Fenster (Server weg): kurz vor dem echten Ende noch einmal versuchen, danach fällt es weg.
        if (!next && current()) timer = root.setTimeout(arm, 20_000); else arm();
      }, Math.min(wait, 2 ** 31 - 1));
    };
    keepers.add(arm);
    arm();
    return () => { stopped = true; keepers.delete(arm); root.clearTimeout(timer); };
  }
  const exitShown = () => read().exitShown === true;
  const markExitShown = () => write({ exitShown: true });

  // „14:59“ bis zum Ablauf; ruft onTick jede Sekunde und onEnd einmal am Ende.
  function countdown(offer, onTick, onEnd) {
    let timer = null;
    const tick = () => {
      const left = Math.max(0, Math.ceil((offer.expiresAt - Date.now()) / 1000));
      onTick(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`);
      if (left === 0) { root.clearInterval(timer); onEnd?.(); }
    };
    tick();
    timer = root.setInterval(tick, 1000);
    return () => root.clearInterval(timer);
  }

  root.DemenzAngebot = Object.freeze({ start, current, forCheckout, drop, ended, exitShown, markExitShown, countdown, settled, keepFresh });
})(typeof window !== "undefined" ? window : globalThis);
