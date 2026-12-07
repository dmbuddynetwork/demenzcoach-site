// Spinoff-Framework: Startseite (Frage -> Ziel -> Antwort) und Angebotsseite (Kasse) für alle Spinoffs.
// KI: gemeinsamer Client window.DemenzTranslatorAI (demenz-uebersetzer/translator-ai.js), gleiches Backend wie Demenz.
// Das Backend erkennt die Marke an der Domain der Anfrage (Origin) und nimmt deren Thema und Regeln.
// Kasse: gemeinsames Modul /abo/kasse.js (Stripe), Werte aus window.SITE_BRAND über /abo/abo-config.js.
const $ = (selector) => document.querySelector(selector);
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; };
// Anonyme Zähler je Marke (POST /c/<event> im Spinoff-Worker): kein Cookie, keine Kennung.
const utmContent = (() => { try { return new URLSearchParams(location.search).get("utm_content") || ""; } catch { return ""; } })();
const track = (event, key = "") => {
  try {
    const body = JSON.stringify({ key, utm_content: utmContent, path: location.pathname });
    if (!navigator.sendBeacon?.(`/c/${event}`, body)) fetch(`/c/${event}`, { method: "POST", body, keepalive: true }).catch(() => {});
  } catch { /* Zählen stört nie */ }
};
const count = (name) => track(name);

function askPage() {
  const form = $("#sp-ask");
  if (!form) return;
  const input = $("#sp-input"), button = $("#sp-ask-button"), result = $("#sp-result"), teaser = $("#sp-teaser");
  const ai = window.DemenzTranslatorAI;
  // Nach einer Antwort: kurzer Hinweis mit Knopf zu den Preisen (#preise) oder zur Angebotsseite.
  const showOffer = () => { if (teaser) teaser.hidden = false; };
  const words = result.dataset;
  const show = (...nodes) => { hideTileAnswers(); result.replaceChildren(...nodes); result.hidden = false; result.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const busy = (on) => { button.disabled = on; button.textContent = on ? "Einen Moment …" : form.dataset.label; };
  form.dataset.label = button.textContent;

  // Marken-Texte für Sonderfälle (brand.json texts.safetyNote / texts.offTopic).
  const texts = window.SITE_BRAND?.texts || {};
  // Sicherheitshinweis: Text vom Server plus feste Hilfenummern der Marke (der Server liefert nie Nummern).
  const alert = (message) => {
    const box = el("div", "sp-alert"); box.setAttribute("role", "alert");
    if (message) box.append(el("p", null, message));
    if (texts.safetyNote) box.append(el("p", null, texts.safetyNote));
    return box;
  };
  const render = (answer) => {
    if (answer?.kind === "answer" && Array.isArray(answer.phrases)) {
      const warn = answer.safetyLevel && answer.safetyLevel !== "standard" ? [alert(answer.safetyMessage)] : [];
      const nodes = [...warn, el("p", "sp-label", words.say || "Sag ruhig:"), ...answer.phrases.map((phrase) => el("p", "sp-bubble", `„${phrase}“`))];
      if (answer.nextStep) nodes.push(el("p", "sp-label", words.do || "Danach:"), el("p", "sp-next", answer.nextStep));
      show(...nodes); showOffer(); count("answer"); return;
    }
    if (answer?.kind === "self_support" && Array.isArray(answer.steps)) {
      show(...answer.steps.map((step) => el("p", "sp-next", step)), ...(answer.nextStep ? [el("p", "sp-next", answer.nextStep)] : []));
      showOffer(); return;
    }
    if (answer?.kind === "clarification" && answer.question) { show(el("p", "sp-bubble", answer.question)); input.focus(); return; }
    if (answer?.kind === "safety") {
      show(alert(answer.message || "Bei Gefahr: Notruf 112. Ärztlicher Bereitschaftsdienst: 116 117.")); return;
    }
    if (answer?.kind === "off_topic") { show(el("p", "sp-next", texts.offTopic || "Dabei kann ich hier nicht helfen. Beschreibe bitte eine Situation zum Thema dieser Seite.")); input.focus(); return; }
    // Freie Antworten aufgebraucht oder Zugang nötig: ehrlich sagen und das Angebot zeigen.
    if (answer?.kind === "access") { show(el("p", "sp-next", "Für heute sind die freien Antworten aufgebraucht. Die festen Antworten oben bleiben frei.")); showOffer(); return; }
    show(el("p", "sp-error", answer?.reason === "busy" ? "Gerade sind viele Anfragen da. Bitte gleich noch einmal." : "Das hat nicht geklappt. Bitte versuche es noch einmal."));
  };

  const askWith = async (text, goal) => {
    busy(true);
    try { render(await ai.ask(text, goal ? { goal } : {})); } finally { busy(false); }
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (text.length < 3) { input.focus(); return; }
    if (!ai) { render({ kind: "error" }); return; }
    count("ask");
    busy(true);
    let goals;
    try { goals = await ai.askGoals?.(text); } catch { goals = null; } finally { busy(false); }
    if (goals?.kind === "safety" || goals?.kind === "off_topic") { render(goals); return; }
    // Rückfrage vor den Zielen: Frage zeigen, die Person ergänzt ihren Text und schickt neu.
    if (goals?.kind === "goal_clarification") { show(el("p", "sp-bubble", goals.question)); input.focus(); return; }
    if (goals?.kind === "goals" && goals.goals?.length > 1) {
      const buttons = goals.goals.map((goal) => {
        const choice = el("button", "sp-goal", goal.label); choice.type = "button";
        choice.addEventListener("click", () => askWith(text, { id: goal.goal, label: goal.label }));
        return choice;
      });
      show(el("p", "sp-label", words.goalQuestion || "Was möchtest du erreichen?"), ...buttons);
      return;
    }
    const only = goals?.kind === "goals" && goals.goals?.length === 1 ? { id: goals.goals[0].goal, label: goals.goals[0].label } : undefined;
    await askWith(text, only);
  });
  for (const example of document.querySelectorAll(".sp-example")) {
    example.addEventListener("click", () => { input.value = example.textContent; form.requestSubmit(); });
  }
  // Bild-Kacheln für eigene Fragen: Beispieltext ins Feld und an die KI schicken.
  for (const tile of document.querySelectorAll("[data-ask]")) {
    tile.addEventListener("click", () => {
      track("tile", tile.dataset.askKey || "");
      input.value = tile.dataset.ask;
      form.scrollIntoView({ behavior: "smooth", block: "start" });
      form.requestSubmit();
    });
  }
}

function hideTileAnswers() {
  for (const answer of document.querySelectorAll("[data-tile-answer]")) answer.hidden = true;
  for (const tile of document.querySelectorAll(".sp-tile[data-tile]")) tile.setAttribute("aria-expanded", "false");
}

// Feste Antworten: Kachel antippen, Antwort zeigen, danach das Angebot.
function tilesPage() {
  const tiles = document.querySelectorAll(".sp-tile[data-tile]");
  if (!tiles.length) return;
  const teaser = $("#sp-teaser"), result = $("#sp-result");
  for (const tile of tiles) {
    tile.addEventListener("click", () => {
      const key = tile.dataset.tile;
      if (result) result.hidden = true;
      for (const other of tiles) other.setAttribute("aria-expanded", String(other === tile));
      let shown;
      for (const answer of document.querySelectorAll("[data-tile-answer]")) {
        answer.hidden = answer.dataset.tileAnswer !== key;
        if (!answer.hidden) shown = answer;
      }
      if (teaser) teaser.hidden = false;
      track("tile", key);
      shown?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
}

function offerPage() {
  const buttons = document.querySelectorAll("[data-plan]");
  if (!buttons.length) return;
  for (const button of buttons) {
    button.addEventListener("click", async () => {
      track("cta", button.dataset.plan);
      // Rauchtest (pricing.comingSoon): ehrlicher Hinweis statt Kasse. Kein Stripe, keine E-Mail.
      const plans = button.closest(".sp-plans");
      if (plans?.dataset.comingSoon === "true") {
        const note = plans.querySelector(".sp-soon");
        if (note) { note.hidden = false; note.scrollIntoView({ behavior: "smooth", block: "center" }); }
        return;
      }
      button.disabled = true;
      try {
        const kasse = await import("/abo/kasse.js");
        await kasse.open({ plan: button.dataset.plan, source: `spinoff_${window.SITE_BRAND?.id || "unbekannt"}` });
      } catch {
        const note = el("p", "sp-error", "Die Kasse konnte nicht öffnen. Bitte versuche es noch einmal.");
        button.after(note);
      } finally { button.disabled = false; }
    });
  }
}

// Beispiel-Antworten als Reiter (Pfeiltasten wechseln zwischen den Reitern).
function showcase() {
  const tabs = [...document.querySelectorAll(".sp-tab")];
  const select = (tab, focus) => {
    for (const other of tabs) {
      const on = other === tab;
      other.setAttribute("aria-selected", String(on));
      other.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(other.getAttribute("aria-controls"));
      if (panel) panel.hidden = !on;
    }
    if (focus) tab.focus();
  };
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      select(tabs[(index + step + tabs.length) % tabs.length], true);
    });
  });
}

// Feste Leiste unten auf dem Handy: erscheint, sobald das Eingabefeld aus dem Bild ist (nicht bei den Preisen).
function stickyBar() {
  const bar = $("#sp-sticky"), form = $("#sp-ask"), pricing = $("#preise");
  if (!bar || !form || !("IntersectionObserver" in window)) return;
  const seen = new Map();
  const update = () => { bar.hidden = Boolean(seen.get(form) || seen.get(pricing)); document.body.classList.toggle("sp-has-sticky", !bar.hidden); };
  const observer = new IntersectionObserver((entries) => { for (const entry of entries) seen.set(entry.target, entry.isIntersecting); update(); });
  observer.observe(form);
  if (pricing) observer.observe(pricing);
}

// Knöpfe zum Eingabefeld (#top): nach oben und gleich ins Feld.
function focusLinks() {
  const input = $("#sp-input");
  if (!input) return;
  for (const link of document.querySelectorAll('a[href="#top"]')) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      $("#sp-ask")?.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => input.focus({ preventScroll: true }), 450);
    });
  }
}

track("view", location.pathname === "/" ? "home" : location.pathname.replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "").slice(0, 40));
askPage();
tilesPage();
offerPage();
showcase();
stickyBar();
focusLinks();
