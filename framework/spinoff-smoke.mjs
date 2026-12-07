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
  // Software-Verkaufsseite (layout saas): eigene Prüfung, die Demo darf das Thema der Vorzeige-KI nennen.
  if (brand.layout === "saas") {
    for (const path of ["/", "/impressum.html", "/datenschutz.html"]) {
      const r = await get(path);
      if (r.status !== 200 || !r.text.includes(brand.name.de)) problems.push(`${id} ${path}: Status ${r.status} oder Marken-Name fehlt`);
      if (brand.status !== "live" && !r.text.includes("noindex")) problems.push(`${id} ${path}: Testmarke ohne noindex`);
    }
    const home = await get("/");
    (brand.texts.demo || []).forEach((item, i) => { if (!home.text.includes(`data-demo-answer="${i}"`)) problems.push(`${id} /: Demo-Antwort ${i} fehlt`); });
    if (!home.text.includes('data-cta="gruender"')) problems.push(`${id} /: Gründer-Knopf fehlt`);
    for (const path of ["/de/", "/abo/kuendigen.html", "/angebot/"]) { const r = await get(path); if (r.status !== 404) problems.push(`${id} ${path}: sollte 404 sein (Status ${r.status})`); }
    if ((await fetch(`${base}/c/cta?marke=${id}`, { method: "POST", body: "{}" })).status !== 204) problems.push(`${id} /c/cta: kein 204`);
    continue;
  }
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
  // Startseite im Demenz-Look (texts.sales): Eingabe, KI-Kacheln, Verkaufs-Daten, Demenz-Stile, eigene Bilder.
  const sales = brand.texts?.sales;
  if (sales) {
    if (!home.text.includes('id="translator-form"') || !home.text.includes('id="sp-sales"') || !home.text.includes("/core/spinoff/verkauf.js") || !home.text.includes("/core/spinoff/sales.js")) problems.push(`${id} /: Demenz-Aufbau (Eingabe, Verkaufs-Daten, Skripte) fehlt`);
    for (const tile of sales.tiles) if (!home.text.includes(`data-sp-tile="${tile.key}"`)) problems.push(`${id} /: KI-Kachel ${tile.key} fehlt`);
    for (const file of ["/translator.css", "/einfach.css", "/de/homepage.css", "/de/verkauf.css", "/core/spinoff/sales.css", "/core/spinoff/verkauf.js", "/core/spinoff/sales.js", `/core/spinoff/marken/${id}/${sales.tiles[0].img}.webp`, `/core/spinoff/marken/${id}/logo-192.png`]) {
      if ((await get(file)).status !== 200) problems.push(`${id} ${file}: nicht ausgeliefert`);
    }
    if (!home.text.includes('"@type":"FAQPage"') || !home.text.includes(`/core/spinoff/marken/${id}/og.png`)) problems.push(`${id} /: FAQ-Daten oder Vorschaubild fehlen`);
    if ((await get(`/core/spinoff/marken/${id}/og.png`)).status !== 200) problems.push(`${id}: Vorschaubild nicht ausgeliefert`);
    if ((await get(`/brands/${id}/brand.json`)).status !== 404) problems.push(`${id} /brands/${id}/brand.json: darf nicht ausgeliefert werden`);
    const other = ids.find((otherId) => otherId !== id);
    if (other && (await get(`/core/spinoff/marken/${other}/logo-192.png`)).status !== 404) problems.push(`${id}: Bilder einer fremden Marke erreichbar`);
  }
  for (const tile of sales ? [] : brand.texts?.tiles || []) {
    if (!home.text.includes(`data-tile="${tile.key}"`)) problems.push(`${id} /: Kachel ${tile.key} fehlt`);
    if (!home.text.includes(`data-tile-answer="${tile.key}"`)) problems.push(`${id} /: Antwort zu ${tile.key} fehlt`);
  }
  // Kacheln plus eigene Frage an die KI: Eingabefeld, Beispiele und KI-Client stehen auf der Startseite.
  if (!sales && brand.texts?.tiles?.length && brand.texts?.askHeadline) {
    if (!home.text.includes('id="sp-ask"') || !home.text.includes("sp-own") || !home.text.includes("/demenz-uebersetzer/translator-ai.js")) problems.push(`${id} /: freie KI-Frage unter den Kacheln fehlt`);
    for (const example of brand.texts.examples || []) if (!home.text.includes(example)) problems.push(`${id} /: Beispiel fehlt: ${example}`);
  }
  if (brand.pricing?.comingSoon === true) {
    for (const path of ["/", "/angebot/"]) {
      const r = path === "/" ? home : await get(path);
      if ((brand.texts?.tiles?.length && !sales) || path !== "/") {
        if (!r.text.includes('data-coming-soon="true"') || !r.text.includes("sp-soon")) problems.push(`${id} ${path}: Startet-bald-Hinweis fehlt`);
      }
    }
  }
  if (brand.pricing?.comingSoon === true) {
    const privacy = await get("/datenschutz.html");
    // Mit freier KI-Frage (texts.askHeadline) nennt der Datenschutz OpenAI; ohne KI darf er das nicht.
    const ai = Boolean(brand.texts?.askHeadline);
    if (privacy.status !== 200 || !privacy.text.includes("Anonyme Zählung") || /Demenz|Stripe/u.test(privacy.text) || /OpenAI/u.test(privacy.text) !== ai) problems.push(`${id} /datenschutz.html: Rauchtest-Datenschutz fehlt oder nennt fremde Dienste`);
    if (ai && (!privacy.text.includes("KI-Antworten") || privacy.text.includes("keine künstliche Intelligenz"))) problems.push(`${id} /datenschutz.html: KI-Abschnitt fehlt`);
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
