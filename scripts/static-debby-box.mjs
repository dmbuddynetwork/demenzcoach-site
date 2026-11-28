// Wer steht dahinter (Daniel, 28. Nov 2026): leise Zeile mit Debby ganz unten auf den deutschen Situations-Seiten,
// nach „Häufige Fragen“. Erst war es eine Karte nach der Antwort; Daniel: „zu auffällig platziert“. Nur HTML und CSS.
// Idempotent. Aufruf: node scripts/static-debby-box.mjs [root]
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const V = '20261128a';
const card = '<p class="debby debby-byline"><img src="/assets/debby/debby-rund-192.webp" width="44" height="44" alt="" loading="lazy" decoding="async"><span>Gegründet von Debby Frey, Altenpflegerin. <a href="/de/#debby">Ihre Geschichte</a></span></p>';
const css = `<link rel="stylesheet" href="/assets/debby/debby.css?v=${V}">`;

// Nach „Häufige Fragen“, sonst nach „Warum sagt ein Mensch mit Demenz …“.
const afterPlan = html => {
  const start = [html.indexOf('id="haeufige-fragen"'), html.indexOf('class="e-card situation-more"')].find(i => i >= 0) ?? -1;
  const end = start < 0 ? -1 : html.indexOf('</section>', start);
  return end < 0 ? -1 : end + '</section>'.length;
};
const jsonFile = path.join(root, 'content/ready-situations.de.json');
const entries = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
// Wie translator.js: keine Karte bei Entlastung für Angehörige, Gefühl oder reinen Sicherheitsseiten.
const skip = new Set(entries.filter(e => e.selfCare || e.safetyOnly || e.feeling).map(e => path.join(root, e.page.path.slice(1))));
const dir = path.join(root, 'de/demenz-uebersetzer');
let pages = 0;
for (const name of fs.readdirSync(dir).filter(f => f.endsWith('.html'))) {
  const file = path.join(dir, name);
  if (skip.has(file)) continue;
  let html = fs.readFileSync(file, 'utf8');
  const at = afterPlan(html);
  if (at < 0 || html.includes('debby-byline') || !html.includes('</head>')) continue;
  html = html.slice(0, at) + card + html.slice(at);
  html = html.replace('</head>', `  ${css}\n</head>`);
  fs.writeFileSync(file, html);
  pages++;
}
// Gespeicherte Ansichten (seo-generator-guard vergleicht Seite und Ansicht): Karte an derselben Stelle.
let views = 0;
for (const entry of entries) {
  const html = entry.view?.html;
  if (!html || entry.selfCare || entry.safetyOnly || entry.feeling || !entry.page?.path?.startsWith('/de/demenz-uebersetzer/')) continue;
  const at = afterPlan(html);
  if (at < 0 || html.includes('debby-byline')) continue;
  entry.view.html = html.slice(0, at) + card + html.slice(at);
  views++;
}
if (views) fs.writeFileSync(jsonFile, JSON.stringify(entries, null, 2) + '\n');
console.log(JSON.stringify({ pages, views }));
