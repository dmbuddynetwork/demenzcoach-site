// Ratgeber-Seiten im Design der Web-App (einfach.css, App-Kopf und -Fuß), nicht mehr in der alten Ratgeber-Vorlage.
// Daniel 8. Dez 2026: Search-Console-Plan Schritt 1 (Medizin raus, Seiten vertiefen) und „das ist doch nicht unser Design“.
// Quelle: content/ratgeber-app.de.json. Schreibt de/ratgeber/<slug>.html und de/ratgeber/index.html. Idempotent.
// Inhalt streng nicht medizinisch: einziger Sicherheitssatz kommt aus SAFETY unten.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const write = (rel, s) => fs.writeFileSync(path.join(root, rel), s);
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const origin = 'https://dementiacoachapp.com';
const pages = JSON.parse(read('content/ratgeber-app.de.json'));
const fontScript = read('de/meine-saetze/index.html').match(/<script>\(function\(\)\{var d=document\.documentElement[\s\S]*?<\/script>/)[0];
const CSS = '/de/ratgeber/ratgeber-app.css?v=20261208a';
const SAFETY = 'Bei Gefahr: Notruf 112. Plötzliche starke Veränderungen ärztlich abklären lassen.';
const PROVIDER = 'Anbieter: <a href="/impressum.html">Freyheits UG (haftungsbeschränkt) i. G.</a>';
const quote = s => /^[„"]/.test(s.trim()) ? s.trim() : `„${s.trim()}“`;
// Satz mit Einleitung („Wenn …: „…“) nicht doppelt in Anführungszeichen setzen.
const phrase = s => /[„"]/.test(s) ? esc(s) : esc(quote(s));
const dateDe = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d}. ${['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'][m - 1]} ${y}`; };

function head({title, description, url, alternates, ld, type = 'article'}) {
  return `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
  <meta name="theme-color" content="#f6f5f2">
  <meta name="apple-itunes-app" content="app-id=6790763941">
  <link rel="canonical" href="${url}">
${alternates.map(a => `  <link rel="alternate" hreflang="${a.lang}" href="${a.href}">`).join('\n')}
  <meta property="og:type" content="${type}">
  <meta property="og:site_name" content="Demenz Coach">
  <meta property="og:locale" content="de_DE">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${origin}/assets/og-de.webp">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${origin}/assets/og-de.webp">
  <link rel="sitemap" type="application/xml" href="/sitemap.xml">
  <link rel="icon" type="image/png" sizes="192x192" href="/assets/favicon-192.png">
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="stylesheet" href="/translator.css">
  <link rel="stylesheet" href="/einfach.css">
  <link rel="stylesheet" href="/de/homepage.css">
  <link rel="stylesheet" href="${CSS}">
  ${fontScript}
  <script type="application/ld+json">${JSON.stringify(ld, null, 1)}</script>
</head>
`;
}

const header = `  <a class="skip-link" href="#main">Zum Inhalt springen</a>
  <header class="e-header">
    <div class="e-wrap">
      <a class="e-brand" href="/de/" aria-label="Demenz Coach App Startseite"><img src="/assets/lovable-logo.jpg" width="40" height="40" alt=""><span>Demenz Coach App</span></a>
      <nav aria-label="Hauptnavigation"><button type="button" class="e-font-toggle" data-font-toggle aria-pressed="false" aria-label="Schrift größer" title="Schrift größer">Schrift größer</button><a href="/de/">Zur Alltagshilfe</a></nav>
    </div>
  </header>
`;
const footer = `  <footer class="e-footer">
    <div class="e-wrap">
      <nav aria-label="Weitere Seiten">
        <a href="/de/demenz-situationen/">Alle Situationen</a>
        <a href="/de/ratgeber/">Alle Ratgeber</a>
        <a href="/de/app/">Demenz Coach App</a>
        <a href="/de/weihnachten-mit-demenz/">Weihnachten mit Demenz</a>
        <a href="/de/ratgeber/redaktion.html">Redaktionelle Leitlinien</a>
        <a href="/support.html">Support</a>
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

const org = {'@type': 'Organization', '@id': `${origin}/#organization`, name: 'Demenz Coach', url: `${origin}/`};
const site = {'@type': 'WebSite', '@id': `${origin}/#website`, url: `${origin}/`, name: 'Demenz Coach', publisher: {'@id': `${origin}/#organization`}};

function guidePage(p) {
  const url = `${origin}/de/ratgeber/${p.slug}.html`;
  const title = `${p.title_core} | Demenz Coach`;
  const tool = p.situation ? `/de/demenz-uebersetzer/?situation=${encodeURIComponent(p.situation)}` : '/de/';
  const alternates = [{lang: 'de', href: url}, ...(p.alternateEn ? [{lang: 'en', href: p.alternateEn}] : []), {lang: 'x-default', href: url}];
  const ld = {'@context': 'https://schema.org', '@graph': [
    {'@type': 'Article', '@id': `${url}#content`, mainEntityOfPage: {'@id': `${url}#webpage`}, headline: p.h1, description: p.description, inLanguage: 'de', isAccessibleForFree: true,
      datePublished: p.published, dateModified: p.modified, author: {'@id': `${origin}/#organization`}, publisher: {'@id': `${origin}/#organization`}, image: `${origin}/assets/og-de.webp`, citation: p.sources.map(s => s.href)},
    {'@type': 'WebPage', '@id': `${url}#webpage`, url, name: p.h1, description: p.description, inLanguage: 'de', isPartOf: {'@id': `${origin}/#website`}, primaryImageOfPage: `${origin}/assets/og-de.webp`},
    {'@type': 'BreadcrumbList', itemListElement: [
      {'@type': 'ListItem', position: 1, name: 'Startseite', item: `${origin}/de/`},
      {'@type': 'ListItem', position: 2, name: 'Ratgeber', item: `${origin}/de/ratgeber/`},
      {'@type': 'ListItem', position: 3, name: p.crumb, item: url}]},
    {'@type': 'FAQPage', '@id': `${url}#faq`, mainEntity: p.faq.map(f => ({'@type': 'Question', name: f.frage, acceptedAnswer: {'@type': 'Answer', text: f.antwort}}))},
    org, site]};
  const main = `  <main id="main" class="e-wrap rg-main">
    <article class="rg-article">
      <nav class="rg-crumbs" aria-label="Brotkrumennavigation"><a href="/de/">Startseite</a> › <a href="/de/ratgeber/">Ratgeber</a> › <span aria-current="page">${esc(p.crumb)}</span></nav>
      <h1>${esc(p.h1)}</h1>
      <p class="rg-lead">${esc(p.lead)}</p>
      <p class="rg-meta">Stand: <time datetime="${p.modified}">${dateDe(p.modified)}</time> · <a href="/de/ratgeber/redaktion.html">Redaktionelle Leitlinien</a> · ${PROVIDER}</p>
      <section class="rg-quick" aria-labelledby="quick-answer-title"><h2 id="quick-answer-title">Kurzantwort</h2><p>${esc(p.kurzantwort)}</p></section>
      <nav class="rg-jump" aria-label="Auf dieser Seite"><a href="#formulierungen">Was kann ich sagen?</a><a href="#naechster-schritt">Was kann ich jetzt tun?</a><a href="#sicherheit">Wann brauche ich Hilfe?</a></nav>
      <section class="rg-sec"><h2>${esc(p.warum_heading)}</h2>
${p.warum.map(w => `        <div class="rg-reason"><h3>${esc(w.titel)}</h3><p>${esc(w.text)}</p></div>`).join('\n')}
      </section>
      <section class="rg-sec" id="formulierungen"><h2>Was kann ich sagen?</h2>
        <p>Such dir einen Satz aus, der zu euch passt. Sag ihn ruhig und warte die Antwort ab.</p>
        <ul class="rg-phrases">
${p.saetze.map(s => `          <li>${phrase(s)}</li>`).join('\n')}
        </ul>
        <details class="rg-sie"><summary>Dieselben Sätze in Sie-Form</summary><ul class="rg-phrases">
${p.saetze_sie.map(s => `          <li>${phrase(s)}</li>`).join('\n')}
        </ul></details>
      </section>
      <section class="rg-sec"><h2>So kann das klingen</h2>
        <div class="rg-dialog">
${p.beispiel.map(b => /^\(.*\)$/.test(b.text.trim()) ? `          <p class="rg-note">${esc(b.text.trim().slice(1, -1))}</p>` : `          <p class="rg-line ${b.sprecher === 'Du' ? 'rg-du' : 'rg-person'}"><span>${b.sprecher === 'Du' ? 'Du' : 'Die Person'}</span>${esc(quote(b.text))}</p>`).join('\n')}
        </div>
      </section>
      <aside class="rg-cta" aria-labelledby="guide-inline-title">
        <h2 id="guide-inline-title">Passt das nicht ganz zu eurer Situation?</h2>
        <p>Beschreibe in deinen Worten, was gerade passiert. Du bekommst passende Sätze. Die erste Antwort ist kostenlos.</p>
        <a class="rg-button" href="${tool}" data-related-link="inline_translator">Eigene Situation beschreiben</a>
      </aside>
      <section class="rg-sec" id="naechster-schritt"><h2>Was kann ich jetzt tun?</h2>
        <ol class="rg-steps">
${p.schritte.map(s => `          <li>${esc(s)}</li>`).join('\n')}
        </ol>
      </section>
      <section class="rg-sec"><h2>Wenn es nicht klappt</h2>
        <ul class="rg-list">
${p.wenn_nicht.map(s => `          <li>${esc(s)}</li>`).join('\n')}
        </ul>
      </section>
      <section class="rg-sec"><h2>Was sollte ich vermeiden?</h2>
${p.vermeiden.map(v => `        <div class="rg-avoid"><p class="rg-statt"><span>Lieber nicht:</span> ${esc(quote(v.statt))}</p><p>${esc(v.besser)}</p></div>`).join('\n')}
      </section>
      <section class="rg-sec"><h2>Und du?</h2><p>${esc(p.fuer_dich)}</p></section>
      <section class="rg-sec rg-safety" id="sicherheit"><h2>Wann brauche ich Hilfe?</h2>
        <p><strong>${SAFETY}</strong></p>
        <p>Für Entlastung im Alltag berät dich der Pflegestützpunkt in deiner Nähe oder deine Pflegekasse.</p>
      </section>
      <section class="rg-sec" aria-labelledby="faq-title"><h2 id="faq-title">Häufige Fragen</h2>
${p.faq.map(f => `        <details class="rg-faq"><summary>${esc(f.frage)}</summary><p>${esc(f.antwort)}</p></details>`).join('\n')}
      </section>
      <section class="rg-sec" aria-labelledby="tool-link-title"><h2 id="tool-link-title">Für den nächsten Moment</h2>
        <ul class="rg-links">
${p.situationLinks.map(l => `          <li><a data-related-link="situation-${esc(l.href.split('/').pop().replace('.html', ''))}" href="${esc(l.href)}">${esc(l.label)}</a></li>`).join('\n')}
          <li><a data-related-link="passende-situation" href="${tool}">Eigene Situation ausprobieren</a></li>
          <li><a data-related-link="alle-situationen" href="/de/demenz-situationen/">Alle Situationen von A bis Z</a></li>
        </ul>
      </section>
      <aside class="rg-plan" aria-labelledby="guide-plan-title">
        <h2 id="guide-plan-title">${esc(p.planTitle)}</h2>
        <p>Satzideen für euren Alltag. Beantworte dafür ein paar Fragen zu eurer Lage.</p>
        <a class="rg-button" href="/start/?src=ratgeber&amp;m=${esc(p.start || 'ratgeber')}" data-related-link="plan_ratgeber">Meinen Plan zusammenstellen</a>
        <p class="rg-small">Du kannst hier auch einfach weiterlesen. Der Ratgeber bleibt frei zugänglich.</p>
      </aside>
      <section class="rg-sec article-sources" aria-labelledby="sources-title"><h2 id="sources-title">Quelle und weiterführende Informationen</h2>
${p.sources.map(s => `        <p><a href="${esc(s.href)}" rel="noopener">${esc(s.label)}</a></p>`).join('\n')}
        <p class="rg-small">Quellenbasierte Zusammenfassung mit eigenen Formulierungsbeispielen. Demenz Coach ist nicht mit der genannten Organisation verbunden.</p>
      </section>
      <section class="rg-sec" aria-labelledby="related-guides-title"><h2 id="related-guides-title">Das könnte ebenfalls helfen</h2>
        <ul class="rg-links">
${p.guides.map(g => `          <li><a data-related-link="${esc(g.href.split('/').pop().replace('.html', ''))}" href="${esc(g.href)}">${esc(g.label)}</a></li>`).join('\n')}
          <li><a href="/de/ratgeber/">Alle Ratgeber ansehen</a></li>
        </ul>
      </section>
      <aside class="rg-app article-cta"><h2>Weitere Worte für deinen Alltag</h2><p>Die App bietet mögliche Formulierungen. Prüfe selbst, was zur Situation passt.</p><a class="rg-button rg-button-light" href="https://apps.apple.com/app/apple-store/id6790763941?pt=120702089&amp;ct=${esc(p.storeCt)}&amp;mt=8" data-store-link="${esc(p.storeCt)}">App im App Store ansehen</a></aside>
    </article>
  </main>
`;
  return head({title, description: p.description, url, alternates, ld}) +
    `<body class="einfach homepage-v2 rg-page" data-page-type="seo-guide" data-page-language="de" data-page-slug="${p.slug}">\n` + header + main + footer;
}

for (const p of pages) write(`de/ratgeber/${p.slug}.html`, guidePage(p));

// Übersicht /de/ratgeber/
const extra = [
  {href: '/de/ratgeber/demenz-nach-hause-was-sagen.html', label: 'Wenn jemand nach Hause will', text: 'Was „Ich will nach Hause“ meinen kann und welche Sätze die Sehnsucht aufgreifen.'},
  {href: '/de/ratgeber/pflegende-angehoerige-ueberfordert.html', label: 'Wenn dir alles zu viel wird', text: 'Was dir jetzt hilft und wie du um Hilfe bittest.'},
];
const cards = [...pages.map(p => ({href: `/de/ratgeber/${p.slug}.html`, label: p.crumb, text: p.kurzantwort.split(/(?<=[.!?“])\s/)[0]})), ...extra];
const iurl = `${origin}/de/ratgeber/`;
const ititle = 'Demenz-Ratgeber für Angehörige: Was sagen, was tun? | Demenz Coach';
const idesc = 'Ratgeber für Angehörige von Menschen mit Demenz: ruhige Sätze für schwierige Momente, nächste Schritte und Entlastung für dich. Ohne Medizin, ohne Fachsprache.';
const ild = {'@context': 'https://schema.org', '@graph': [
  {'@type': 'CollectionPage', '@id': iurl, url: iurl, name: 'Demenz-Ratgeber für Angehörige', description: idesc, inLanguage: 'de', isPartOf: {'@id': `${origin}/#website`},
    mainEntity: {'@type': 'ItemList', numberOfItems: cards.length, itemListElement: cards.map((c, n) => ({'@type': 'ListItem', position: n + 1, url: origin + c.href, name: c.label}))}},
  org, site]};
const index = head({title: ititle, description: idesc, url: iurl, alternates: [{lang: 'de', href: iurl}, {lang: 'en', href: `${origin}/guides/`}, {lang: 'x-default', href: iurl}], ld: ild, type: 'website'}) +
  `<body class="einfach homepage-v2 rg-page" data-page-type="seo-hub" data-page-language="de" data-page-slug="ratgeber">\n` + header + `  <main id="main" class="e-wrap rg-main">
    <h1>Ratgeber für Angehörige</h1>
    <p class="rg-lead">Ruhige Sätze für schwierige Momente mit Demenz. Dazu kleine nächste Schritte und Entlastung für dich.</p>
    <ul class="rg-cards">
${cards.map(c => `      <li><a href="${c.href}" data-content-link="${c.href.split('/').pop().replace('.html', '')}"><strong>${esc(c.label)}</strong><span>${esc(c.text)}</span></a></li>`).join('\n')}
    </ul>
    <aside class="rg-cta"><h2>143 Situationen von A bis Z</h2><p>Was sage ich, wenn …? Tippe auf den Satz, den du gerade hörst.</p><a class="rg-button" href="/de/demenz-situationen/">Alle Situationen ansehen</a></aside>
    <p class="rg-small"><a href="/de/ratgeber/redaktion.html">Redaktionelle Leitlinien</a> · ${PROVIDER}</p>
  </main>
` + footer;
write('de/ratgeber/index.html', index);
console.log(JSON.stringify({guides: pages.length, index: cards.length}));

// Titel, Schema-Datum, Stand-Zeile (scripts/page-meta.mjs, 9. Dez 2026).
import {execFileSync as runPageMeta} from 'node:child_process';
runPageMeta(process.execPath, [path.join(root, 'scripts/page-meta.mjs'), root], {stdio: 'inherit'});
