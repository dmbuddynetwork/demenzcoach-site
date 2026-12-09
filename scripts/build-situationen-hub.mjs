// Übersicht aller Situations-Seiten: /de/demenz-situationen/ (Daniel, 7. Dez 2026: „so viel starken SEO-Content wie möglich“).
// Jede Situations-Seite ist von hier mit einem Klick erreichbar; alle Situations-Seiten verlinken hierher (enrich-situation-schema.mjs).
// Quelle: content/situation-hub.de.json (Gruppen, Gruppe + Kurztext je Seite), Sätze aus content/ready-situations.de.json.
// Kopf und Fuß: Design der Web-App (einfach.css), wie de/meine-saetze/. Schreibt auch den Sitemap-Eintrag. Idempotent.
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
${pages.map(({p, v, says}) => `            <li><a href="${p}"><span class="hub-t"><strong>${esc(v.label)}</strong><span class="hub-s">„${esc(says.replace(/^[„"]|[“"]$/g, ''))}“</span></span></a></li>`).join('\n')}
          </ul>
        </section>`;
}).filter(Boolean).join('\n');
const list = {'@context': 'https://schema.org', '@type': 'CollectionPage', '@id': url, url, name: title, description, inLanguage: 'de',
  isPartOf: {'@type': 'WebSite', name: 'Demenz Coach', url: `${origin}/de/`},
  mainEntity: {'@type': 'ItemList', numberOfItems: byPath.size, itemListElement: hub.groups.flatMap(g => Object.entries(hub.pages).filter(([, v]) => v.group === g.id)).map(([p, v], n) => ({'@type': 'ListItem', position: n + 1, url: origin + p, name: v.label}))}};

// Design der Web-App (einfach.css, e-header, e-footer) wie /de/ und die Situations-Seiten (Daniel 8. Dez: „das ist doch nicht unser Design“).
const fontScript = read('de/meine-saetze/index.html').match(/<script>\(function\(\)\{var d=document\.documentElement[\s\S]*?<\/script>/)[0];
const ogImage = `${origin}/assets/og-de.webp`;
const style = `  <style>
    body.einfach .hub-main{padding-top:24px;padding-bottom:40px}
    body.einfach .hub-main h1{font-size:var(--e-title);line-height:1.2;margin:8px 0 12px;color:var(--e-text)}
    body.einfach .hub-intro{font-size:var(--e-size);color:var(--e-muted);line-height:1.5;margin:0 0 8px}
    body.einfach .hub-main ul{list-style:none;margin:0;padding:0}
    body.einfach .hub-main li{margin:0;padding:0}
    body.einfach .hub-main a{text-decoration:none}
    body.einfach .hub-jump{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 6px}
    body.einfach .hub-jump a{display:inline-block;padding:8px 14px;border-radius:999px;background:var(--e-lav);color:var(--e-lav-text);font-size:var(--e-small);font-weight:600;line-height:1.2}
    body.einfach .hub-group h2{font-size:1.375rem;line-height:1.3;margin:32px 0 12px;color:var(--e-text);scroll-margin-top:80px}
    body.einfach .hub-list{display:grid;gap:10px}
    body.einfach .hub-list a{display:flex;align-items:center;gap:12px;padding:14px 16px;border:1px solid var(--e-line);border-radius:var(--e-radius);background:var(--e-card);color:var(--e-text);line-height:1.4}
    body.einfach .hub-list a::after{content:"›";margin-left:auto;font-size:1.5rem;line-height:1;color:var(--e-purple)}
    body.einfach .hub-list a:hover,body.einfach .hub-list a:focus-visible{border-color:var(--e-purple)}
    body.einfach .hub-t{display:block;min-width:0}
    body.einfach .hub-t strong{display:block;font-weight:650;font-size:var(--e-size)}
    body.einfach .hub-s{display:block;color:var(--e-muted);font-size:var(--e-small);margin-top:2px}
    body.einfach .hub-cta{margin:36px 0 0;padding:20px;border-radius:var(--e-radius);background:var(--e-lav);color:var(--e-lav-text)}
    body.einfach .hub-cta p{margin:0 0 12px;font-size:var(--e-size)}
    body.einfach .hub-cta a{display:inline-block;padding:12px 20px;border-radius:999px;background:var(--e-purple);color:#fff;font-weight:650}
    body.einfach .hub-safety{margin:24px 0 0;color:var(--e-muted);font-size:var(--e-small)}
  </style>
`;
const jump = hub.groups.filter(g => Object.values(hub.pages).some(v => v.group === g.id))
  .map(g => `<li><a href="#g-${g.id}">${esc(g.short || g.title)}</a></li>`).join('');
const out = `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} | Demenz Coach</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index,follow,max-image-preview:large">
  <meta name="theme-color" content="#f6f5f2">
  <link rel="canonical" href="${url}">
  <link rel="alternate" hreflang="de" href="${url}">
  <link rel="alternate" hreflang="x-default" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Demenz Coach">
  <meta property="og:locale" content="de_DE">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${ogImage}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${ogImage}">
  <link rel="sitemap" type="application/xml" href="/sitemap.xml">
  <link rel="icon" type="image/png" sizes="192x192" href="/assets/favicon-192.png">
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="stylesheet" href="/translator.css">
  <link rel="stylesheet" href="/einfach.css">
  <link rel="stylesheet" href="/de/homepage.css">
  ${fontScript}
  <script type="application/ld+json">${JSON.stringify(list)}</script>
${style}</head>
<body class="einfach homepage-v2 hub-page" data-page-slug="demenz-situationen">
  <a class="skip-link" href="#main">Zum Inhalt springen</a>
  <header class="e-header">
    <div class="e-wrap">
      <a class="e-brand" href="/de/" aria-label="Demenz Coach App Startseite"><img src="/assets/lovable-logo.jpg" width="40" height="40" alt=""><span>Demenz Coach App</span></a>
      <nav aria-label="Hauptnavigation"><button type="button" class="e-font-toggle" data-font-toggle aria-pressed="false" aria-label="Schrift größer" title="Schrift größer">Schrift größer</button><a href="/de/">Zur Alltagshilfe</a></nav>
    </div>
  </header>
  <main id="main" class="e-wrap hub-main">
    <h1>Was sage ich, wenn …?</h1>
    <p class="hub-intro">${byPath.size} Momente aus dem Alltag mit Demenz. Tippe auf den Satz, den du gerade hörst. Du bekommst ruhige Sätze zum Sagen und kleine nächste Schritte.</p>
${sections}
    <aside class="hub-cta"><p>Dein Satz ist nicht dabei? Schreib ihn in deinen Worten. Du bekommst passende Antworten.</p><a href="/de/">Eigene Situation beschreiben</a></aside>
    <p class="hub-safety">Kein Medizinprodukt. Bei Gefahr: Notruf 112.</p>
  </main>
  <footer class="e-footer">
    <div class="e-wrap">
      <nav aria-label="Weitere Seiten">
        <a href="/de/demenz-situationen/">Alle Situationen</a>
        <a href="/de/ratgeber/">Ratgeber</a>
        <a href="/de/app/">Demenz Coach App</a>
        <a href="/de/weihnachten-mit-demenz/">Weihnachten mit Demenz</a>
        <a href="/impressum.html">Impressum</a>
        <a href="/abo/kuendigen.html">Verträge hier kündigen</a>
        <a href="/datenschutz.html">Datenschutz</a>
        <a href="/nutzungsbedingungen.html">Nutzungsbedingungen</a>
      </nav>
      <p>Allgemeine Hinweise ohne Gewähr, kein Ersatz für ärztlichen Rat. Kein Medizinprodukt. Bei Gefahr: Notruf 112.</p>
    </div>
  </footer>
  <script>window.demenzCoachSiteLocale={"menuOpen":"Menü öffnen","menuClose":"Menü schließen","privacyURL":"/datenschutz.html"};</script>
  <script src="/lovable-home.js?v=20261108a"></script>
</body>
</html>
`;
fs.writeFileSync(path.join(root, 'de/demenz-situationen/index.html'), out);

// Sitemap
let sitemap = read('sitemap.xml');
if (!sitemap.includes(`<loc>${url}</loc>`)) {
  sitemap = sitemap.replace('</urlset>', `  <url>\n    <loc>${url}</loc>\n    <lastmod>2026-12-07</lastmod>\n    <xhtml:link rel="alternate" hreflang="de" href="${url}"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${url}"/>\n  </url>\n</urlset>`);
  fs.writeFileSync(path.join(root, 'sitemap.xml'), sitemap);
}
console.log(JSON.stringify({pages: byPath.size, groups: hub.groups.length}));

// Titel, Schema-Datum, Stand-Zeile (scripts/page-meta.mjs, 9. Dez 2026).
import {execFileSync as runPageMeta} from 'node:child_process';
runPageMeta(process.execPath, [path.join(root, 'scripts/page-meta.mjs'), root], {stdio: 'inherit'});
