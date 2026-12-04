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
  return { id, status, name, domain, origin, languages, defaultLanguage, contact, theme, pricing, backend, firebaseWeb, stripe, app, analytics, storagePrefix };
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

// Rauchtest mit Stripe-Vormerkung (Daniel 4. Dez 2026: „Stripe bei den Rauchtests verbinden“): comingSoon-Marke mit
// Zahlungslinks für beide Pläne. Kauf-Knopf führt zum Stripe-Zahlungslink: Karte hinterlegen, heute 0 €,
// erste Abbuchung nach pricing.trialDays. Ohne beide Links bleibt es beim Startet-bald-Hinweis.
const STRIPE_LINK = /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_-]+$/u;
export const isPresale = (brand) => brand.pricing?.comingSoon === true
  && STRIPE_LINK.test(brand.stripe?.paymentLinks?.yearly || "") && STRIPE_LINK.test(brand.stripe?.paymentLinks?.monthly || "");
const noCheckout = (brand) => brand.pricing?.comingSoon === true && !isPresale(brand);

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
    comingSoon: noCheckout(brand) ? "true" : "false",
    presale: isPresale(brand) ? "true" : "false",
    presaleHTML: isPresale(brand)
      ? `<p class="sp-presale"><strong>Heute 0 €.</strong> ${escapeHTML(brand.name?.de || brand.id)} startet in den nächsten Wochen. Du hinterlegst nur deine Zahlungsart. Die erste Zahlung kommt frühestens nach ${escapeHTML(brand.pricing?.trialDays)} Tagen. Vorher jederzeit online kündbar.</p>`
      : "",
    // Ohne Kasse (Rauchtest): keine Abo-Links im Fuß, keine Zahlungsabwicklung im Impressum.
    // Vormerkung über Stripe: Widerruf und Kündigen (§ 312k BGB) gehören dazu, Nutzungsbedingungen der App nicht.
    legalLinksHTML: noCheckout(brand)
      ? `<a href="/impressum.html">Impressum</a><a href="/datenschutz.html">Datenschutz</a>`
      : isPresale(brand)
      ? `<a href="/impressum.html">Impressum</a><a href="/datenschutz.html">Datenschutz</a><a href="/abo/widerruf.html">Widerruf</a><a href="/abo/kuendigen.html">Abo kündigen</a>`
      : `<a href="/impressum.html">Impressum</a><a href="/datenschutz.html">Datenschutz</a><a href="/nutzungsbedingungen.html">Nutzungsbedingungen</a><a href="/abo/widerruf.html">Widerruf</a><a href="/abo/kuendigen.html">Abo kündigen</a>`
        + (brand.stripe?.portalLoginURL ? `<a href="${escapeHTML(brand.stripe.portalLoginURL)}">Abo verwalten</a>` : ""),
    paymentHTML: noCheckout(brand) || !brand.legal?.paymentEntity ? ""
      : `<p><strong>Zahlungsabwicklung</strong><br>${escapeHTML(brand.legal.paymentEntity)}</p>`,
    // Datenschutz im Rauchtest: mit Vormerkung zusätzlich Stripe.
    privacyWhatHTML: isPresale(brand)
      ? `<p>${escapeHTML(brand.name?.de || brand.id)} zeigt fertige Beispiel-Antworten zum Antippen. Es gibt keine Eingabefelder, keine Anmeldung und keine künstliche Intelligenz auf dieser Seite. Über die Kauf-Knöpfe kannst du dir das Angebot vormerken: Du hinterlegst bei unserem Zahlungsdienst Stripe deine Zahlungsart, heute wird nichts abgebucht.</p>`
      : `<p>${escapeHTML(brand.name?.de || brand.id)} zeigt fertige Beispiel-Antworten zum Antippen. Es gibt keine Eingabefelder, keine Anmeldung und keinen Kauf. Der Kauf-Knopf zeigt nur einen Hinweis, dass das Angebot bald startet. Es gibt keine künstliche Intelligenz auf dieser Seite.</p>`,
    privacyStripeHTML: isPresale(brand)
      ? `<h2>Zahlung über Stripe</h2><p>Tippst du auf einen Kauf-Knopf, wechselst du auf eine Seite von Stripe Payments Europe, Ltd. (1 Grand Canal Street Lower, Dublin 2, Irland). Dort gibst du deine E-Mail-Adresse, deine Zahlungsart und gegebenenfalls deine Rechnungsadresse ein. Stripe und wir verarbeiten diese Daten, um das Abo anzulegen, die Zahlung nach der kostenlosen Zeit abzuwickeln, dich über den Start zu informieren und Kündigungen zu bearbeiten. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO (Vertrag). Stripe kann Daten auch in den USA verarbeiten und ist nach dem EU-US Data Privacy Framework zertifiziert. Belege und Vertragsdaten bewahren wir so lange auf, wie Steuer- und Handelsrecht es verlangen (bis zu 10 Jahre). Mehr dazu: <a href="https://stripe.com/de/privacy">stripe.com/de/privacy</a>.</p>`
      : "",
    ...extra
  };
}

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

// Startseite: Kacheln mit festen Antworten (texts.tiles) oder freie Frage an die KI.
function homeBody(brand) {
  const ctx = context(brand);
  ctx.plansHTML = fill(plansTemplate, ctx);
  if (!ctx.t.tiles?.length) return fill(homeTemplate, { ...ctx, mainHTML: fill(askTemplate, ctx) });
  const withTiles = { ...ctx, t: { tilesQuestion: "Wähle deine Situation:", ...ctx.t }, ...tileHTML(ctx.t) };
  return fill(homeTemplate, { ...withTiles, mainHTML: fill(tilesTemplate, withTiles) });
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

function page(brand, { title, description, body, status = 200, extraHead = "", extra = {} }) {
  const ctx = context(brand, { title, description, ...extra });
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
  // Rauchtest ohne Kasse: eigene kurze Datenschutz-Seite (keine KI, kein Konto, kein Kauf, anonyme Zähler).
  if (path === "/datenschutz.html" && brand.pricing?.comingSoon === true) response = page(brand, { title: `Datenschutz | ${brand.name.de}`, description: `Datenschutz von ${brand.name.de}`, body: privacySmokeTemplate });
  else if (CORE_PAGES[path]) response = await corePage(request, env, brand, CORE_PAGES[path]);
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
