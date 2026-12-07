#!/usr/bin/env node
// Baut /chat/index.html aus /de/index.html (Daniel, 7. Dez 2026: eigener Landingpage-Link, „in unsere Webseite eingebunden“,
// „alle Website-Elemente behalten“). Alles von /de/ bleibt (Kopf, Kacheln, Verkaufsseite, Tipps, Fußzeile). Nur die
// Übersetzer-Eingabe oben wird zum Chat mit Debby (chat/chat.js, Server /v1/translator-web/chat). Kacheln schicken ihren Satz in den Chat.
// Nach jeder Änderung an /de/index.html neu bauen:  node scripts/build-chat-page.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = fs.readFileSync(path.join(root, "de/index.html"), "utf8");
let html = source;
const fail = (message) => { console.error(`build-chat-page: ${message}`); process.exit(1); };
const replaceOnce = (pattern, value, label) => {
  const before = html;
  html = html.replace(pattern, value);
  if (html === before) fail(`Stelle nicht gefunden: ${label}`);
};
const between = (start, end, value, label) => {
  const from = html.indexOf(start);
  const to = html.indexOf(end, from);
  if (from < 0 || to < 0) fail(`Block nicht gefunden: ${label}`);
  html = html.slice(0, from) + value + html.slice(to + end.length);
};

// Kachel-Sätze (key -> says) aus den Übersetzer-Daten, bevor diese entfernt werden.
const data = JSON.parse(source.match(/<script type="application\/json" id="translator-data">([\s\S]*?)<\/script>/)?.[1] || "null");
if (!data?.entries) fail("translator-data fehlt");
const tiles = Object.fromEntries(data.entries.filter((entry) => entry.key && entry.says).map((entry) => [entry.key, entry.says]));

// ---------- Kopf ----------
const title = "Frag Debby: Chat für Angehörige bei Demenz | Demenz Coach";
const description = "Schreib Debby, was gerade mit deinem Angehörigen mit Demenz los ist. Du bekommst sofort passende Worte, wie im Chat. Tag und Nacht.";
replaceOnce(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${description}">`, "description");
replaceOnce(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex,follow">', "robots");
html = html.replace(/(<meta (?:property|name)="(?:og|twitter):title" content=")[^"]*"/g, `$1${title}"`);
html = html.replace(/(<meta (?:property|name)="(?:og|twitter):description" content=")[^"]*"/g, `$1${description}"`);
replaceOnce('<meta property="og:url" content="https://dementiacoachapp.com/de/">', '<meta property="og:url" content="https://dementiacoachapp.com/chat/">', "og:url");
replaceOnce(/<title>[^<]*<\/title>/, `<title>${title}</title>`, "title");
replaceOnce('<link rel="canonical" href="https://dementiacoachapp.com/de/">', '<link rel="canonical" href="https://dementiacoachapp.com/chat/">', "canonical");
between("  <!-- localized-alternates:start -->", "<!-- localized-alternates:end -->\n", "", "alternates");
between('  <script type="application/ld+json">', "</script>\n", "", "ld+json");
// Startseiten-Weiche: hier immer die Verkaufsseite (Arm b) und Seite „chat“ (Zähler chat_*, Kasse-Quelle chat_<src>).
replaceOnce(/  <!-- A\/B-Test Startseite[\s\S]*?<\/script>\n/, `  <script>(function(){/* /chat/: immer die Verkaufsseite (de/verkauf.js) unter dem Chat. Quelle und Kampagne merken, wie auf /de/. */var d=document.documentElement,u=new URLSearchParams(location.search);d.dataset.homeArm="b";d.dataset.homePage="chat";d.dataset.homeSrc=(u.get("src")||u.get("utm_source")||"").slice(0,40);d.dataset.homeCampaign=(u.get("utm_campaign")||u.get("k")||"").slice(0,80);d.dataset.homeAd=(u.get("utm_content")||u.get("a")||"").toLowerCase().replace(/[^a-z0-9_-]/g,"").slice(0,60);d.classList.add("home-b");})();</script>\n`, "Startseiten-Weiche");
replaceOnce(/  <script>\/\* Schloss-Test[^\n]*\n/, "", "Schloss-Test");
replaceOnce("</head>", '  <link rel="preconnect" href="https://europe-west1-dementica-df17b.cloudfunctions.net" crossorigin>\n  <link rel="stylesheet" href="/chat/chat.css?v=20261207j">\n</head>', "head end");
replaceOnce('data-page-slug="home-de"', 'data-page-slug="chat-de" data-chat-page data-return-path="/chat/"', "body");

// ---------- Oben: Chat statt Übersetzer-Eingabe ----------
const sendIcon = html.match(/<svg class="e-icon"[\s\S]*?<\/svg>/)?.[0] || "";
const chatBox = `<div class="home-intro">
          <h1 id="home-title">Demenz: <span class="home-line">Was sage ich jetzt?</span></h1>
          <p class="translator-form-intro"><span class="home-line">Schreib Debby, was passiert.</span> <span class="home-line">Sie antwortet wie im Chat.</span></p>
        </div>
        <section class="cb-box" id="chat-box" aria-labelledby="chat-title">
          <header class="cb-head">
            <button class="cb-close" id="chat-close" type="button" aria-label="Zurück zur Seite" hidden><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
            <img class="cb-avatar" src="/assets/debby/debby-rund-192.webp" width="48" height="48" alt="Debby">
            <div class="cb-who">
              <p class="cb-name" id="chat-title">Debby</p>
              <p class="cb-status" id="status" aria-live="polite">KI vom Demenz Coach</p>
            </div>
            <button class="cb-menu" id="menu" type="button" aria-label="Menü des Chats" aria-expanded="false" aria-controls="menu-list"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="5" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="19" r="2" fill="currentColor"/></svg></button>
            <ul class="cb-menu-list" id="menu-list" hidden>
              <li><button type="button" id="clear">Verlauf löschen</button></li>
              <li><a href="/abo/konto.html?returnTo=%2Fchat%2F">Anmelden</a></li>
            </ul>
          </header>
          <div class="cb-chat" id="chat" aria-label="Chat mit Debby">
            <div class="cb-log" id="log" role="log" aria-live="polite" aria-relevant="additions"></div>
          </div>
          <form class="cb-bar" id="form" novalidate>
            <label class="cb-sr" for="chat-text">Deine Nachricht an Debby</label>
            <textarea id="chat-text" rows="1" maxlength="200" autocomplete="off" enterkeyhint="send" placeholder="Was ist gerade los?"></textarea>
            <button class="button cb-send" id="send" type="submit" aria-label="Senden">${sendIcon}<span>Senden</span></button>
          </form>
          <p class="cb-note">Debby ist eine KI, kein Mensch. Allgemeine Hinweise ohne Gewähr, kein Ersatz für ärztlichen Rat. Im Notfall <a href="tel:112">112</a>. Mit „Senden“ akzeptierst du die <a href="/nutzungsbedingungen.html">Nutzungsbedingungen</a>. <a href="/datenschutz.html#ki-uebersetzer">Datenschutz und KI</a></p>
        </section>`;
between('<div class="home-intro">', '<section id="translator-saved" class="translator-saved" aria-label="Meine Sätze" hidden></section>', chatBox, "Übersetzer oben");
replaceOnce(/<noscript><p>Der Übersetzer braucht JavaScript\.[^\n]*<\/noscript>/, '<noscript><p>Der Chat braucht JavaScript. Alle Sätze findest du auch in der <a href="/de/demenz-uebersetzer/">Übersicht</a>.</p></noscript>', "noscript");

// ---------- Skripte: Übersetzer raus, Chat rein ----------
between('  <script type="application/json" id="translator-data">', "</script>\n", `  <script type="application/json" id="chat-tiles">${JSON.stringify(tiles)}</script>\n`, "translator-data");
for (const file of ["translator-core.js", "translator-ai.js", "translator-saved.js", "translator.js"]) replaceOnce(`  <script src="/demenz-uebersetzer/${file}"></script>\n`, "", file);
replaceOnce('  <script src="/abo/ki-freigabe.js"></script>\n', '  <script src="/abo/ki-freigabe.js"></script>\n  <script src="/abo/zaehler.js"></script>\n  <script src="/eingabe-beispiele.js"></script>\n  <script src="/chat/chat.js?v=20261207f"></script>\n', "Chat-Skripte");

const banner = "<!-- Erzeugt von scripts/build-chat-page.mjs aus de/index.html. Nicht von Hand ändern, sondern neu bauen. -->\n";
html = html.replace("<!doctype html>\n", `<!doctype html>\n${banner}`);
fs.writeFileSync(path.join(root, "chat/index.html"), html);
console.log(`chat/index.html gebaut (${Math.round(html.length / 1024)} KB, ${Object.keys(tiles).length} Kachel-Sätze)`);
