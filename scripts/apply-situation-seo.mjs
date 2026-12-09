// Situations-Seiten für die echte Google-Suche (Daniel 7. Dez 2026: „Optimiere sie mehr für SEO“, Karte „Alle 74 Seiten“).
// Quelle content/situation-seo.de.json je Seite: searchPhrase, title, description, intro, faq (3), related (3).
// Schreibt Titel, Beschreibung, OG/Twitter, WebPage-Schema und eine kurze sichtbare Einleitung über der Antwort.
// Die Antwort (#translator-result) bleibt unverändert. Fragen + ähnliche Situationen schreibt enrich-situation-schema.mjs.
// Idempotent.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const root = path.resolve(process.argv[2] || '.');
const seo = JSON.parse(fs.readFileSync(path.join(root, 'content/situation-seo.de.json'), 'utf8'));
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const brand = ' | Demenz Coach';
let changed = 0;
const need = (html, re, rel, what) => { if (!re.test(html)) throw new Error(`${rel}: ${what} fehlt`); };
for (const [pagePath, s] of Object.entries(seo)) {
  const rel = pagePath.slice(1), file = path.join(root, rel);
  let html = fs.readFileSync(file, 'utf8');
  const before = html;
  const title = s.title + brand;
  need(html, /<title>[\s\S]*?<\/title>/, rel, 'title');
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
  for (const [re, val] of [
    [/(<meta name="description" content=")[^"]*(")/, s.description],
    [/(<meta property="og:title" content=")[^"]*(")/, title],
    [/(<meta property="og:description" content=")[^"]*(")/, s.description],
    [/(<meta name="twitter:title" content=")[^"]*(")/, title],
    [/(<meta name="twitter:description" content=")[^"]*(")/, s.description],
  ]) { need(html, re, rel, String(re)); html = html.replace(re, (_, a, b) => a + esc(val) + b); }
  html = html.replace(/(<script type="application\/ld\+json" id="translator-situation-schema">)([\s\S]*?)(<\/script>)/, (_, a, j, b) => {
    const o = JSON.parse(j); o.name = title; o.description = s.description; return a + JSON.stringify(o) + b;
  });
  const intro = `<p class="situation-intro" id="situation-intro">${esc(s.intro)}</p>`;
  html = html.replace(/<p class="situation-intro" id="situation-intro">[\s\S]*?<\/p>/, '');
  need(html, /<h2 id="home-title" hidden>[\s\S]*?<\/h2>/, rel, 'home-title');
  html = html.replace(/(<h2 id="home-title" hidden>[\s\S]*?<\/h2>)/, `$1\n          ${intro}`);
  html = html.replace(/\n          \n/g, '\n');
  if (html !== before) { fs.writeFileSync(file, html); changed++; }
}

// Titel/Beschreibung auch dort, wo die App und der Worker sie lesen: Routen-Liste, Katalog (generatorRoutes),
// geprüfte Einträge und Quelle der 30 neuen Seiten. Danach dataHash neu (seo-generator-guard).
const readJSON = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const writeJSON = (f, o) => fs.writeFileSync(path.join(root, f), JSON.stringify(o, null, 2) + '\n');
const meta = p => seo[p] && {title: seo[p].title + brand, description: seo[p].description};
const routesFile = readJSON('content/generator-public-routes.json');
for (const r of routesFile.routes) if (meta(r.path)) Object.assign(r, meta(r.path));
writeJSON('content/generator-public-routes.json', routesFile);
for (const f of ['content/situationen-7dec.de.json', 'content/situationen-mehr.de.json']) {
  if (!fs.existsSync(path.join(root, f))) continue;
  const items = readJSON(f);
  for (const i of items) { const m = meta(`/de/demenz-uebersetzer/${i.slug}.html`); if (m) Object.assign(i, m); }
  fs.writeFileSync(path.join(root, f), JSON.stringify(items, null, 1) + '\n');
}
const dataPattern = /(<script type="application\/json" id="translator-data">)([\s\S]*?)(<\/script>)/;
const walk = dir => fs.readdirSync(path.join(root, dir), {withFileTypes: true}).flatMap(d => d.isDirectory() ? (['.git', 'node_modules', 'scripts'].includes(d.name) ? [] : walk(`${dir}/${d.name}`)) : d.name.endsWith('.html') ? [`${dir}/${d.name}`] : []);
let catalogs = 0;
for (const f of walk('de')) {
  const html = fs.readFileSync(path.join(root, f), 'utf8'), m = html.match(dataPattern);
  if (!m) continue;
  const data = JSON.parse(m[2]);
  if (!Array.isArray(data.generatorRoutes)) continue;
  let dirty = false;
  for (const r of data.generatorRoutes) { const x = meta(r.path); if (x && (r.title !== x.title || r.description !== x.description)) { Object.assign(r, x); dirty = true; } }
  if (dirty) { fs.writeFileSync(path.join(root, f), html.replace(dataPattern, (_, a, _b, c) => a + JSON.stringify(data) + c)); catalogs++; }
}
const sha = s => createHash('sha256').update(s).digest('hex');
const ready = readJSON('content/ready-situations.de.json');
for (const e of ready) {
  const m = meta(e.page?.path); if (m) Object.assign(e.page, m);
  const html = fs.readFileSync(path.join(root, e.page.path.slice(1)), 'utf8');
  e.view.bindings.dataHash = sha(JSON.stringify(JSON.parse(html.match(/<script\b[^>]*id=["']translator-data["'][^>]*>([\s\S]*?)<\/script>/i)[1])));
}
writeJSON('content/ready-situations.de.json', ready);
console.log(JSON.stringify({pages: Object.keys(seo).length, changed, catalogs}));

// Titel, Schema-Datum, Stand-Zeile (scripts/page-meta.mjs, 9. Dez 2026).
import {execFileSync as runPageMeta} from 'node:child_process';
runPageMeta(process.execPath, [path.join(root, 'scripts/page-meta.mjs'), root], {stdio: 'inherit'});
