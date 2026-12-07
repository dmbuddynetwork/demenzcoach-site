// Kaufseite für Debbys WhatsApp-Link (Daniel, 7. Dez 2026: „vorgeschaltete Seite für Apple Pay, wenn es nicht geht, dann direkt
// Stripe“ + „den Preis gar nicht erst in der WhatsApp-Nachricht nennen und dem Nutzer auf der Paywall die Entscheidung“).
// Adresse aus dem Chat: /k/<Kauf-Kennung des Bots>[/jahr] (der Worker liefert diese Seite direkt aus).
// Auch: /whatsapp/kaufen/?r=<Kennung>&p=quartal|jahr.
// - Geräte mit Apple Pay: Stripes Express-Knopf liegt unsichtbar über dem lila Knopf. Ein Tipp öffnet Apple Pay. Die Sitzung legt
//   der Server an (POST /whatsapp-session, Club-Preis + client_reference_id). Darunter „Andere Zahlungsmöglichkeiten“ = Stripe-Link.
// - Ohne Apple Pay (oder solange Apple Pay noch lädt): der lila Knopf öffnet den Stripe-Zahlungslink des gewählten Plans, wie bisher im Chat.
// - Nach dem Kauf: ?status=fertig öffnet WhatsApp von selbst („Ich habe gebucht“), wie die Weiterleitung der Zahlungslinks.
// Tests: ?ap=1 erzwingt Apple Pay, ?ap=0 schaltet es ab. Zähler ohne Einwilligung (abo/zaehler.js): wa_view, wa_price (anderer Plan),
// wa_cta (Knopf getippt), wa_checkout (zur Stripe-Seite), wa_applepay (Apple-Pay-Knopf getippt), wa_applepay_ok (Apple Pay bestätigt).

const STRIPE_SRC = "https://js.stripe.com/dahlia/stripe.js";
const WHATSAPP = "https://wa.me/4915204771388";
const WHATSAPP_BOOKED = `${WHATSAPP}?text=${encodeURIComponent("Ich habe gebucht")}`;
const PLANS = Object.freeze({
  quartal: { name: "3 Monate", line: "29,99 € alle 3 Monate", perMonth: "10 €", badge: "Beliebt",
    terms: "29,99 € alle 3 Monate, inkl. MwSt. Mindestens 3 Monate, danach jederzeit mit 1 Monat Frist kündbar.",
    link: "https://buy.stripe.com/dRmbJ17QQ8TP85s79Z1ZS00" },
  jahr: { name: "1 Jahr", line: "79,99 € im Jahr", perMonth: "6,67 €", badge: "33 % günstiger",
    terms: "79,99 € im Jahr, inkl. MwSt. Mindestens 1 Jahr, danach jederzeit mit 1 Monat Frist kündbar.",
    link: "https://buy.stripe.com/eVqcN59YYc613PcgKz1ZS01" }
});

const params = new URLSearchParams(location.search);
const short = /^\/k(?:\/([A-Za-z0-9_-]*))?(?:\/(quartal|jahr))?\/?$/.exec(location.pathname);
const rawRef = (short ? short[1] : params.get("r")) || "";
const ref = /^[A-Za-z0-9_-]{16,64}$/.test(rawRef) ? rawRef : "";
let plan = (short ? short[2] : params.get("p")) === "jahr" ? "jahr" : "quartal";
const config = window.DEMENZ_ABO_CONFIG || {};
const root = document.getElementById("wk");
const counter = window.DemenzZaehler || { once() {}, count() {} };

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

export function paymentLink(planKey, reference = ref) {
  const url = new URL(PLANS[planKey].link);
  if (reference) url.searchParams.set("client_reference_id", reference);
  return url.href;
}

const applePayDevice = (() => {
  if (params.get("ap") === "0") return false;
  if (params.get("ap") === "1") return true;
  try { return window.ApplePaySession?.canMakePayments?.() === true; } catch { return false; }
})();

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
  counter.once("wa_view");
  const rows = Object.entries(PLANS).map(([key, item]) => el("button", {
    type: "button", class: "wk-plan", role: "radio", "aria-checked": String(key === plan), "data-plan": key,
    onclick: () => choose(key)
  }, [
    el("span", { class: "wk-badge", text: item.badge }),
    el("span", { class: "wk-radio", "aria-hidden": "true" }),
    el("span", {}, [el("b", { text: item.name }), el("small", { text: item.line })]),
    el("span", { class: "wk-price" }, [el("b", { text: item.perMonth }), el("small", { text: "pro Monat" })])
  ]));
  const terms = el("p", { class: "wk-terms", id: "wk-terms", text: PLANS[plan].terms });
  const cta = el("button", { type: "button", class: "wk-cta", id: "wk-cta", "aria-describedby": "wk-terms", text: "Jetzt freischalten →", onclick: () => toStripe("cta") });
  const slots = Object.fromEntries(Object.keys(PLANS).map((key) => [key, el("div", { class: "wk-slot", "data-ap-slot": key, hidden: true })]));
  const alt = el("button", { type: "button", class: "wk-alt", hidden: true, text: "Andere Zahlungsmöglichkeiten", onclick: () => toStripe("alt") });
  const note = el("p", { class: "wk-note", role: "status", hidden: true });
  root.append(
    el("h1", { text: "Schreib Debby, so oft du willst" }),
    el("p", { class: "wk-sub", text: "Ohne Grenze, jeden Tag, auch nachts. Du schreibst einfach in WhatsApp weiter." }),
    el("div", { class: "wk-plans", role: "radiogroup", "aria-label": "Laufzeit wählen" }, rows),
    terms,
    el("div", { class: "wk-cta-wrap" }, [cta, ...Object.values(slots)]),
    alt,
    note,
    el("p", { class: "wk-trust", text: "Jederzeit online kündbar, ohne Anmeldung." }),
    el("p", { class: "wk-fine" }, [
      "Debby ist eine KI, kein Mensch. Keine medizinische Beratung. Im Notfall: 112.", el("br"),
      el("a", { href: "/nutzungsbedingungen.html", text: "Nutzungsbedingungen" }), " · ",
      el("a", { href: "/abo/widerruf.html", text: "Widerruf" }), " · ",
      el("a", { href: "/datenschutz.html#whatsapp", text: "Datenschutz" }), " · ",
      el("a", { href: "/impressum.html", text: "Impressum" })
    ])
  );

  const ready = {};
  const mounting = {};
  let leaving = false;
  const sync = () => {
    for (const row of rows) row.setAttribute("aria-checked", String(row.dataset.plan === plan));
    terms.textContent = PLANS[plan].terms;
    for (const [key, slot] of Object.entries(slots)) slot.hidden = key !== plan || !ready[key];
    alt.hidden = !ready[plan];
  };
  function choose(key) {
    if (key === plan) return;
    plan = key;
    counter.count("wa_price");
    note.hidden = true;
    sync();
    mount(key);
  }
  function toStripe(why) {
    if (leaving) return;
    leaving = true;
    counter.once(why === "alt" ? "wa_checkout" : "wa_cta");
    if (why !== "alt") counter.once("wa_checkout");
    location.href = paymentLink(plan);
    // Zurück-Taste aus Stripe (bfcache): Knopf wieder freigeben.
    setTimeout(() => { leaving = false; }, 4000);
  }
  addEventListener("pageshow", () => { leaving = false; });

  async function mount(key) {
    if (!applePayDevice || ready[key] || mounting[key]) return;
    mounting[key] = (async () => {
      try {
        const shown = await mountApplePay(slots[key], key, {
          onError: (message) => { note.textContent = message; note.hidden = false; },
          onSubscribed: () => finalScreen({ title: "Du hast schon ein Abo 💜", text: "Schreib Debby einfach weiter in WhatsApp. Zum Verwalten oder Kündigen schreib ihr „Abo“.",
            button: "Zurück zu WhatsApp", href: WHATSAPP, auto: false })
        });
        if (shown) { ready[key] = true; sync(); }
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

async function mountApplePay(slot, planKey, { onError, onSubscribed }) {
  if (!config.endpoint) return false;
  try {
    const [, version] = await Promise.all([loadStripe(), currentTermsVersion()]);
    let session;
    try {
      session = await post("/whatsapp-session", { plan: planKey, ref: ref || undefined, termsVersion: version });
    } catch (problem) {
      if (problem.code === "already_subscribed") { onSubscribed(); return false; }
      if (problem.code === "terms_outdated") { termsVersion = null; session = await post("/whatsapp-session", { plan: planKey, ref: ref || undefined, termsVersion: await currentTermsVersion() }); }
      else throw problem;
    }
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
      express.on("availablepaymentmethodschange", ({ paymentMethods }) => resolve(Boolean(paymentMethods?.applePay)));
      setTimeout(() => resolve(false), 12_000);
    });
    express.on("confirm", async (event) => {
      counter.once("wa_applepay_ok");
      try {
        const loaded = await checkout.loadActions?.();
        const result = await (loaded?.actions ?? checkout).confirm({ expressCheckoutConfirmEvent: event });
        if (result?.type === "error" || result?.error) onError("Die Zahlung hat nicht geklappt. Du hast nichts bezahlt. Versuch es noch einmal oder tippe auf „Andere Zahlungsmöglichkeiten“.");
      } catch {
        onError("Die Zahlung hat nicht geklappt. Du hast nichts bezahlt. Versuch es noch einmal oder tippe auf „Andere Zahlungsmöglichkeiten“.");
      }
    });
    // Tipp auf Stripes Apple-Pay-Knopf (iframe): Der Fokus wandert ins iframe, das Fenster verliert ihn. Nur für die Zähler.
    addEventListener("blur", () => { if (slot.contains(document.activeElement)) { counter.once("wa_cta"); counter.once("wa_applepay"); } });
    express.mount(slot);
    return await visible;
  } catch (problem) {
    if (params.has("debug")) console.warn("apple pay", problem?.code || problem?.message);
    // Apple Pay geht nicht: Der lila Knopf öffnet weiter die Stripe-Seite. Nichts für den Kunden zu tun.
    return false;
  }
}

// ---- Start (am Ende: alle Werte oben sind dann initialisiert) -------------------------------------------------------
if (params.get("status") === "fertig") {
  finalScreen({ title: "Danke! Dein Kauf hat geklappt. 💜", text: "Schreib Debby jetzt einfach weiter in WhatsApp. Du kannst so oft fragen, wie du willst.",
    button: "Zurück zu WhatsApp", href: WHATSAPP_BOOKED, auto: true });
} else {
  render();
}
