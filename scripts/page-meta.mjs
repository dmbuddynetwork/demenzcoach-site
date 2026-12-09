#!/usr/bin/env node
// Technik-Feinschliff für alle Sitemap-Seiten (Daniel 9. Dez 2026, Karte „PR A bis C alle bauen“).
// 1. Titel über 60 Zeichen: Marken-Endung " | Demenz Coach" / " | Dementia Coach" fällt weg (Google kürzt sonst).
// 2. Situations-, Ratgeber-, Hub- und Weihnachts-Seite: Schema bekommt dateModified, publisher, image;
//    Hub, Ratgeber-Übersicht und Weihnachten bekommen Breadcrumbs; Weihnachten bekommt ein WebPage-Schema.
// 3. Sichtbare Zeile „Stand: <Monat> <Jahr>“ (gleiches Datum wie dateModified).
// Datum bleibt gleich, solange sich der Inhalt gegenüber HEAD nicht ändert (sonst heutiges Datum).
// Idempotent. Aufruf: node scripts/page-meta.mjs [root]. Läuft am Ende der Seiten-Builder.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(process.argv[2] || '.');
const ORIGIN = 'https://dementiacoachapp.com';
const MAX_TITLE = 60;
const BRANDS = [' | Demenz Coach', ' | Dementia Coach'];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const PUBLISHER = { '@type': 'Organization', '@id': `${ORIGIN}/#organization`, name: 'Demenz Coach', url: `${ORIGIN}/de/`, logo: { '@type': 'ImageObject', url: `${ORIGIN}/assets/favicon-512.png`, width: 512, height: 512 } };
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const PLACEHOLDER = '0000-00-00';

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const unesc = (s) => String(s).replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replaceAll('&amp;', '&');
const decode = unesc;
const headVersion = (rel) => { try { return execFileSync('git', ['-C', root, 'show', `HEAD:${rel}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); } catch { return null; } };

export const shortTitle = (title) => {
  if (title.length <= MAX_TITLE) return title;
  for (const b of BRANDS) if (title.endsWith(b)) return title.slice(0, -b.length);
  return title;
};

const fileFor = (loc) => {
  let p = loc.replace(ORIGIN + '/', '');
  if (p === '' || p.endsWith('/')) p += 'index.html';
  return fs.existsSync(path.join(root, p)) ? p : null;
};
const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const pages = locs.map(fileFor).filter(Boolean);

const isSituation = (rel) => /^de\/(demenz-uebersetzer|ratgeber)\/[^/]+\.html$/.test(rel) && !rel.endsWith('/index.html');
const COLLECTION = new Set(['de/demenz-situationen/index.html', 'de/ratgeber/index.html']);
const XMAS = 'de/weihnachten-mit-demenz/index.html';
const metaPage = (rel) => isSituation(rel) || COLLECTION.has(rel) || rel === XMAS;

const standLine = (date) => {
  const [y, m] = date.split('-');
  const label = date === PLACEHOLDER ? 'X' : `${MONTHS[Number(m) - 1]} ${y}`;
  return `<p class="page-stand" style="margin:20px auto 0;max-width:600px;padding:0 20px;font-size:15px;color:#6b6460;text-align:center">Stand: ${label}</p>`;
};
const STAND_RE = /\n?\s*<p class="page-stand"[^>]*>Stand: [^<]*<\/p>/g;

const breadcrumb = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })) });

function transform(html, rel, date) {
  html = tileLazy(imageMarkup(html));
  // 1. Titel
  // Nur die Marken-Endung abschneiden, den Rest des Titels unverändert lassen (Entities bleiben wie sie sind).
  html = html.replace(/<title>([\s\S]*?)<\/title>/, (m, t) => {
    const raw = t.trim();
    if (decode(raw).length <= MAX_TITLE) return m;
    const b = BRANDS.find((x) => raw.endsWith(x));
    return b ? `<title>${raw.slice(0, -b.length)}</title>` : m;
  });
  if (!metaPage(rel)) return html;
  const canonical = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1] || `${ORIGIN}/${rel.replace(/index\.html$/, '')}`;
  const title = unesc((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').trim();
  const h1 = unesc(((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || title).replace(/<[^>]+>/g, '').trim());
  const description = unesc((html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '');
  const ogImage = (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1];
  const saidArt = (html.match(/<img class="translator-said-art" src="([^"]+)"/) || [])[1];
  const image = saidArt ? ORIGIN + saidArt : ogImage;

  // 2. Schema
  if (isSituation(rel)) {
    html = html.replace(/(<script type="application\/ld\+json" id="translator-situation-schema">)([\s\S]*?)(<\/script>)/, (_, a, j, b) => {
      const o = JSON.parse(j);
      o.dateModified = date; o.publisher = PUBLISHER; if (image) o.image = image;
      return a + JSON.stringify(o) + b;
    });
  } else if (COLLECTION.has(rel)) {
    let hasCrumb = false;
    html = html.replace(/(<script type="application\/ld\+json"[^>]*>)([\s\S]*?)(<\/script>)/g, (m, a, j, b) => {
      const o = JSON.parse(j);
      const items = o['@graph'] || [o];
      if (items.some((x) => x['@type'] === 'BreadcrumbList')) hasCrumb = true;
      const page = items.find((x) => x['@type'] === 'CollectionPage');
      if (!page) return m;
      page.dateModified = date; page.publisher = { '@id': PUBLISHER['@id'] };
      if (!o['@graph']) { const ctx = o['@context']; delete o['@context']; return a + JSON.stringify({ '@context': ctx || 'https://schema.org', '@graph': [o, PUBLISHER] }) + b; }
      if (!items.some((x) => x['@type'] === 'Organization')) o['@graph'].push(PUBLISHER);
      else o['@graph'] = o['@graph'].map((x) => (x['@type'] === 'Organization' ? { ...x, ...PUBLISHER } : x));
      return a + JSON.stringify(o) + b;
    });
    if (!hasCrumb && !html.includes('id="page-breadcrumb-schema"')) {
      const crumb = { '@context': 'https://schema.org', ...breadcrumb([['Demenz Coach', `${ORIGIN}/de/`], [rel.startsWith('de/ratgeber/') ? 'Ratgeber' : 'Alle Situationen', canonical]]) };
      html = html.replace('</head>', `<script type="application/ld+json" id="page-breadcrumb-schema">${JSON.stringify(crumb)}</script>\n</head>`);
    }
  } else if (rel === XMAS) {
    const graph = { '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebPage', '@id': canonical, url: canonical, name: title, description, inLanguage: 'de', dateModified: date, image, isPartOf: { '@type': 'WebSite', name: 'Demenz Coach', url: `${ORIGIN}/de/` }, publisher: { '@id': PUBLISHER['@id'] } },
      breadcrumb([['Demenz Coach', `${ORIGIN}/de/`], ['Weihnachten mit Demenz', canonical]]),
      PUBLISHER,
    ] };
    const tag = `<script type="application/ld+json" id="page-schema">${JSON.stringify(graph)}</script>`;
    if (html.includes('id="page-schema"')) html = html.replace(/<script type="application\/ld\+json" id="page-schema">[\s\S]*?<\/script>/, tag);
    else html = html.replace('</head>', `${tag}\n</head>`);
  }

  // 3. Sichtbares Stand-Datum
  html = html.replace(STAND_RE, '');
  const line = standLine(date);
  if (/<section class="e-card situation-questions" id="fragen"/.test(html)) {
    html = html.replace(/(<section class="e-card situation-questions" id="fragen"[\s\S]*?)(<\/section>)/, `$1${line}$2`);
  } else {
    html = html.replace(/(\n?\s*)<\/main>/, `\n    ${line}$1</main>`);
  }
  return html;
}

// 4. Bilder (SEO-Technik PR B): Situationsbild zuerst laden, Bilder weiter unten erst beim Scrollen.
//    Gleiche Reihenfolge der Attribute wie translator.js, damit geprüfte Ansichten gleich bleiben.
export const imageMarkup = (text, q = '"') => {
  const Q = q.replace(/\\/g, '\\\\');
  text = text.replace(new RegExp(`<img class=${Q}translator-said-art${Q} (?!fetchpriority)`, 'g'), `<img class=${q}translator-said-art${q} fetchpriority=${q}high${q} `);
  text = text.replace(new RegExp(`<img class=${Q}translator-(scene|plan|trick)-art${Q} ([^>]*)>`, 'g'), (m, kind, rest) => (rest.includes('loading=') ? m : `<img class=${q}translator-${kind}-art${q} loading=${q}lazy${q} ${rest}>`));
  return text;
};
const tileLazy = (html) => (/data-translator-state="answer"/.test(html) ? html.replace(/(<a class="e-tile"[^>]*>\s*)<img (?![^>]*loading=)/g, '$1<img loading="lazy" ') : html);

const datePattern = /"dateModified":"\d{4}-\d{2}-\d{2}"|Stand: [A-Za-zä]+ \d{4}/g;
const neutral = (html) => html.replace(datePattern, (m) => (m.startsWith('"') ? `"dateModified":"${PLACEHOLDER}"` : 'Stand: X'));

let changed = 0;
for (const rel of pages) {
  const before = read(rel);
  let date = today;
  if (metaPage(rel)) {
    const head = headVersion(rel);
    const headDate = head && (head.match(/"dateModified":"(\d{4}-\d{2}-\d{2})"/) || [])[1];
    if (head && headDate && neutral(transform(before, rel, PLACEHOLDER)) === neutral(head)) date = headDate;
  }
  const after = transform(before, rel, date);
  if (after !== before) { fs.writeFileSync(path.join(root, rel), after); changed++; }
}

// Bild-Attribute auch in den geprüften Ansichten (seo-generator-guard vergleicht Seite und Ansicht).
for (const rel of ['content/ready-situations.de.json', 'content/ready-situations.en.json', 'content/situationen-7dec.de.json', 'content/situationen-mehr.de.json']) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) continue;
  const before = fs.readFileSync(file, 'utf8');
  const after = imageMarkup(before, '\\"');
  if (after !== before) { fs.writeFileSync(file, after); changed++; }
}

// Titel auch in den Routen-Daten kürzen (Client setzt Titel daraus).
for (const rel of ['content/generator-public-routes.json', 'content/ready-situations.de.json', 'content/ready-situations.en.json']) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) continue;
  const before = fs.readFileSync(file, 'utf8');
  const after = before.replace(/"title":\s*"((?:[^"\\]|\\.)*)"/g, (m, t) => {
    const s = shortTitle(JSON.parse(`"${t}"`));
    return m.replace(t, JSON.stringify(s).slice(1, -1));
  });
  if (after !== before) { fs.writeFileSync(file, after); changed++; }
}
console.log(`page-meta: ${changed} Dateien geändert (${pages.length} Sitemap-Seiten)`);
