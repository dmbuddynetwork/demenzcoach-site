#!/usr/bin/env node
// Baut die Ratgeber-Seiten aus content/seo-ratgeber.de.json (SEO-Plan 7. Dez 2026, Schritt 3).
// Idempotent: schreibt de/ratgeber/<slug>.html, ergänzt Sitemap, seo-campaigns.json und den
// Abschnitt zwischen den Markern im Ratgeber-Hub. Texte kommen 1:1 aus der JSON-Datei.
// „Demenzkranke“ steht nur in <title>/Description (Daniel 7. Dez), sichtbar bleibt „Mensch mit Demenz“.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const write = (file, text) => fs.writeFileSync(path.join(root, file), text);
const BASE = 'https://dementiacoachapp.com';
const data = JSON.parse(read('content/seo-ratgeber.de.json'));
const pages = data.pages;
const sources = data.sources;
const bySlug = new Map(pages.map((page) => [page.slug, page]));

const esc = (value) => String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const quote = (text) => `„${String(text).replace(/^[„"“]+|[“"”]+$/g, '').trim()}“`;
const monthNames = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const humanDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d}. ${monthNames[m - 1]} ${y}`; };

function situationLabel(slug) {
  const html = read(`de/demenz-uebersetzer/${slug}.html`);
  const match = /class="translator-said-bubble">([^<]*)</.exec(html);
  if (!match) throw new Error(`no bubble for ${slug}`);
  return match[1];
}

function related(page) {
  const same = pages.filter((other) => other.slug !== page.slug && other.group === page.group);
  const index = pages.indexOf(page);
  // Nachbarn in der Gruppe rotieren, damit jede Seite andere Links bekommt.
  const rotated = [...same.slice(index % Math.max(same.length, 1)), ...same.slice(0, index % Math.max(same.length, 1))];
  const picked = rotated.slice(0, 3);
  if (picked.length < 2) picked.push(...pages.filter((other) => other.slug !== page.slug && !picked.includes(other)).slice(0, 2 - picked.length));
  return picked;
}

function render(page) {
  const url = `${BASE}/de/ratgeber/${page.slug}.html`;
  const title = `${page.title_core} | Demenz Coach`;
  const citations = page.quellen.map((id) => sources[id][0]);
  const faqEntities = page.faq.map((item) => ({ '@type': 'Question', name: item.frage, acceptedAnswer: { '@type': 'Answer', text: item.antwort } }));
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Article', '@id': `${url}#content`, mainEntityOfPage: { '@id': `${url}#webpage` }, headline: page.h1, description: page.description,
        inLanguage: 'de', isAccessibleForFree: true, datePublished: data.date, dateModified: data.date,
        author: { '@id': `${BASE}/#organization` }, publisher: { '@id': `${BASE}/#organization` }, image: `${BASE}/assets/og-de.webp`, citation: citations },
      { '@type': 'WebPage', '@id': `${url}#webpage`, url, name: page.h1, description: page.description, inLanguage: 'de',
        isPartOf: { '@id': `${BASE}/#website` }, primaryImageOfPage: `${BASE}/assets/og-de.webp` },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Startseite', item: `${BASE}/de/` },
        { '@type': 'ListItem', position: 2, name: 'Ratgeber', item: `${BASE}/de/ratgeber/` },
        { '@type': 'ListItem', position: 3, name: page.breadcrumb, item: url }] },
      { '@type': 'FAQPage', '@id': `${url}#faq`, inLanguage: 'de', mainEntity: faqEntities },
      { '@type': 'Organization', '@id': `${BASE}/#organization`, name: 'Demenz Coach', url: `${BASE}/` },
      { '@type': 'WebSite', '@id': `${BASE}/#website`, url: `${BASE}/`, name: 'Demenz Coach', publisher: { '@id': `${BASE}/#organization` } }
    ]
  };
  const ct = page.campaign;
  const relatedLinks = related(page).map((other) => `<a class="related-guide-link" href="/de/ratgeber/${other.slug}.html" data-related-link="${other.slug}"><span>${esc(other.group)}</span><strong>${esc(other.breadcrumb)}</strong></a>`).join('\n');
  const situationLinks = page.situations.map((slug) => `<li><a class="text-link" data-related-link="situation-${slug}" href="/de/demenz-uebersetzer/${slug}.html">${situationLabel(slug)}</a></li>`).join('');
  const tool = `/de/demenz-uebersetzer/?situation=${page.key}`;
  return `<!doctype html>
<html lang="de">
<head>

  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${esc(page.description)}">
  <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
  <meta name="theme-color" content="#f7f7fc">
  <meta name="apple-itunes-app" content="app-id=6790763941">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Demenz Coach">
  <meta property="og:locale" content="de_DE">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(page.description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${BASE}/assets/og-de.webp">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(page.description)}">
  <meta name="twitter:image" content="${BASE}/assets/og-de.webp">
  <title>${esc(title)}</title>
  <link rel="canonical" href="${url}">
  <link rel="sitemap" type="application/xml" href="/sitemap.xml">
  <link rel="icon" type="image/png" sizes="192x192" href="/assets/favicon-192.png">
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="stylesheet" href="/lovable-home.css?v=20261108a">
  <link rel="stylesheet" href="/ratgeber/situations.css?v=20261207a">
  <script type="application/ld+json">${JSON.stringify(schema, null, 2).replace(/</g, '\\u003c')}</script>
</head>
<body data-page-type="seo-guide" data-page-language="de" data-page-slug="${page.slug}">
  <a class="skip-link" href="#main">Zum Inhalt springen</a>

  <header class="site-header">
    <div class="container nav-wrap">
      <a class="brand" href="/de/" aria-label="Demenz Coach">
        <img class="brand-logo" src="/assets/lovable-logo.jpg" width="44" height="44" alt="">
        <span>Demenz Coach</span>
      </a>
      <button class="menu-button" type="button" aria-expanded="false" aria-controls="site-nav">
        <span class="sr-only">Menü öffnen</span><span></span><span></span>
      </button>
      <nav id="site-nav" class="site-nav" aria-label="Hauptnavigation">
        <a href="/de/">Startseite</a>
        <a href="/de/demenz-uebersetzer/">Demenz-Übersetzer</a>
        <a href="/de/ratgeber/" aria-current="page">Ratgeber</a>
        <a href="/de/ratgeber/redaktion.html" >Redaktionelle Leitlinien</a>
        <a class="button button-small" href="https://apps.apple.com/app/apple-store/id6790763941?pt=120702089&amp;ct=seo_de_nav&amp;mt=8" data-store-link="seo-de-nav">App entdecken</a>
      </nav>
    </div>
  </header>
  <main id="main" class="content-main">
    <article class="seo-article">
      <div class="container content-narrow">
        <nav class="breadcrumbs" aria-label="Brotkrumennavigation"><a href="/de/">Startseite</a><span aria-hidden="true">›</span><a href="/de/ratgeber/">Ratgeber</a><span aria-hidden="true">›</span><span aria-current="page">${esc(page.breadcrumb)}</span></nav>
        <header class="article-header">
          <span class="eyebrow">Hilfe für Angehörige</span>
          <h1>${esc(page.h1)}</h1>
          <p class="article-lead">${esc(page.lead)}</p>
          <p class="article-meta">Stand: <time datetime="${data.date}">${humanDate(data.date)}</time> · <a href="/de/ratgeber/redaktion.html">Redaktionelle Leitlinien</a> · Anbieter: <a href="/impressum.html">Freyheits UG (haftungsbeschränkt) i. G.</a></p>
        </header>
        <section class="quick-answer" aria-labelledby="quick-answer-title"><h2 id="quick-answer-title">Kurzantwort</h2><p>${esc(page.kurzantwort)}</p></section>
        <aside class="safety-note"><strong>Allgemeine Kommunikationshilfe, keine medizinische Beratung.</strong><span>Bei unmittelbarer Gefahr ruf die 112. Plötzliche deutliche Veränderungen brauchen ärztliche Abklärung.</span></aside>
        <nav class="guide-contents" aria-label="Auf dieser Seite"><strong>Direkt zur passenden Hilfe</strong><a href="#warum">Warum passiert das?</a><a href="#formulierungen">Was kann ich sagen?</a><a href="#naechster-schritt">Was kann ich jetzt tun?</a><a href="#sicherheit">Wann brauche ich Hilfe?</a></nav>
        <div class="article-body">
          <section id="warum"><h2>${esc(page.warum_heading)}</h2><p>${esc(page.warum_intro)}</p><ul class="reason-list">${page.gruende.map((reason) => `<li><strong>${esc(reason.titel)}.</strong> ${esc(reason.text)}</li>`).join('')}</ul></section>
          <section id="formulierungen"><h2>Was kann ich sagen?</h2><p>Diese Sätze sind Angebote, keine festen Regeln. Passe sie an deinen Menschen an.</p><div class="phrase-list">${page.saetze.map((sentence) => `<p>${esc(quote(sentence))}</p>`).join('\n')}</div></section>
          <aside class="guide-inline-cta" aria-labelledby="guide-inline-title">
            <h2 id="guide-inline-title">Passt das nicht ganz zu eurer Situation?</h2>
            <p>Beschreibe in deinen Worten, was gerade passiert. Du bekommst passende Sätze. Die erste Antwort ist kostenlos.</p>
            <a class="button" href="${tool}" data-related-link="inline_translator">Eigene Situation beschreiben</a>
          </aside>
          <section id="naechster-schritt"><h2>Was kann ich jetzt tun?</h2><ol>${page.schritte.map((step) => `<li>${esc(step)}</li>`).join('\n')}</ol></section>
          <section id="vermeiden"><h2>Was sollte ich vermeiden?</h2><ul class="avoid-list">${page.vermeiden.map((item) => `<li><strong>Statt ${esc(quote(item.statt))}:</strong> ${esc(item.besser)}</li>`).join('')}</ul></section>
          <section id="sicherheit"><h2>Wann brauche ich Hilfe?</h2><p>${esc(page.sicherheit)}</p></section>
          <section id="haeufige-fragen" class="guide-faq"><h2>Häufige Fragen</h2>${page.faq.map((item) => `<h3>${esc(item.frage)}</h3><p>${esc(item.antwort)}</p>`).join('')}</section>
        </div>
        <section class="article-sources" aria-labelledby="sources-title"><h2 id="sources-title">Quellen und weiterführende Informationen</h2>${page.quellen.map((id) => `<p><a href="${sources[id][0]}" rel="noopener">${esc(sources[id][1])}</a></p>`).join('')}<p><small>Quellenbasierte Zusammenfassung mit eigenen Formulierungsbeispielen. Demenz Coach ist nicht mit den genannten Organisationen verbunden.</small></p></section>
        <section class="related-guides" aria-labelledby="related-guides-title"><span class="eyebrow">Weiterlesen</span><h2 id="related-guides-title">Das könnte ebenfalls helfen</h2><div class="related-guide-grid">${relatedLinks}</div><p><a class="text-link" href="/de/ratgeber/">Alle Demenz-Ratgeber ansehen →</a></p></section>
        <section class="related-guides" aria-labelledby="tool-link-title"><h2 id="tool-link-title">Für den nächsten Moment</h2><ul class="guide-situation-links">${situationLinks}</ul><p><a class="text-link" data-related-link="passende-situation" href="${tool}">Eigene Worte für diese Situation finden →</a></p></section>
  <aside class="guide-plan-cta" aria-labelledby="guide-plan-title">
    <h2 id="guide-plan-title">${esc(page.plan_title)}</h2>
    <p>${esc(page.plan_text)}</p>
    <a class="button" href="/start/?src=ratgeber&amp;m=${page.key}" data-related-link="plan_ratgeber">Meinen Plan zusammenstellen</a>
    <p class="guide-plan-note">Du kannst hier auch einfach weiterlesen. Der Ratgeber und die Situationshilfe bleiben frei zugänglich.</p>
  </aside>

        <aside class="article-cta"><div><span class="eyebrow">Optional: Demenz Coach</span><h2>Weitere Worte für deinen Alltag</h2><p>Die App bietet mögliche Formulierungen. Prüfe selbst, was zur Situation passt.</p></div><a class="button" href="https://apps.apple.com/app/apple-store/id6790763941?pt=120702089&amp;ct=${ct}&amp;mt=8" data-store-link="${ct}">App im App Store ansehen</a></aside>
      </div>
    </article>
  </main>

  <footer class="site-footer">
    <div class="container footer-grid">
      <a class="brand" href="/de/"><img class="brand-logo" src="/assets/lovable-logo.jpg" width="44" height="44" alt=""><span>Demenz Coach</span></a>
      <p>Allgemeine Hinweise ohne Gewähr. Kein Ersatz für medizinische Beratung oder örtliche Notfallhilfe.</p>
      <nav aria-label="Support">
        <a href="/de/ratgeber/">Alle Ratgeber</a> <a href="/de/weihnachten-mit-demenz/">Weihnachten mit Demenz</a>
        <a href="/de/ratgeber/redaktion.html">Redaktionelle Leitlinien</a>
        <a href="/support.html">Support</a>
        <a href="/datenschutz.html">Datenschutz</a>
        <a href="/nutzungsbedingungen.html">Nutzungsbedingungen</a>
        <a href="/impressum.html">Impressum</a>
        <a href="/abo/kuendigen.html">Verträge hier kündigen</a>
      </nav>
    </div>
  </footer>
  <script>window.demenzCoachSiteLocale={
  "menuOpen": "Menü öffnen",
  "menuClose": "Menü schließen",
  "privacyURL": "../datenschutz.html"
};</script>
  <script src="/lovable-home.js?v=20261108a"></script>
</body>
</html>
`;
}

for (const page of pages) write(`de/ratgeber/${page.slug}.html`, render(page));

// Sitemap: neue Einträge nach dem letzten bestehenden de/ratgeber-Eintrag.
let sitemap = read('sitemap.xml');
const missing = pages.filter((page) => !sitemap.includes(`<loc>${BASE}/de/ratgeber/${page.slug}.html</loc>`));
if (missing.length) {
  const anchor = `<loc>${BASE}/de/ratgeber/demenz-nachts-zur-arbeit.html</loc>`;
  const at = sitemap.indexOf('</url>', sitemap.indexOf(anchor)) + '</url>'.length;
  const block = missing.map((page) => `\n  <url>\n    <loc>${BASE}/de/ratgeber/${page.slug}.html</loc>\n    <lastmod>${data.date}</lastmod>\n  </url>`).join('');
  sitemap = sitemap.slice(0, at) + block + sitemap.slice(at);
  write('sitemap.xml', sitemap);
}

// Kampagnen-Token für App-Store-Links.
const campaigns = JSON.parse(read('seo-campaigns.json'));
for (const page of pages) {
  if (campaigns.campaigns.some((campaign) => campaign.page_slug === page.slug)) continue;
  campaigns.campaigns.push({ language: 'de', page_slug: page.slug, page_url: `${BASE}/de/ratgeber/${page.slug}.html`, campaign_token: page.campaign });
}
write('seo-campaigns.json', `${JSON.stringify(campaigns, null, 2)}\n`);

// Ratgeber-Hub: Abschnitt pro Gruppe zwischen Markern.
const groups = [...new Set(pages.map((page) => page.group))];
const hubBlock = `<!-- seo-ratgeber:start -->\n${groups.map((group, index) => `        <section class="topic-cluster" aria-labelledby="seo-cluster-${index}-title"><header class="topic-cluster-header"><span class="eyebrow">Alltagssituationen</span><h2 id="seo-cluster-${index}-title">${esc(group)}</h2></header><ul class="guide-situation-links">${pages.filter((page) => page.group === group).map((page) => `<li><a class="text-link" href="/de/ratgeber/${page.slug}.html" data-content-link="${page.slug}">${esc(page.breadcrumb)}</a></li>`).join('')}</ul></section>`).join('\n')}\n        <!-- seo-ratgeber:end -->`;
let hub = read('de/ratgeber/index.html');
if (hub.includes('<!-- seo-ratgeber:start -->')) {
  hub = hub.replace(/<!-- seo-ratgeber:start -->[\s\S]*?<!-- seo-ratgeber:end -->/, hubBlock);
} else {
  const anchor = '        <section class="topic-cluster" aria-labelledby="safety-cluster-title">';
  if (!hub.includes(anchor)) throw new Error('hub anchor missing');
  hub = hub.replace(anchor, `        ${hubBlock}\n${anchor}`);
}
write('de/ratgeber/index.html', hub);
console.log(`${pages.length} Ratgeber-Seiten gebaut, ${missing.length} neu in der Sitemap.`);
