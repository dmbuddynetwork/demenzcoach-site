// 30 neue Situations-Seiten (Daniel, 7. Dez 2026: „Erstelle direkt mehr. So dass wir deutlich mehr SEO-Content haben!“).
// SEO-Inhalt sind die Seiten, die nach der Eingabe erscheinen (geprüfte feste Antwort + Zielwahl + Kauf-Block),
// keine Ratgeber-Artikel. Texte strikt ohne Gesundheits- oder Medizintipps („Wir dürfen kein Medizinprodukt sein“).
//
// Quelle: content/situationen-7dec.de.json (Katalogeintrag, Sie-Formen, Kachel, Titel, Quellen, gerenderte Antwort).
// Schreibt: Katalog in allen deutschen App-Seiten (translator-data), Kacheln „Weitere Situationen“, die neuen Seiten,
// content/generator-public-routes.json, content/generator-route-manifest.json, content/ready-situations.de.json, sitemap.xml.
// Danach: scripts/capture-situationen-7dec.cjs (rendert die Antworten mit der echten App), dieses Skript erneut,
// dann scripts/enrich-situation-schema.mjs (Warum-Block + FAQ). Idempotent.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const core = createRequire(import.meta.url)('../demenz-uebersetzer/translator-core.js');

const root = path.resolve(process.argv[2] || '.');
const origin = 'https://dementiacoachapp.com';
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const write = (rel, text) => { if (!fs.existsSync(path.join(root, rel)) || read(rel) !== text) { fs.writeFileSync(path.join(root, rel), text); changed.add(rel); } };
const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const sha = s => createHash('sha256').update(s).digest('hex');
const dataPattern = /(<script type="application\/json" id="translator-data">)([\s\S]*?)(<\/script>)/;
const changed = new Set();

const items = JSON.parse(read('content/situationen-7dec.de.json'));
const keys = new Set(items.map(i => i.key));
const pathOf = i => `/de/demenz-uebersetzer/${i.slug}.html`;
const alternatePath = '/en/dementia-translator/';
const routeOf = i => {
  const p = pathOf(i), stem = p.replace(/\.html$/, '');
  return {key: i.key, language: 'de', path: p, alternatePath, topicId: i.topicId, title: i.title, description: i.description, selfCare: false, safetyOnly: false,
    goalPaths: {jetzt: p, verstehen: `${stem}/verstehen/`, tipps: `${stem}/tipps/`}, selectionPath: `${stem}/auswahl/`};
};
for (const i of items) {
  // Der eigene Satz und seine Varianten sollen sicher diese Situation treffen (Bild und Seitenadresse im Übersetzer).
  for (const text of [i.entry.says, ...i.entry.variants]) {
    const k = core.normalize(text).trim();
    if (k && !i.entry.keywords.includes(k)) i.entry.keywords.push(k);
  }
  if (!/^[a-z0-9]+$/.test(i.key) || !/^[a-z0-9-]+$/.test(i.slug) || !/^[a-z0-9-]+$/.test(i.topicId)) throw new Error(`Invalid key/slug: ${i.key}`);
  if (i.entry.key !== i.key || i.entry.safetyOnly || i.entry.selfCare || i.entry.goals.length !== 3) throw new Error(`Invalid entry: ${i.key}`);
}

// 1) Katalog in allen deutschen App-Seiten.
const walk = dir => fs.readdirSync(path.join(root, dir), {withFileTypes: true}).flatMap(d => d.isDirectory() ? walk(path.join(dir, d.name)) : d.name.endsWith('.html') ? [path.join(dir, d.name)] : []);
// Leichte Seiten aus scripts/build-situationen-mehr.mjs tragen nur ihren eigenen Eintrag und bleiben hier unberührt.
const lightPaths = new Set(JSON.parse(fs.existsSync(path.join(root, 'content/situationen-mehr.de.json')) ? read('content/situationen-mehr.de.json') : '[]').map(i => path.join('de', 'demenz-uebersetzer', `${i.slug}.html`)));
const dePages = walk('de').filter(rel => !lightPaths.has(rel) && dataPattern.test(read(rel)));
let dataJSON = null;
for (const rel of dePages) {
  const html = read(rel), data = JSON.parse(html.match(dataPattern)[2]);
  // Leicht gemachte alte Seiten (scripts/make-situation-pages-light.mjs, 8. Dez 2026): nur Kacheln hier, Katalog setzt das Skript am Ende.
  const light = data.entries.length < 50;
  if ((!light && !data.entries.some(e => e.key === 'mutter')) || data.ui) throw new Error(`Unexpected app data: ${rel}`);
  data.entries = data.entries.filter(e => !keys.has(e.key)).concat(items.map(i => i.entry));
  for (const i of items) Object.assign(data.formal, i.formal);
  data.generatorRoutes = data.generatorRoutes.filter(r => !keys.has(r.key)).concat(items.map(routeOf));
  const json = JSON.stringify(data);
  if (json.includes('<')) throw new Error('Unexpected < in app data');
  if (!light && rel !== path.join('de', 'demenz-uebersetzer', 'index.html')) {
    if (dataJSON !== null && dataJSON !== json) throw new Error(`App data differs between pages: ${rel}`);
    dataJSON = json;
  }
  let next = light ? html : html.replace(dataPattern, (_, a, _b, c) => a + json + c);
  // 2) Kacheln „Weitere Situationen“: neue Seiten crawlbar verlinken.
  next = next.replace(/(<ul class="e-tiles" id="e-tiles"[^>]*>)([\s\S]*?)(\n\s*<\/ul>)/, (_, open, body, close) => {
    const kept = body.split('\n').filter(line => !/data-translator-key="([a-z0-9]+)"/.test(line) || !keys.has(line.match(/data-translator-key="([a-z0-9]+)"/)[1])).join('\n');
    const indent = (body.match(/\n(\s*)<li>/) || [, '            '])[1];
    return open + kept + items.map(i => `\n${indent}<li><a class="e-tile" data-translator-key="${i.key}" href="${pathOf(i)}"><img src="${i.entry.image}" width="${i.entry.imageWidth}" height="${i.entry.imageHeight}" alt="" loading="lazy" decoding="async"><span>${escape(i.tile)}</span></a></li>`).join('') + close;
  });
  write(rel, next);
}
const dataHash = sha(dataJSON);

// 3) Seiten aus der Vorlage (bestehende Situations-Seite, gleiche App).
const fragmentOf = html => {
  const open = html.indexOf('<div id="translator-result"');
  const start = html.indexOf('>', open) + 1;
  const divs = /<\/?div\b[^>]*>/gi; divs.lastIndex = start;
  let depth = 1, m;
  while ((m = divs.exec(html))) { depth += m[0][1] === '/' ? -1 : 1; if (!depth) return [start, m.index]; }
  throw new Error('No result container');
};
// Gleiche mechanische Umformung wie scripts/seo-generator-guard.mjs (Anmeldeformular ohne JavaScript inaktiv).
const staticFragment = view => view.replace(/<form class="translator-signup-form" novalidate="">[\s\S]*?<\/form>/g, form => form
  .replace('<form ', '<form inert ')
  .replace(/<(input|button|select|textarea)\b([^>]*)>/g, (_m, tag, attrs) => `<${tag}${attrs} disabled>`))
  .replace(/\b(href|src|action)="([^"#][^"]*)"/g, (match, key, value) => {
    if (/^(?:\/|[a-z]+:)/i.test(value)) return match;
    const url = new URL(value.replaceAll('&amp;', '&'), origin + '/de/');
    return `${key}="${escape(url.pathname + url.search + url.hash)}"`;
  }).replace(/[ \t]+$/gm, '');
const templateRel = 'de/demenz-uebersetzer/ich-nehme-keine-tabletten.html';
const template = read(templateRel);
const tplKey = 'tabletten', tplPath = '/de/demenz-uebersetzer/ich-nehme-keine-tabletten.html';
for (const i of items) {
  const p = pathOf(i), url = origin + p, rel = p.slice(1);
  let html = template;
  const [s, e] = fragmentOf(html);
  html = html.slice(0, s) + (i.view ? staticFragment(i.view) : '') + html.slice(e);
  const meta = (attr, name, value) => { html = html.replace(new RegExp(`(<meta ${attr}="${name}" content=")[^"]*(">)`), (_, a, b) => a + escape(value) + b); };
  meta('name', 'description', i.description);
  meta('property', 'og:title', i.title); meta('property', 'og:description', i.description); meta('property', 'og:url', url);
  meta('name', 'twitter:title', i.title); meta('name', 'twitter:description', i.description);
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escape(i.title)}</title>`)
    .replace(/(<link rel="canonical" href=")[^"]*(">)/, `$1${url}$2`);
  // Nur Deutsch: keine englische Entsprechung, daher hreflang de + x-default.
  html = html.replace(/<link rel="alternate" hreflang="de" href="[^"]*"><link rel="alternate" hreflang="en" href="[^"]*"><link rel="alternate" hreflang="x-default" href="[^"]*">/,
    `<link rel="alternate" hreflang="de" href="${url}"><link rel="alternate" hreflang="x-default" href="${url}">`);
  const page = {'@context': 'https://schema.org', '@type': 'WebPage', '@id': url, url, name: i.title, description: i.description, inLanguage: 'de', isPartOf: {'@type': 'WebSite', name: 'Demenz Coach', url: `${origin}/de/`}, citation: i.sources};
  html = html.replace(/(<script type="application\/ld\+json" id="translator-situation-schema">)[\s\S]*?(<\/script>)/, (_, a, b) => a + JSON.stringify(page) + b);
  html = html.replace(`data-translator-initial-situation="${tplKey}"`, `data-translator-initial-situation="${i.key}"`)
    .replace('data-situation-topic="legacy-tabletten"', `data-situation-topic="${i.topicId}"`)
    .replace('<a href="/en/dementia-translator/im-not-taking-those-pills.html" lang="en">English</a>', '<a href="/en/" lang="en">English</a>');
  html = html.replace(dataPattern, (_, a, _b, c) => a + dataJSON + c);
  // FAQ-Schema, Warum-Block und Häufige Fragen schreibt danach scripts/enrich-situation-schema.mjs neu.
  html = html.replace(/<script type="application\/ld\+json" id="situation-faq-schema">[\s\S]*?<\/script>/, '')
    .replace(/<section class="e-card situation-more"[\s\S]*?<\/section>/, '');
  for (const leftover of [tplPath, 'im-not-taking-those-pills', 'legacy-tabletten', `initial-situation="${tplKey}"`]) {
    const head = html.slice(0, html.indexOf('<div id="translator-result"'));
    if (head.includes(leftover)) throw new Error(`Template leftover ${leftover} in ${rel}`);
  }
  write(rel, html);
}

// 4) Routen, Inventar, geprüfte Quellen.
const routesFile = JSON.parse(read('content/generator-public-routes.json'));
routesFile.routes = routesFile.routes.filter(r => !keys.has(r.key) || r.language !== 'de').concat(items.map(routeOf));
write('content/generator-public-routes.json', JSON.stringify(routesFile, null, 2) + '\n');
const manifest = JSON.parse(read('content/generator-route-manifest.json'));
manifest.routes = manifest.routes.filter(r => !keys.has(r.key) || r.language !== 'de').concat(items.map(i => {
  const r = routeOf(i);
  return {language: 'de', key: i.key, topicId: i.topicId, path: r.path, alternatePath, selfCare: false, safetyOnly: false, goalPaths: r.goalPaths, selectionPath: r.selectionPath};
}));
write('content/generator-route-manifest.json', JSON.stringify(manifest, null, 2) + '\n');
const ready = JSON.parse(read('content/ready-situations.de.json'));
const bindingsSources = ready[0].view.bindings.sources;
for (const e of ready) if (!e.page?.lightData) e.view.bindings.dataHash = dataHash;
const next = ready.filter(e => !keys.has(e.key)).concat(items.map(i => ({
  ...i.entry, sources: i.sources, reviewStatus: 'reviewed', reviewedOn: '2026-12-07',
  page: {topicId: i.topicId, path: pathOf(i), alternatePath, title: i.title, description: i.description, label: i.entry.says, sourceLabels: i.sourceLabels, germanOnly: true},
  view: {key: i.key, language: 'de', goal: 'jetzt', bindings: {dataHash, sources: bindingsSources}, html: i.view || '', formExcluded: true},
})));
write('content/ready-situations.de.json', JSON.stringify(next, null, 2) + '\n');

// 5) Feste Situationsdaten für Direkt-Angebot und Mitgliederübersicht (start/situation-context.js).
{
  const rel = 'start/situation-context.js', js = read(rel);
  const m = js.match(/(const entries = )(\{[\s\S]*?\n\})(;\n)/);
  if (!m) throw new Error('situation-context entries missing');
  const ctx = JSON.parse(m[2]);
  for (const k of keys) delete ctx[k];
  for (const i of items) ctx[i.key] = {key: i.key, title: i.entry.says, href: pathOf(i), planKey: null};
  const body = JSON.stringify(ctx, null, 2);
  write(rel, js.replace(m[0], m[1] + body + m[3]));
}

// 6) Sitemap: nur die Hauptadresse (Ziel-Unterseiten sind noindex).
let sitemap = read('sitemap.xml');
const today = '2026-12-07';
for (const i of items) {
  const loc = origin + pathOf(i);
  if (sitemap.includes(`<loc>${loc}</loc>`)) continue;
  const block = sitemap.match(/\n(\s*)<url>\s*<loc>https:\/\/dementiacoachapp\.com\/de\/demenz-uebersetzer\/ich-nehme-keine-tabletten\.html<\/loc>[\s\S]*?<\/url>/);
  if (!block) throw new Error('Sitemap anchor missing');
  const copy = block[0].replace(/<loc>[^<]*<\/loc>/, `<loc>${loc}</loc>`).replace(/<lastmod>[^<]*<\/lastmod>/, `<lastmod>${today}</lastmod>`).replace(/\s*<xhtml:link[^>]*hreflang="en"[^>]*\/>/g, '').replace(/(<xhtml:link[^>]*href=")[^"]*(")/g, `$1${loc}$2`);
  sitemap = sitemap.replace('</urlset>', copy.trimStart().replace(/^/, '  ') + '\n</urlset>');
}
write('sitemap.xml', sitemap);
// Alte Situationsseiten wieder leicht machen (nur eigener Eintrag), dataHash je Seite neu.
execFileSync(process.execPath, [path.join(root, 'scripts/make-situation-pages-light.mjs'), root], {stdio: 'inherit'});
execFileSync(process.execPath, [path.join(root, 'scripts/page-meta.mjs'), root], {stdio: 'inherit'});

console.log(JSON.stringify({pages: items.length, appPages: dePages.length, views: items.filter(i => i.view).length, dataHash, changed: changed.size}));
