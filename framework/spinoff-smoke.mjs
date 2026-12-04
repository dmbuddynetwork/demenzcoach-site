#!/usr/bin/env node
// Schnelltest des Spinoff-Workers gegen einen laufenden Server.
//   cd spinoff && npx wrangler dev --local --port 8899   (zweites Terminal:)
//   SPINOFF_URL=http://localhost:8899 node framework/spinoff-smoke.mjs
// Prüft je Marke aus spinoff/brands.js: Seiten antworten, Marken-Name steht drin, kein „Demenz“ auf Vorlagen-Seiten,
// Demenz-Inhalte gibt es nicht (404), Test-Marken sind noindex, Kacheln und Startet-bald-Hinweis, Zähler-Route.
import fs from "node:fs";
const base = (process.env.SPINOFF_URL || "http://localhost:8899").replace(/\/$/u, "");
const ids = [...fs.readFileSync(new URL("../spinoff/brands.js", import.meta.url), "utf8").matchAll(/\.\.\/brands\/([a-z0-9-]+)\/brand\.json/gu)].map((m) => m[1]);
const problems = [];
for (const id of ids) {
  const brand = JSON.parse(fs.readFileSync(new URL(`../brands/${id}/brand.json`, import.meta.url), "utf8"));
  const get = async (path) => { const r = await fetch(`${base}${path}${path.includes("?") ? "&" : "?"}marke=${id}`); return { status: r.status, text: await r.text(), headers: r.headers }; };
  for (const path of ["/", "/angebot/", "/impressum.html"]) {
    const r = await get(path);
    if (r.status !== 200) problems.push(`${id} ${path}: Status ${r.status}`);
    if (!r.text.includes(brand.name.de)) problems.push(`${id} ${path}: Marken-Name fehlt`);
    if (/Demenz|Dementia/u.test(r.text)) problems.push(`${id} ${path}: enthält „Demenz“`);
    if (!r.text.includes("window.SITE_BRAND=")) problems.push(`${id} ${path}: SITE_BRAND fehlt`);
    if (brand.status !== "live" && !r.text.includes("noindex")) problems.push(`${id} ${path}: Testmarke ohne noindex`);
  }
  for (const path of ["/abo/kuendigen.html", "/abo/widerruf.html", "/abo/garantie.html"]) {
    const r = await get(path);
    if (r.status !== 200 || !r.text.includes(brand.name.de) || /Demenz Coach/u.test(r.text)) problems.push(`${id} ${path}: Kern-Seite nicht auf die Marke umgeschrieben`);
  }
  for (const path of ["/de/", "/demenz-uebersetzer/", "/alltagstricks/"]) {
    const r = await get(path);
    if (r.status !== 404) problems.push(`${id} ${path}: Demenz-Inhalt erreichbar (Status ${r.status})`);
  }
  // Feste Antworten: jede Kachel und jede Antwort steht schon im HTML. Startet-bald-Marken haben den Hinweis.
  const home = await get("/");
  for (const tile of brand.texts?.tiles || []) {
    if (!home.text.includes(`data-tile="${tile.key}"`)) problems.push(`${id} /: Kachel ${tile.key} fehlt`);
    if (!home.text.includes(`data-tile-answer="${tile.key}"`)) problems.push(`${id} /: Antwort zu ${tile.key} fehlt`);
  }
  const links = brand.stripe?.paymentLinks || {};
  const presale = brand.pricing?.comingSoon === true && [links.yearly, links.monthly].every((link) => /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_-]+$/u.test(link || ""));
  if (presale) {
    // Vormerkung über Stripe: Hinweis „Heute 0 €“, Links im SITE_BRAND, Kündigen im Fuß, Stripe im Datenschutz.
    for (const path of ["/", "/angebot/"]) {
      const r = path === "/" ? home : await get(path);
      if (brand.texts?.tiles?.length || path !== "/") {
        if (!r.text.includes('data-presale="true"') || !r.text.includes("sp-presale") || !r.text.includes(links.yearly)) problems.push(`${id} ${path}: Vormerkung fehlt`);
      }
    }
    if (!home.text.includes("/abo/kuendigen.html")) problems.push(`${id} /: Vormerkung ohne „Abo kündigen“ im Fuß`);
    const privacy = await get("/datenschutz.html");
    if (privacy.status !== 200 || !privacy.text.includes("Zahlung über Stripe") || /Demenz|OpenAI/u.test(privacy.text)) problems.push(`${id} /datenschutz.html: Stripe fehlt im Rauchtest-Datenschutz`);
    const imprint = await get("/impressum.html");
    if (brand.legal?.paymentEntity && !imprint.text.includes("Zahlungsabwicklung")) problems.push(`${id} /impressum.html: Zahlungsabwicklung fehlt`);
  }
  if (brand.pricing?.comingSoon === true && !presale) {
    for (const path of ["/", "/angebot/"]) {
      const r = path === "/" ? home : await get(path);
      if (brand.texts?.tiles?.length || path !== "/") {
        if (!r.text.includes('data-coming-soon="true"') || !r.text.includes("sp-soon")) problems.push(`${id} ${path}: Startet-bald-Hinweis fehlt`);
      }
    }
  }
  if (brand.pricing?.comingSoon === true && !presale) {
    const privacy = await get("/datenschutz.html");
    if (privacy.status !== 200 || !privacy.text.includes("Anonyme Zählung") || /Demenz|Stripe|OpenAI/u.test(privacy.text)) problems.push(`${id} /datenschutz.html: Rauchtest-Datenschutz fehlt oder nennt fremde Dienste`);
    if (home.text.includes("/abo/kuendigen.html")) problems.push(`${id} /: Abo-Links im Fuß, obwohl es keine Kasse gibt`);
  }
  if (["live", "rauchtest"].includes(brand.status) === home.text.includes("sp-draft")) problems.push(`${id} /: Test-Banner falsch (Status ${brand.status})`);
  // Zähler: erlaubte Ereignisse 204, unbekannte 400, GET 405.
  const post = async (event, body) => (await fetch(`${base}/c/${event}?marke=${id}`, { method: "POST", body: JSON.stringify(body) })).status;
  if (await post("tile", { key: "test", utm_content: "smoke" }) !== 204) problems.push(`${id} /c/tile: kein 204`);
  if (await post("hack", {}) !== 400) problems.push(`${id} /c/hack: kein 400`);
  if ((await fetch(`${base}/c/view?marke=${id}`)).status !== 405) problems.push(`${id} GET /c/view: kein 405`);
  for (const path of ["/abo/kasse.js", "/abo/abo-config.js", "/core/spinoff/site.js", "/core/spinoff/site.css"]) {
    const r = await get(path);
    if (r.status !== 200) problems.push(`${id} ${path}: Kern-Datei fehlt (Status ${r.status})`);
  }
}
if (problems.length) { console.error(problems.map((p) => `- ${p}`).join("\n")); process.exit(1); }
console.log(`Spinoff-Schnelltest ok: ${ids.length} Marke(n) (${ids.join(", ")}).`);
