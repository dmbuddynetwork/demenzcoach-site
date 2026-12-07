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
import resultsTemplate from "./templates/results.html";
import salesTemplate from "./templates/sales.html";
import plansTemplate from "./templates/plans.html";
import offerTemplate from "./templates/angebot.html";
import imprintTemplate from "./templates/impressum.html";
import notFoundTemplate from "./templates/404.html";
import privacySmokeTemplate from "./templates/datenschutz-rauchtest.html";

// Neue Version bei Änderungen an site.css/site.js, damit Browser nicht die alte Datei aus dem Cache nehmen.
const ASSET_VERSION = "20261207a";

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
const CORE_ASSET = /^\/(?:abo\/[a-z0-9-]+\.(?:js|css)|demenz-uebersetzer\/translator-ai\.js|core\/spinoff\/[a-z0-9-]+\.(?:js|css|svg))$/u;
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
  const lines = Object.entries(map).flatMap(([key, names]) => (/^#[0-9a-f]{6}$/iu.test(theme[key] || "") ? names.map((name) => `${name}:${theme[key]}`) : []));
  return `<style>:root{${lines.join(";")}}</style>`;
};

// Banner nur für Entwürfe und Tests. live und rauchtest (echte Besucher, Kauf nur als Hinweis) zeigen keins.
const showsBanner = (brand) => !["live", "rauchtest"].includes(brand.status);
const draftBanner = (brand) => !showsBanner(brand) ? ""
  : `<div class="sp-draft" role="note">Testseite: keine echten Käufe. Texte und Rechtliches sind Entwurf.</div>`;

const list = (items, render) => (items || []).map(render).join("");
// Preise kommen als Text mit Komma ("99,00"). Für Monats-, Tages- und Sparpreis als Zahl.
const euro = (text) => Number(String(text || "").replace(/\./gu, "").replace(",", ".")) || 0;
const euroText = (value) => value.toFixed(2).replace(".", ",");
// Standard-Texte der Verkaufsseite. Jede Marke kann jeden Wert in texts überschreiben.
const TEXT_DEFAULTS = {
  tilesQuestion: "Wähle deine Situation",
  stepsHeadline: "So einfach geht es",
  stepsLead: "Drei Schritte. Ohne Vorwissen.",
  showcaseHeadline: "So sieht eine Antwort aus",
  showcaseLead: "Echte Beispiele. Tippe auf eine Situation.",
  tryOwnButton: "Mit deiner Situation ausprobieren",
  contrastHeadline: "Ein Satz macht den Unterschied",
  waysHeadline: "Drei Wege durch einen schweren Moment",
  plansHeadline: "Wähle deinen Plan",
  finalHeadline: "Fang heute an. In Ruhe.",
  answerAvoid: "Lieber nicht:",
  answerWhy: "Warum das hilft:"
};
// KI auf der Startseite: freie Frage ohne Kacheln, oder Kacheln plus freie Frage (texts.askHeadline).
export const usesAI = (brand) => !brand.texts?.tiles?.length || Boolean(brand.texts?.askHeadline);

function context(brand, extra = {}) {
  const t = { ...TEXT_DEFAULTS, stickyButton: brand.texts?.askButton || "Antwort finden", ...(brand.texts || {}) };
  const year = new Date().getUTCFullYear();
  const pricing = brand.pricing || {};
  const yearlyFirst = euro(pricing.yearly?.firstYear || pricing.yearly?.regular);
  const monthly = euro(pricing.monthly?.regular);
  const savings = monthly > 0 && yearlyFirst > 0 ? Math.round((1 - yearlyFirst / (monthly * 12)) * 100) : 0;
  const samePrice = (pricing.yearly?.firstYear || pricing.yearly?.regular) === pricing.yearly?.regular;
  const ctaButton = t.ctaButton || `${pricing.trialDays || 7} Tage kostenlos testen`;
  const ctaMicro = `${pricing.trialDays || 7} Tage kostenlos, dann ${pricing.yearly?.firstYear || pricing.yearly?.regular} € ${samePrice ? "pro Jahr" : "im ersten Jahr"}. Online kündbar.`;
  return {
    brand, t, year, ctaButton, ctaMicro,
    assetVersion: ASSET_VERSION,
    yearlyPerMonth: euroText(yearlyFirst / 12),
    yearlyPerDay: euroText(yearlyFirst / 365),
    savingsBadgeHTML: savings >= 10 ? `<p class="sp-badge">Bester Preis · Spare ${savings} %</p>` : "",
    benefitsChecksHTML: list(t.benefits, (text) => `<li>${escapeHTML(text)}</li>`),
    guaranteeLinkHTML: `<a href="/abo/garantie.html">Bedingungen</a>`,
    ctaHTML: `<a class="sp-button sp-button-big" href="#preise">${escapeHTML(ctaButton)}</a><p class="sp-small sp-center">${escapeHTML(ctaMicro)}</p>`,
    consentHTML: pricing.comingSoon === true
      ? `Dein Text geht für die Antwort an eine KI und wird nicht gespeichert. Mehr unter <a href="/datenschutz.html">Datenschutz und KI</a>.`
      : `Mit „${escapeHTML(t.askButton || "Antwort zeigen")}“ akzeptierst du die <a href="/nutzungsbedingungen.html">Nutzungsbedingungen</a>. Infos zu <a href="/datenschutz.html">Datenschutz und KI</a>.`,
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
    // Beispiele unter dem Feld nur ohne Bild-Kacheln für eigene Fragen (texts.askTiles).
    examplesListHTML: t.askTiles?.length || !t.examples?.length ? "" : `<ul class="sp-examples" aria-label="Beispiele">${list(t.examples, (text) => `<li><button type="button" class="sp-example">${escapeHTML(text)}</button></li>`)}</ul>`,
    benefitsHTML: list(t.benefits, (text) => `<li>${escapeHTML(text)}</li>`),
    faqHTML: list(t.faq, ([q, a]) => `<details class="sp-faq"><summary>${escapeHTML(q)}</summary><p>${escapeHTML(a)}</p></details>`),
    stepsHTML: list(t.steps, ([title, text], index) => `<li><span class="sp-step-num" aria-hidden="true">${index + 1}</span><div><h3>${escapeHTML(title)}</h3><p>${escapeHTML(text)}</p></div></li>`),
    contrastHTML: list(t.contrasts, ([instead, better]) => `<li><p class="sp-instead"><span>Statt</span>„${escapeHTML(instead)}“</p><p class="sp-better"><span>Lieber</span>„${escapeHTML(better)}“</p></li>`),
    // Drei Wege: der letzte ist dieses Angebot und wird hervorgehoben.
    waysHTML: list(t.ways, ([label, time, text], index) => `<li class="sp-way${index === (t.ways.length - 1) ? " sp-way-best" : ""}"><p class="sp-way-label">${escapeHTML(label)}</p><p class="sp-way-time">${escapeHTML(time)}</p><p>${escapeHTML(text)}</p></li>`),
    trustHTML: [
      ["Online kündbar", "Jederzeit, ohne Anruf"],
      ["Geld-zurück-Garantie", `${pricing.moneyBackDays || 30} Tage`],
      ["Ohne Konto testen", "Keine Anmeldung nötig"],
      ["Überall dabei", "Im Browser, auf jedem Handy"]
    ].map(([title, text]) => `<li><strong>${escapeHTML(title)}</strong><span>${escapeHTML(text)}</span></li>`).join(""),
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
// Kacheln für eigene Fragen (texts.askTiles): Kachel antippen schickt den Beispieltext an die KI.
const tileImage = (image, index) => image
  ? `<img src="/bilder/${escapeHTML(image)}" width="480" height="480" alt="" decoding="async"${index > 1 ? ' loading="lazy"' : ""}>` : "";
function answerBody(t, tile) {
  return `<p class="sp-situation">${escapeHTML(tile.situation)}</p>`
    + `<p class="sp-label">${escapeHTML(t.answerSay || "Sag ruhig:")}</p>`
    + list(tile.sayNow, (sentence) => `<p class="sp-bubble">„${escapeHTML(sentence)}“</p>`)
    + `<div class="sp-answer-notes"><div class="sp-note sp-note-avoid"><p class="sp-label">${escapeHTML(t.answerAvoid)}</p><p>${escapeHTML(tile.avoid)}</p></div>`
    + `<div class="sp-note sp-note-why"><p class="sp-label">${escapeHTML(t.answerWhy)}</p><p>${escapeHTML(tile.why)}</p></div></div>`;
}
function tileHTML(t) {
  const tiles = t.tiles || [];
  const askTiles = usesAskTiles(t) ? t.askTiles : [];
  return {
    tileButtonsHTML: list(tiles, (tile, index) => `<li><button type="button" class="sp-tile" data-tile="${escapeHTML(tile.key)}" aria-controls="sp-tile-${escapeHTML(tile.key)}" aria-expanded="false">${tileImage(tile.image, index)}<span>${escapeHTML(tile.label)}</span></button></li>`)
      + list(askTiles, (tile, index) => `<li><button type="button" class="sp-tile sp-tile-ask" data-ask-key="${escapeHTML(tile.key)}" data-ask="${escapeHTML(tile.text)}">${tileImage(tile.image, tiles.length + index)}<span>${escapeHTML(tile.label)}</span></button></li>`),
    tileResultHTML: tiles.length ? `<section class="sp-result sp-tile-result" id="sp-tile-result" aria-live="polite">${list(tiles, (tile) => `<article class="sp-answer" id="sp-tile-${escapeHTML(tile.key)}" data-tile-answer="${escapeHTML(tile.key)}" hidden>${answerBody(t, tile)}</article>`)}</section>` : "",
    showcaseTabsHTML: list(tiles, (tile, index) => `<button type="button" class="sp-tab" role="tab" id="sp-tab-${escapeHTML(tile.key)}" aria-controls="sp-panel-${escapeHTML(tile.key)}" aria-selected="${index === 0}"${index === 0 ? "" : ' tabindex="-1"'}>${escapeHTML(tile.label)}</button>`),
    showcasePanelsHTML: list(tiles, (tile, index) => `<div class="sp-panel sp-answer" role="tabpanel" id="sp-panel-${escapeHTML(tile.key)}" aria-labelledby="sp-tab-${escapeHTML(tile.key)}"${index === 0 ? "" : " hidden"}>${answerBody(t, tile)}</div>`)
  };
}
// Bild-Kacheln für eigene Fragen nur, wenn die Seite die KI nutzt.
const usesAskTiles = (t) => Boolean(t.askTiles?.length && t.askHeadline);

// Optionale Abschnitte der Verkaufsseite (<!--if:name--> … <!--/if:name-->) fallen weg, wenn die Marke keine Daten dafür hat.
function salesBody(ctx) {
  const present = { steps: ctx.t.steps?.length, showcase: ctx.t.tiles?.length, contrast: ctx.t.contrasts?.length, ways: ctx.t.ways?.length };
  const kept = salesTemplate.replace(/<!--if:(\w+)-->([\s\S]*?)<!--\/if:\1-->/gu, (_, key, html) => (present[key] ? html : ""));
  return fill(kept, ctx);
}

// Startseite: Eingabe oben (KI), darunter Antworten, Bild-Kacheln und die Verkaufsseite (Schritte, Beispiele, Preise, FAQ).
// Ohne Kacheln (texts.tiles leer): nur die freie Frage an die KI, Angebot auf /angebot/.
function homeBody(brand) {
  const ctx = context(brand);
  const hasTiles = Boolean(ctx.t.tiles?.length);
  const withTiles = { ...ctx, ...tileHTML(ctx.t), offerHref: hasTiles ? "#preise" : "/angebot/" };
  withTiles.plansHTML = fill(plansTemplate, withTiles);
  withTiles.askHTML = usesAI(brand) ? fill(askTemplate, withTiles) : "";
  withTiles.resultsHTML = fill(resultsTemplate, withTiles);
  if (!hasTiles) return fill(homeTemplate, { ...withTiles, mainHTML: "" });
  withTiles.salesHTML = salesBody(withTiles);
  return fill(homeTemplate, { ...withTiles, mainHTML: fill(tilesTemplate, withTiles) });
}

// Strukturierte Daten für Suchmaschinen: Website und häufige Fragen.
function homeSchema(brand) {
  const faq = brand.texts?.faq || [];
  const data = [
    { "@context": "https://schema.org", "@type": "WebSite", name: brand.name?.de || brand.id, url: `${brand.origin}/`, inLanguage: brand.defaultLanguage || "de" },
    ...(faq.length ? [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }] : [])
  ];
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</gu, "\\u003c")}</script>`;
}

// Anonyme Zähler je Marke (Rauchtest): POST /c/<event>. Kein Cookie, keine IP, keine Kennung.
// Ziel: Cloudflare Workers Analytics Engine, Datensatz spinoff_events (Bindung EVENTS in wrangler.jsonc).
export const COUNTER_EVENTS = new Set(["view", "tile", "cta", "ask", "answer"]);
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

function page(brand, { title, description, body, status = 200, extraHead = "", extra = {}, path = "/" }) {
  const ctx = context(brand, { title, description, ...extra });
  ctx.canonical = `${brand.origin}${path}`;
  ctx.ogImageHTML = brand.texts?.ogImage ? `<meta property="og:image" content="${escapeHTML(`${brand.origin}/bilder/${brand.texts.ogImage}`)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">` : "";
  const html = fill(layoutTemplate, {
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
  // Bilder der Marke: /bilder/<datei> kommt aus core/spinoff/marken/<id>/ (brands/ wird nicht ausgeliefert).
  const image = /^\/bilder\/([a-z0-9-]+\.(?:webp|png))$/u.exec(path);
  if (image) {
    const file = await env.ASSETS.fetch(new Request(new URL(`/core/spinoff/marken/${brand.id}/${image[1]}`, request.url)));
    if (!file.ok) return new Response("Nicht gefunden", { status: 404 });
    const out = new Response(file.body, file);
    out.headers.set("Cache-Control", "public, max-age=604800");
    return out;
  }
  // Rauchtest ohne Kasse: eigene kurze Datenschutz-Seite (keine KI, kein Konto, kein Kauf, anonyme Zähler).
  if (path === "/datenschutz.html" && brand.pricing?.comingSoon === true) response = page(brand, { title: `Datenschutz | ${brand.name.de}`, description: `Datenschutz von ${brand.name.de}`, body: privacySmokeTemplate, path: "/datenschutz.html" });
  else if (CORE_PAGES[path]) response = await corePage(request, env, brand, CORE_PAGES[path]);
  else if (path === "/" || path === "/index.html") response = page(brand, { title: `${brand.texts?.headline || brand.name.de} | ${brand.name.de}`, description: brand.texts?.subline || brand.topic?.de, body: homeBody(brand), extraHead: homeSchema(brand) });
  else if (path === "/angebot/" || path === "/angebot") response = page(brand, { title: `Angebot | ${brand.name.de}`, description: brand.texts?.offerHeadline, body: offerTemplate, path: "/angebot/", extra: { plansHTML: fill(plansTemplate, context(brand)) } });
  else if (path === "/impressum.html") response = page(brand, { title: `Impressum | ${brand.name.de}`, description: `Impressum von ${brand.name.de}`, body: imprintTemplate, path: "/impressum.html" });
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
