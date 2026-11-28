// Wer steht dahinter (Daniel, 28. Nov 2026): kleine Karte mit Debby auf den deutschen Situations-Seiten.
// translator.js baut die Karte beim Laden selbst (debby.js mit data-debby-mini). Diese Datei hält das ausgelieferte HTML
// gleich (kein Springen, gleiche Ansicht ohne JavaScript) und bindet debby.css und debby.js ein.
// Idempotent. Aufruf: node scripts/static-debby-box.mjs [root]
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const V = '20261128a';
const card = '<aside class="debby debby-mini" aria-label="Wer steht dahinter" data-debby-place="situation"><img src="/assets/debby/debby-rund-192.webp" width="80" height="80" alt="Debby Frey" loading="lazy" decoding="async"><div><p class="debby-mini-label">Wer steht dahinter</p><p class="debby-name">Debby Frey, Altenpflegerin</p><p class="debby-line">Ihre Oma hatte Alzheimer. Darum hat sie Demenz Coach gegründet.</p><a class="debby-more" href="/de/#debby">Debbys Geschichte lesen</a></div></aside>';
const css = `<link rel="stylesheet" href="/assets/debby/debby.css?v=${V}">`;
const js = `<script src="/assets/debby/debby.js?v=${V}" data-debby-mini="situation"></script>`;
const core = '<script src="/demenz-uebersetzer/translator-core.js"></script>';

// Direkt nach der Karte „Persönliche Hilfe ansehen“, wie translator.js sie zeigt.
const afterPlan = html => {
  const start = html.indexOf('<aside class="translator-plan-cta');
  const end = start < 0 ? -1 : html.indexOf('</aside>', start);
  return end < 0 ? -1 : end + '</aside>'.length;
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
  if (at < 0 || html.includes('debby-mini') || !html.includes(core) || !html.includes('</head>')) continue;
  html = html.slice(0, at) + card + html.slice(at);
  html = html.replace('</head>', `  ${css}\n</head>`).replace(core, `${js}\n  ${core}`);
  fs.writeFileSync(file, html);
  pages++;
}
// Gespeicherte Ansichten (seo-generator-guard vergleicht Seite und Ansicht): Karte an derselben Stelle.
let views = 0;
for (const entry of entries) {
  const html = entry.view?.html;
  if (!html || entry.selfCare || entry.safetyOnly || entry.feeling || !entry.page?.path?.startsWith('/de/demenz-uebersetzer/')) continue;
  const at = afterPlan(html);
  if (at < 0 || html.includes('debby-mini')) continue;
  entry.view.html = html.slice(0, at) + card + html.slice(at);
  views++;
}
if (views) fs.writeFileSync(jsonFile, JSON.stringify(entries, null, 2) + '\n');
console.log(JSON.stringify({ pages, views }));
