// Situations-Seiten für die echte Google-Suche (Daniel 7. Dez 2026: „Optimiere sie mehr für SEO“, Karte „Alle 74 Seiten“).
// Quelle content/situation-seo.de.json je Seite: searchPhrase, title, description, intro, faq (3), related (3).
// Schreibt Titel, Beschreibung, OG/Twitter, WebPage-Schema und eine kurze sichtbare Einleitung über der Antwort.
// Die Antwort (#translator-result) bleibt unverändert. Fragen + ähnliche Situationen schreibt enrich-situation-schema.mjs.
// Idempotent.
import fs from 'node:fs';
import path from 'node:path';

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
console.log(JSON.stringify({pages: Object.keys(seo).length, changed}));
