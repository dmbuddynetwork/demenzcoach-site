// Übersicht aller Situations-Seiten: /de/demenz-situationen/ (Daniel, 7. Dez 2026: „so viel starken SEO-Content wie möglich“).
// Jede Situations-Seite ist von hier mit einem Klick erreichbar; alle Situations-Seiten verlinken hierher (enrich-situation-schema.mjs).
// Quelle: content/situation-hub.de.json (Gruppen, Gruppe + Kurztext je Seite), Sätze aus content/ready-situations.de.json.
// Vorlage für Kopf und Fuß: de/ratgeber/index.html. Schreibt auch den Sitemap-Eintrag. Idempotent.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const origin = 'https://dementiacoachapp.com', hubPath = '/de/demenz-situationen/', url = origin + hubPath;
const hub = JSON.parse(read('content/situation-hub.de.json'));
const ready = JSON.parse(read('content/ready-situations.de.json'));
const byPath = new Map(ready.filter(e => !e.selfCare && !e.safetyOnly).map(e => [e.page.path, e]));
for (const p of Object.keys(hub.pages)) if (!byPath.has(p)) throw new Error(`Hub page without ready situation: ${p}`);
for (const p of byPath.keys()) if (!hub.pages[p]) throw new Error(`Situation page missing in hub: ${p}`);
const groups = new Map(hub.groups.map(g => [g.id, g]));
for (const [p, v] of Object.entries(hub.pages)) if (!groups.has(v.group)) throw new Error(`Unknown group ${v.group} for ${p}`);

const title = 'Demenz: Was sagen, wenn …? Alle Situationen';
const description = `${byPath.size} Alltagsmomente mit Demenz von A bis Z: Was die Person sagt, was dahinterstecken kann und ruhige Sätze, die Angehörigen helfen.`;
const sections = hub.groups.map(g => {
  const pages = Object.entries(hub.pages).filter(([, v]) => v.group === g.id)
    .map(([p, v]) => ({p, v, says: byPath.get(p).says})).sort((a, b) => a.v.label.localeCompare(b.v.label, 'de'));
  if (!pages.length) return '';
  return `        <section class="hub-group" aria-labelledby="g-${g.id}">
          <h2 id="g-${g.id}">${esc(g.title)}</h2>
          <ul class="hub-list">
${pages.map(({p, v, says}) => `            <li><a href="${p}"><strong>${esc(v.label)}</strong><span>„${esc(says.replace(/^[„"]|[“"]$/g, ''))}“</span></a></li>`).join('\n')}
          </ul>
        </section>`;
}).filter(Boolean).join('\n');
const list = {'@context': 'https://schema.org', '@type': 'CollectionPage', '@id': url, url, name: title, description, inLanguage: 'de',
  isPartOf: {'@type': 'WebSite', name: 'Demenz Coach', url: `${origin}/de/`},
  mainEntity: {'@type': 'ItemList', numberOfItems: byPath.size, itemListElement: hub.groups.flatMap(g => Object.entries(hub.pages).filter(([, v]) => v.group === g.id)).map(([p, v], n) => ({'@type': 'ListItem', position: n + 1, url: origin + p, name: v.label}))}};

let html = read('de/ratgeber/index.html');
const head = html.slice(0, html.indexOf('<link rel="sitemap"'));
const keepHead = html.slice(html.indexOf('<link rel="sitemap"'), html.indexOf('<script type="application/ld+json">'));
let top = head
  .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(description)}">`)
  .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)}">`)
  .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(description)}">`)
  .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`)
  .replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${esc(title)}">`)
  .replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${esc(description)}">`)
  .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)} | Demenz Coach</title>`)
  .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`)
  .replace(/\s*<link rel="alternate" hreflang="de" href="[^"]*">\s*<link rel="alternate" hreflang="en" href="[^"]*">\s*<link rel="alternate" hreflang="x-default" href="[^"]*">/,
    `\n  <link rel="alternate" hreflang="de" href="${url}">\n  <link rel="alternate" hreflang="x-default" href="${url}">`);
const style = `  <style>
    .hub-intro{max-width:640px;margin:0 auto}
    .hub-groups{max-width:640px;margin:0 auto;padding:0 16px 32px}
    .hub-group h2{font-size:1.35rem;margin:32px 0 12px}
    .hub-list{list-style:none;margin:0;padding:0;display:grid;gap:10px}
    .hub-list a{display:block;padding:14px 16px;border:1px solid #e3e1ea;border-radius:14px;background:#fff;color:inherit;text-decoration:none;font-size:1.08rem;line-height:1.4}
    .hub-list a:hover,.hub-list a:focus-visible{border-color:#6b5bd6}
    .hub-list strong{display:block;font-weight:650}
    .hub-list span{display:block;color:#5b5868;font-size:.98rem}
  </style>
`;
const bodyStart = html.indexOf('<body');
const headerEnd = html.indexOf('<main');
const footerStart = html.indexOf('<footer');
let header = html.slice(bodyStart, headerEnd)
  .replace(/data-page-slug="[^"]*"/, 'data-page-slug="demenz-situationen"')
  .replace(' aria-current="page"', '');
const main = `<main id="main" class="content-main">
    <section class="content-hero">
      <div class="container content-narrow hub-intro">
        <h1>Was sage ich, wenn …? Alle Situationen</h1>
        <p>Hier findest du ${byPath.size} Momente aus dem Alltag mit Demenz. Tippe auf den Satz, den du gerade hörst. Du bekommst ruhige Sätze zum Sagen und kleine nächste Schritte.</p>
      </div>
    </section>
    <section class="section">
      <div class="hub-groups">
${sections}
        <aside class="safety-note"><strong>Kein Ersatz für medizinische Beratung oder örtliche Notfallhilfe.</strong></aside>
      </div>
    </section>
  </main>

  `;
const out = top + keepHead + `<script type="application/ld+json">${JSON.stringify(list)}</script>\n` + style + '</head>\n' + header + main + html.slice(footerStart);
fs.writeFileSync(path.join(root, 'de/demenz-situationen/index.html'), out);

// Sitemap
let sitemap = read('sitemap.xml');
if (!sitemap.includes(`<loc>${url}</loc>`)) {
  sitemap = sitemap.replace('</urlset>', `  <url>\n    <loc>${url}</loc>\n    <lastmod>2026-12-07</lastmod>\n    <xhtml:link rel="alternate" hreflang="de" href="${url}"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${url}"/>\n  </url>\n</urlset>`);
  fs.writeFileSync(path.join(root, 'sitemap.xml'), sitemap);
}
console.log(JSON.stringify({pages: byPath.size, groups: hub.groups.length}));
