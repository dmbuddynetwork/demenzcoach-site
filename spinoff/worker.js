// Spinoff-Worker (Spinoff-Framework Schritt 3, Daniel 3. Dez 2026: „Spinoffs zuerst, SaaS-fähig“).
// Eine Worker-Instanz bedient alle Spinoff-Domains. Die Marke kommt aus der Domain (brands/<id>/brand.json).
// dementiacoachapp.com läuft NICHT hierüber, sondern weiter über ../cloudflare-worker.js.
//
// Drei Arten von Antworten:
// 1. Vorlagen (templates/*.html) mit Marken-Werten gefüllt: Startseite, Angebot, Impressum, 404, robots.txt.
// 2. Gemeinsame Kern-Seiten aus dem Repo (Kündigen, Widerruf, Garantie, Konto, Datenschutz, Nutzungsbedingungen)
//    mit Marken-Umschreibung: Name, Domain, Kontakt, Portal-Link, Farben, SITE_BRAND.
// 3. Gemeinsame Kern-Skripte und -Stile (Kasse, Anmeldung, KI-Client) unverändert aus dem Repo.
// Alles andere (Demenz-Inhalte) gibt es auf Spinoff-Domains nicht: 404.
import { BRANDS } from "./brands.js";
import layoutTemplate from "./templates/layout.html";
import homeTemplate from "./templates/home.html";
import askTemplate from "./templates/ask.html";
import tilesTemplate from "./templates/tiles.html";
import plansTemplate from "./templates/plans.html";
import offerTemplate from "./templates/angebot.html";
import imprintTemplate from "./templates/impressum.html";
import notFoundTemplate from "./templates/404.html";
import privacySmokeTemplate from "./templates/datenschutz-rauchtest.html";
import saasHomeTemplate from "./templates/saas-home.html";
import privacySaasTemplate from "./templates/datenschutz-saas.html";
// Startseite im Demenz-Look (Daniel, 7. Dez 2026: „mindestens genauso optimiert wie die Demenz Coach App“), wenn texts.sales da ist.
import salesLayoutTemplate from "./templates/sales-layout.html";
import salesHomeTemplate from "./templates/sales-home.html";

const byHost = new Map();
for (const brand of BRANDS) {
  for (const host of [brand.domain, `www.${brand.domain}`, ...(brand.previewHosts || [])]) byHost.set(host, brand);
}

// Vorschau ohne eigene Domain (workers.dev, localhost): ?marke=<id> wählt die Marke und merkt sie im Cookie.
export function brandFor(url, cookieHeader = "") {
  const exact = byHost.get(url.hostname);
  const preview = url.hostname.endsWith(".workers.dev") || url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (!preview) return exact || null;
  const wanted = url.searchParams.get("marke") || /(?:^|;\s*)marke=([a-z0-9-]+)/u.exec(cookieHeader)?.[1];
  return BRANDS.find((brand) => brand.id === wanted) || exact || BRANDS[0] || null;
}

// Gemeinsame Kern-Dateien, die Spinoffs unverändert bekommen.
// Dazu die vier Stil-Dateien der Demenz-Startseite: Spinoffs bekommen denselben Look, nur mit Marken-Farben.
const CORE_ASSET = /^\/(?:abo\/[a-z0-9-]+\.(?:js|css)|demenz-uebersetzer\/translator-ai\.js|core\/spinoff\/[a-z0-9-]+\.(?:js|css|svg)|translator\.css|einfach\.css|de\/homepage\.css|de\/verkauf\.css)$/u;
// Bilder und Logo der Marke (core/spinoff/marken/<id>/). Nur die eigene Marke; brands/ (brand.json) ist nie öffentlich.
const BRAND_IMAGE = /^\/core\/spinoff\/marken\/([a-z0-9-]+)\/[a-z0-9-]+\.(?:webp|png)$/u;
// Gemeinsame Kern-Seiten mit Marken-Umschreibung. Schlüssel = Adresse auf der Spinoff-Domain, Wert = Datei im Repo.
const CORE_PAGES = {
  "/abo/kuendigen.html": "/abo/kuendigen.html",
  "/abo/kuendigung-bestaetigen.html": "/abo/kuendigung-bestaetigen.html",
  "/abo/widerruf.html": "/abo/widerruf.html",
  "/abo/garantie.html": "/abo/garantie.html",
  "/abo/konto.html": "/abo/konto.html",
  "/abo/email-link.html": "/abo/email-link.html",
  "/datenschutz.html": "/datenschutz.html",
  "/nutzungsbedingungen.html": "/nutzungsbedingungen.html"
};

const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/gu, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const lookup = (context, key) => key.split(".").reduce((node, part) => (node == null ? undefined : node[part]), context);
// {{a.b}} = Text (escaped), {{{a.b}}} = fertiges HTML aus diesem Worker.
export function fill(template, context) {
  return template
    .replace(/\{\{\{\s*([\w.]+)\s*\}\}\}/gu, (_, key) => String(lookup(context, key) ?? ""))
    .replace(/\{\{\s*([\w.]+)\s*\}\}/gu, (_, key) => escapeHTML(lookup(context, key)));
}

// Öffentliche Marken-Werte für den Browser (window.SITE_BRAND). Nur was ohnehin öffentlich ist.
export function publicBrand(brand) {
  const { id, status, name, domain, origin, languages, defaultLanguage, contact, theme, pricing, backend, firebaseWeb, stripe, app, analytics, storagePrefix } = brand;
  // Nur die Texte, die das Skript im Browser braucht (Hilfenummern, Hinweis bei fremdem Thema).
  const texts = { safetyNote: brand.texts?.safetyNote || "", offTopic: brand.texts?.offTopic || "" };
  return { id, status, name, domain, origin, languages, defaultLanguage, contact, theme, pricing, backend, firebaseWeb, stripe, app, analytics, storagePrefix, texts };
}
const brandScript = (brand) => `<script>window.SITE_BRAND=${JSON.stringify(publicBrand(brand)).replace(/</gu, "\\u003c")};</script>`;

const themeStyle = (theme = {}) => {
  const map = { background: ["--bg", "--paper"], card: ["--card"], text: ["--ink", "--text"], muted: ["--muted", "--ink-2"], line: ["--line"],
    primary: ["--primary", "--purple"], primaryDark: ["--primary-dark", "--purple-dark"], primarySoft: ["--primary-soft", "--lav"], success: ["--success"], danger: ["--danger", "--error"] };
  // Gleiche Farben auch für den Demenz-Look (einfach.css: --e-*).
  const look = { background: ["--e-bg"], card: ["--e-card"], text: ["--e-text"], muted: ["--e-muted"], line: ["--e-line"],
    primary: ["--e-purple"], primaryDark: ["--e-purple-dark", "--e-lav-text"], primarySoft: ["--e-lav"], danger: ["--e-red"] };
  for (const [key, names] of Object.entries(look)) map[key] = [...(map[key] || []), ...names];
  const lines = Object.entries(map).flatMap(([key, names]) => (/^#[0-9a-f]{6}$/iu.test(theme[key] || "") ? names.map((name) => `${name}:${theme[key]}`) : []));
  return `<style>:root{${lines.join(";")}}</style>`;
};

// Banner nur für Entwürfe und Tests. live und rauchtest (echte Besucher, Kauf nur als Hinweis) zeigen keins.
const showsBanner = (brand) => !["live", "rauchtest"].includes(brand.status);
const draftBanner = (brand) => !showsBanner(brand) ? ""
  : `<div class="sp-draft" role="note">Testseite: keine echten Käufe. Texte und Rechtliches sind Entwurf.</div>`;

const list = (items, render) => (items || []).map(render).join("");
// KI auf der Startseite: freie Frage ohne Kacheln, oder Kacheln plus freie Frage (texts.askHeadline).
export const usesAI = (brand) => !brand.texts?.tiles?.length || Boolean(brand.texts?.askHeadline);

function context(brand, extra = {}) {
  const t = brand.texts || {};
  const year = new Date().getUTCFullYear();
  return {
    brand, t, year,
    name: brand.name?.de || brand.id,
    lang: brand.defaultLanguage || "de",
    priceYearlyFirst: brand.pricing?.yearly?.firstYear || brand.pricing?.yearly?.regular,
    // Gleicher Preis im ersten Jahr und danach: kein „im ersten Jahr … dann …“.
    yearlyIntro: (brand.pricing?.yearly?.firstYear || brand.pricing?.yearly?.regular) === brand.pricing?.yearly?.regular ? "pro Jahr" : "im ersten Jahr",
    yearlyAfter: (brand.pricing?.yearly?.firstYear || brand.pricing?.yearly?.regular) === brand.pricing?.yearly?.regular
      ? `Danach ${brand.pricing?.yearly?.regular} € pro Jahr.`
      : `Danach ${brand.pricing?.yearly?.firstYear} € im ersten Jahr, dann ${brand.pricing?.yearly?.regular} € pro Jahr.`,
    priceYearly: brand.pricing?.yearly?.regular,
    priceMonthly: brand.pricing?.monthly?.regular,
    examplesHTML: list(t.examples, (text) => `<li><button type="button" class="sp-example">${escapeHTML(text)}</button></li>`),
    benefitsHTML: list(t.benefits, (text) => `<li>${escapeHTML(text)}</li>`),
    faqHTML: list(t.faq, ([q, a]) => `<details class="sp-faq"><summary>${escapeHTML(q)}</summary><p>${escapeHTML(a)}</p></details>`),
    portalHTML: brand.stripe?.portalLoginURL ? `<a href="${escapeHTML(brand.stripe.portalLoginURL)}">Abo verwalten</a>` : "",
    comingSoon: brand.pricing?.comingSoon === true ? "true" : "false",
    // Ohne Kasse (Rauchtest): keine Abo-Links im Fuß, keine Zahlungsabwicklung im Impressum.
    legalLinksHTML: brand.pricing?.comingSoon === true
      ? `<a href="/impressum.html">Impressum</a><a href="/datenschutz.html">Datenschutz</a>`
      : `<a href="/impressum.html">Impressum</a><a href="/datenschutz.html">Datenschutz</a><a href="/nutzungsbedingungen.html">Nutzungsbedingungen</a><a href="/abo/widerruf.html">Widerruf</a><a href="/abo/kuendigen.html">Abo kündigen</a>`
        + (brand.stripe?.portalLoginURL ? `<a href="${escapeHTML(brand.stripe.portalLoginURL)}">Abo verwalten</a>` : ""),
    paymentHTML: brand.pricing?.comingSoon === true || !brand.legal?.paymentEntity ? ""
      : `<p><strong>Zahlungsabwicklung</strong><br>${escapeHTML(brand.legal.paymentEntity)}</p>`,
    privacyWhatHTML: usesAI(brand)
      ? `<p>${escapeHTML(brand.name?.de || brand.id)} zeigt fertige Beispiel-Antworten zum Antippen. Du kannst auch deine eigene Situation in ein Feld schreiben; dann erstellt eine künstliche Intelligenz (KI) Vorschläge (siehe „KI-Antworten“). Es gibt keine Anmeldung und keinen Kauf. Der Kauf-Knopf zeigt nur einen Hinweis, dass das Angebot bald startet.</p>`
      : `<p>${escapeHTML(brand.name?.de || brand.id)} zeigt fertige Beispiel-Antworten zum Antippen. Es gibt keine Eingabefelder, keine Anmeldung und keinen Kauf. Der Kauf-Knopf zeigt nur einen Hinweis, dass das Angebot bald startet. Es gibt keine künstliche Intelligenz auf dieser Seite.</p>`,
    privacyAIHTML: usesAI(brand) ? privacyAI : "",
    privacyLead: usesAI(brand)
      ? "Kurz gesagt: Die Seite setzt keine Cookies und fragt keine Daten von dir ab. Was du selbst ins Feld schreibst, geht für die Antwort an eine KI und wird von uns nicht gespeichert. Wir zählen nur anonym, welche Teile der Seite genutzt werden."
      : "Kurz gesagt: Diese Seite fragt keine Daten von dir ab. Sie setzt keine Cookies. Wir zählen nur anonym, welche Teile der Seite genutzt werden.",
    ...extra
  };
}

// Datenschutz-Abschnitt für die KI-Antworten. Gleicher Server und gleiche Regeln wie die Demenz-Website (datenschutz.html, „KI-Ziele und Antworten“).
const privacyAI = `<h2>KI-Antworten</h2>
<p>Schreibst du deine eigene Situation ins Feld und tippst auf den Knopf, senden wir deinen Text (höchstens 200 Zeichen) an unseren Server bei Google Cloud (Firebase Functions, Region europe-west1, Belgien). Von dort geht er an die Schnittstelle der Firma OpenAI (USA), die Zielvorschläge und Antwort formuliert. Wählst du ein Ziel, senden wir dieses Ziel (höchstens 160 Zeichen) zusammen mit dem Text für die Antwort. Wir senden mit „store: false“; OpenAI nutzt die Daten nicht zum Training. Getrennte Sicherheits- und Missbrauchsprotokolle kann OpenAI nach eigenen Regeln bis zu 30 Tage aufbewahren.</p>
<p>Wir speichern deinen Text und die Antwort nicht und werten sie nicht aus. Es gibt keine Antwort-Links und keine öffentliche Beispielsammlung. Zum Schutz vor Missbrauch zählen wir kurzzeitig Anfragen pro IP-Adresse (nur im Arbeitsspeicher, höchstens eine Stunde) und geben an OpenAI statt der IP-Adresse nur ein daraus gebildetes pseudonymes Kennzeichen weiter. Server-Protokolle bei Google Cloud speichern wir in der Regel höchstens 30 Tage.</p>
<p>Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Beantwortung deiner Anfrage). OpenAI ist nach dem EU-US Data Privacy Framework zertifiziert; zusätzlich gelten Standardvertragsklauseln. Bitte schreibe keine Namen, Adressen, Telefonnummern oder Angaben zur Gesundheit ins Feld; beschreibe nur die Lage. Die Antworten erstellt eine KI automatisch. Sie sind Vorschläge, keine Beratung.</p>`;

// Feste Antworten (texts.tiles): Kachel antippen, Antwort steht sofort da. Keine KI, alles schon im HTML.
function tileHTML(t) {
  const tiles = t.tiles || [];
  return {
    tileButtonsHTML: list(tiles, (tile) => `<li><button type="button" class="sp-tile" data-tile="${escapeHTML(tile.key)}" aria-controls="sp-tile-${escapeHTML(tile.key)}" aria-expanded="false">${escapeHTML(tile.label)}</button></li>`),
    tileAnswersHTML: list(tiles, (tile) => `<article class="sp-tile-answer" id="sp-tile-${escapeHTML(tile.key)}" data-tile-answer="${escapeHTML(tile.key)}" hidden>`
      + `<p class="sp-situation">${escapeHTML(tile.situation)}</p>`
      + `<p class="sp-label">${escapeHTML(t.answerSay || "Sag ruhig:")}</p>`
      + list(tile.sayNow, (sentence) => `<p class="sp-bubble">„${escapeHTML(sentence)}“</p>`)
      + `<p class="sp-label">${escapeHTML(t.answerAvoid || "Lieber nicht:")}</p><p class="sp-avoid">${escapeHTML(tile.avoid)}</p>`
      + `<p class="sp-label">${escapeHTML(t.answerWhy || "Warum das hilft:")}</p><p class="sp-next">${escapeHTML(tile.why)}</p>`
      + `</article>`)
  };
}

// „Was steht euch zu?“ (texts.claims): feste Beträge der Pflegekasse zum Aufklappen plus Knopf „prüfen lassen“.
// Nur Information, keine Beratung. Im Rauchtest zeigt der Knopf einen Startet-bald-Hinweis (Zähler claim / claimcta).
export function claimsHTML(t) {
  const c = t.claims;
  if (!c?.items?.length) return "";
  return `<section class="sp-claims" id="sp-claims" aria-labelledby="sp-claims-title"><h2 id="sp-claims-title">${escapeHTML(c.headline)}</h2>`
    + (c.intro ? `<p class="sp-claims-intro">${escapeHTML(c.intro)}</p>` : "")
    + list(c.items, (item) => `<details class="sp-claim" data-claim="${escapeHTML(item.key)}"><summary><span>${escapeHTML(item.label)}</span><strong>${escapeHTML(item.amount)}</strong></summary><p>${escapeHTML(item.note)}</p></details>`)
    + (c.button ? `<button type="button" class="sp-button sp-claim-cta" data-claim-cta>${escapeHTML(c.button)}</button><p class="sp-soon" data-claim-soon hidden>${escapeHTML(c.comingSoon || t.comingSoon || "")}</p>` : "")
    + (c.footnote ? `<p class="sp-claims-note">${escapeHTML(c.footnote)}</p>` : "")
    + `</section>`;
}

// Startseite: Kacheln mit festen Antworten (texts.tiles) oder freie Frage an die KI.
function homeBody(brand) {
  const ctx = context(brand);
  ctx.plansHTML = fill(plansTemplate, ctx);
  ctx.claimsHTML = claimsHTML(ctx.t);
  if (!ctx.t.tiles?.length) return fill(homeTemplate, { ...ctx, mainHTML: fill(askTemplate, ctx) });
  const withTiles = { ...ctx, t: { tilesQuestion: "Wähle deine Situation:", ...ctx.t }, ...tileHTML(ctx.t) };
  // texts.askHeadline: unter den Kacheln zusätzlich die eigene Situation frei an die KI (gleiches Backend wie Demenz).
  withTiles.askHTML = usesAI(brand) ? `<section class="sp-own" aria-labelledby="sp-own-title"><h2 id="sp-own-title">${escapeHTML(ctx.t.askHeadline)}</h2>${fill(askTemplate, withTiles)}</section>` : "";
  return fill(homeTemplate, { ...withTiles, mainHTML: fill(tilesTemplate, withTiles) });
}

// Verkaufsseite für ein Software-Angebot (layout "saas", z. B. Wissenszwilling, Creator-KI Phase 0, Daniel 7. Dez 2026).
// Eigene ganze Seite ohne Kasse und ohne KI-Client: Demo mit festen echten Antworten (texts.demo), Knopf zu Stripe-Link
// (pricing.foundersLink) oder, solange es keinen gibt, zu einer E-Mail.
export const isSaas = (brand) => brand.layout === "saas";
export function saasHome(brand) {
  const ctx = context(brand);
  const t = ctx.t;
  const demo = (t.demo || []).map((item) => ({ ...item, say0: item.say?.[0] || "" }));
  const mail = (subject) => `mailto:${brand.contact?.email || ""}?subject=${encodeURIComponent(subject)}`;
  const founders = /^https:\/\/(?:buy|checkout)\.stripe\.com\//u.test(brand.pricing?.foundersLink || "") ? brand.pricing.foundersLink : "";
  const html = fill(saasHomeTemplate, {
    ...ctx,
    title: `${t.headline} | ${ctx.name}`,
    description: t.subline,
    robots: brand.status === "live" ? "index,follow" : "noindex,nofollow",
    headHTML: themeStyle(brand.theme) + brandScript(brand),
    draftHTML: draftBanner(brand),
    demo0: demo[0] || {}, demo1: demo[1] || {}, demo2: demo[2] || {},
    demoQuestionsHTML: list(demo, (item, i) => `<li><button type="button" class="q" data-demo="${i}" aria-pressed="${i === 0}">${escapeHTML(item.q)}</button></li>`),
    demoAnswersHTML: list(demo, (item, i) => `<article class="answer" data-demo-answer="${i}"${i === 0 ? "" : " hidden"}>`
      + `<div class="who"><span class="avatar" style="width:32px;height:32px;font-size:14px">D</span>Deborahs KI</div>`
      + `<p class="user">${escapeHTML(item.q)}</p>`
      + `<p class="label">Sag ruhig</p>` + list(item.say, (s) => `<p class="bubble">„${escapeHTML(s)}“</p>`)
      + `<p class="label">Lieber nicht</p><p class="avoid">„${escapeHTML(item.avoid)}“</p>`
      + `<p class="label">Nächster Schritt</p><p style="margin:0">${escapeHTML(item.next)}</p></article>`),
    // Daniel 7. Dez 2026 (Karte „Beide Angebote auf der Seite“): Werkzeug (Coachvox) und Begleiter (BuddyPro) nebeneinander,
    // jede Reservierung wird getrennt gezählt (cta gruender-<key>). Ohne texts.offers: eine Karte mit 99 €.
    offersHTML: list(t.offers?.length ? t.offers : [{ key: "", name: "Gründer-Platz", price: "99 €", benefits: t.benefits || [] }], (offer) => {
      const key = offer.key ? `-${offer.key}` : "";
      const href = founders || mail(`Gründer-Platz ${ctx.name}${offer.key ? ` – ${offer.name}` : ""}`);
      return `<div class="price-card"><p style="margin:0 0 6px;font-weight:700">${escapeHTML(offer.name)}</p>`
        + `<p class="price">${escapeHTML(offer.price)} <small>pro Monat</small></p>`
        + `<p style="color:var(--muted);margin:10px 0 0">Die ersten 14 Tage sind kostenlos.</p>`
        + (offer.pitch ? `<p class="pitch">${escapeHTML(offer.pitch)}</p>` : "")
        + `<ul class="checks">${list(offer.benefits, (b) => `<li>${escapeHTML(b)}</li>`)}</ul>`
        + `<a class="btn" href="${escapeHTML(href)}" data-cta="gruender${escapeHTML(key)}">${escapeHTML(offer.key ? `${offer.name} reservieren` : "Gründer-Platz sichern")}</a></div>`;
    }),
    ctaHref: escapeHTML(founders || mail(`Gründer-Platz ${ctx.name}`)),
    talkHref: escapeHTML(mail(`Demo ${ctx.name}`)),
    // Ohne Stripe-Link: ehrlich sagen, dass der Knopf nur reserviert.
    reserveNoteHTML: founders ? "" : `<p class="wait" style="margin-top:10px">Die Knöpfe öffnen eine E-Mail. Du reservierst nur, es wird noch nichts bezahlt. Wir melden uns persönlich bei dir.</p>`
  });
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60", "X-Robots-Tag": brand.status === "live" ? "all" : "noindex" } });
}

// Startseite im Demenz-Look: Kopf, Eingabe und Kacheln wie /de/, die Verkaufs-Abschnitte baut core/spinoff/verkauf.js
// aus texts.sales (eingebettet als JSON). Die Kacheln fragen die KI (core/spinoff/sales.js), wie bei Demenz.
export const usesSalesHome = (brand) => Boolean(brand.texts?.sales?.tiles?.length);
function salesHomeBody(brand) {
  const s = brand.texts.sales;
  const dims = s.dims || {};
  const tilesHTML = list(s.tiles, (tile) => {
    const [width, height] = dims[tile.img] || [480, 480];
    return `<li><a class="e-tile" href="#top" data-sp-tile="${escapeHTML(tile.key)}" data-situation="${escapeHTML(tile.situation)}">`
      + `<img src="/core/spinoff/marken/${escapeHTML(brand.id)}/${escapeHTML(tile.img)}.webp" width="${Number(width)}" height="${Number(height)}" alt="" decoding="async">`
      + `<span>${escapeHTML(tile.label)}</span></a></li>`;
  });
  const salesJSON = JSON.stringify({ ...s, comingSoon: brand.pricing?.comingSoon === true ? brand.texts.comingSoon || "" : "" }).replace(/</gu, "\\u003c");
  return fill(salesHomeTemplate, { ...context(brand), s, tilesHTML, salesJSON, claimsHTML: claimsHTML(brand.texts || {}) });
}

// Anonyme Zähler je Marke (Rauchtest): POST /c/<event>. Kein Cookie, keine IP, keine Kennung.
// Ziel: Cloudflare Workers Analytics Engine, Datensatz spinoff_events (Bindung EVENTS in wrangler.jsonc).
export const COUNTER_EVENTS = new Set(["view", "tile", "cta", "ask", "answer", "claim", "claimcta"]);
const clean = (value, pattern, max) => (typeof value === "string" && pattern.test(value) ? value.slice(0, max) : "");
export async function countEvent(request, env, brand, event) {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!COUNTER_EVENTS.has(event)) return new Response(null, { status: 400 });
  let body = {};
  try { const text = await request.text(); if (text.length <= 1000) body = JSON.parse(text || "{}") || {}; } catch { body = {}; }
  const key = clean(body.key, /^[a-z0-9_-]{1,40}$/u, 40);
  const utmContent = clean(body.utm_content, /^[\w .:-]{1,100}$/u, 100);
  const path = clean(body.path, /^\/[\w/.-]{0,80}$/u, 80);
  try { env.EVENTS?.writeDataPoint({ blobs: [brand.id, event, key, utmContent, path], doubles: [1], indexes: [brand.id] }); } catch { /* Zählen stört nie */ }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

function page(brand, { title, description, body, status = 200, extraHead = "", extra = {}, layout = layoutTemplate }) {
  const ctx = context(brand, { title, description, ...extra });
  const html = fill(layout, {
    ...ctx,
    robots: brand.status === "live" ? "index,follow" : "noindex,nofollow",
    headHTML: themeStyle(brand.theme) + brandScript(brand) + extraHead,
    draftHTML: draftBanner(brand),
    bodyHTML: fill(body, ctx)
  });
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60", "X-Robots-Tag": brand.status === "live" ? "all" : "noindex" } });
}

// Kern-Seite aus dem Repo holen und auf die Marke umschreiben.
export function rewriteCorePage(html, brand) {
  const name = brand.name?.de || brand.id;
  const replacements = [
    [/https:\/\/billing\.stripe\.com\/p\/login\/[A-Za-z0-9]+/gu, brand.stripe?.portalLoginURL || "/abo/kuendigen.html"],
    [/demenzcoachapp@gmail\.com|debby@dementiacoachapp\.com/gu, brand.contact?.email || ""],
    [/https:\/\/(?:www\.)?dementiacoachapp\.com/gu, brand.origin],
    [/dementiacoachapp\.com/gu, brand.domain],
    [/Demenz Coach|Dementia Coach/gu, name],
    [/DEMENZ COACH/gu, name.toUpperCase()],
    [/href="\/de\/"/gu, 'href="/"'],
    [/\/assets\/lovable-logo\.jpg/gu, "/core/spinoff/logo.svg"]
  ];
  let out = html;
  for (const [pattern, value] of replacements) out = out.replace(pattern, value);
  // SITE_BRAND vor allen Skripten, Farben am Ende des Kopfs (gewinnen gegen abo.css).
  const head = brandScript(brand) + (brand.status === "live" ? "" : '<meta name="robots" content="noindex,nofollow">');
  out = out.replace(/<head([^>]*)>/iu, `<head$1>${head}`);
  out = out.replace(/<\/head>/iu, `${themeStyle(brand.theme)}</head>`);
  if (showsBanner(brand)) out = out.replace(/<body([^>]*)>/iu, `<body$1><div class="sp-draft" role="note" style="background:#fff4d6;color:#6b4a00;padding:8px 16px;text-align:center;font:600 15px/1.4 system-ui">Testseite: keine echten Käufe. Texte und Rechtliches sind Entwurf.</div>`);
  return out;
}

async function corePage(request, env, brand, file) {
  const assetURL = new URL(file, request.url);
  const response = await env.ASSETS.fetch(new Request(assetURL, { headers: request.headers }));
  if (!response.ok) return response;
  return new Response(rewriteCorePage(await response.text(), brand), {
    status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" }
  });
}

export async function handle(request, env) {
  const url = new URL(request.url);
  const brand = brandFor(url, request.headers.get("Cookie") || "");
  if (!brand) return new Response("Unbekannte Domain", { status: 404 });
  if (url.hostname === `www.${brand.domain}`) return Response.redirect(`${brand.origin}${url.pathname}${url.search}`, 301);
  const counter = /^\/c\/([a-z]+)$/u.exec(url.pathname);
  if (counter) return countEvent(request, env, brand, counter[1]);
  if (!["GET", "HEAD"].includes(request.method)) return new Response("Methode nicht erlaubt", { status: 405 });

  let response;
  const path = url.pathname;
  if (CORE_ASSET.test(path)) return env.ASSETS.fetch(request);
  const image = BRAND_IMAGE.exec(path);
  if (image) return image[1] === brand.id ? env.ASSETS.fetch(request) : new Response("Nicht gefunden", { status: 404 });
  // Rauchtest ohne Kasse: eigene kurze Datenschutz-Seite (keine KI, kein Konto, kein Kauf, anonyme Zähler).
  if (isSaas(brand)) {
    // Software-Verkaufsseite: nur Startseite, Impressum, Datenschutz, robots.txt. Keine Abo-Kern-Seiten.
    if (path === "/" || path === "/index.html") response = saasHome(brand);
    else if (path === "/datenschutz.html") response = page(brand, { title: `Datenschutz | ${brand.name.de}`, description: `Datenschutz von ${brand.name.de}`, body: privacySaasTemplate });
    else if (path === "/impressum.html") response = page(brand, { title: `Impressum | ${brand.name.de}`, description: `Impressum von ${brand.name.de}`, body: imprintTemplate });
    else if (path === "/robots.txt") response = new Response(brand.status === "live" ? `User-agent: *\nAllow: /\n` : `User-agent: *\nDisallow: /\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    else response = page(brand, { title: `Seite nicht gefunden | ${brand.name.de}`, description: "", body: notFoundTemplate, status: 404 });
  } else if (path === "/datenschutz.html" && brand.pricing?.comingSoon === true) response = page(brand, { title: `Datenschutz | ${brand.name.de}`, description: `Datenschutz von ${brand.name.de}`, body: privacySmokeTemplate });
  else if (CORE_PAGES[path]) response = await corePage(request, env, brand, CORE_PAGES[path]);
  else if ((path === "/" || path === "/index.html") && usesSalesHome(brand)) {
    const s = brand.texts.sales;
    // Vorschaubild beim Teilen (core/spinoff/marken/<id>/og.png, 1200×630) und Fragen als FAQPage-Daten für Google.
    const faqJSONLD = s.faq?.length ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage",
      mainEntity: s.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }).replace(/</gu, "\\u003c")}</script>` : "";
    // Vorschau ohne eigene Domain: Links und Bild zeigen auf die Adresse, unter der die Seite gerade läuft.
    // Auf workers.dev braucht der geteilte Link ?marke=<id>, sonst landet er bei der ersten Marke.
    const pageOrigin = url.origin;
    const pageURL = byHost.get(url.hostname) === brand ? `${pageOrigin}/` : `${pageOrigin}/?marke=${brand.id}`;
    const ogImage = `${pageOrigin}/core/spinoff/marken/${brand.id}/og.png`;
    response = page(brand, { title: `${s.h1.join(" ")} | ${brand.name.de}`, description: brand.texts?.subline || brand.topic?.de, body: salesHomeBody(brand), layout: salesLayoutTemplate, extra: { faqJSONLD, ogImage, pageURL } });
  }
  else if (path === "/" || path === "/index.html") response = page(brand, { title: `${brand.texts?.headline || brand.name.de} | ${brand.name.de}`, description: brand.texts?.subline || brand.topic?.de, body: homeBody(brand) });
  else if (path === "/angebot/" || path === "/angebot") response = page(brand, { title: `Angebot | ${brand.name.de}`, description: brand.texts?.offerHeadline, body: offerTemplate, extra: { plansHTML: fill(plansTemplate, context(brand)) } });
  else if (path === "/impressum.html") response = page(brand, { title: `Impressum | ${brand.name.de}`, description: `Impressum von ${brand.name.de}`, body: imprintTemplate });
  else if (path === "/robots.txt") response = new Response(brand.status === "live" ? `User-agent: *\nAllow: /\n` : `User-agent: *\nDisallow: /\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  else response = page(brand, { title: `Seite nicht gefunden | ${brand.name.de}`, description: "", body: notFoundTemplate, status: 404 });

  const wanted = url.searchParams.get("marke");
  if (wanted && wanted === brand.id) {
    response = new Response(response.body, response);
    response.headers.append("Set-Cookie", `marke=${brand.id}; Path=/; Max-Age=86400; SameSite=Lax; Secure`);
  }
  return response;
}

export default { fetch: handle };
