// Rendert die feste Antwort der weiteren Situations-Seiten mit der echten App auf der eigenen (leichten) Seite:
// /de/demenz-uebersetzer/<slug>.html, ohne Einwilligung, ohne externe Anfragen, zweimal in frischem Kontext.
// Dateien kommen direkt aus dem Arbeitsordner (Playwright route.fulfill), kein lokaler Server.
// Schreibt das Ergebnis als view in content/situationen-mehr.de.json. Danach build-situationen-mehr.mjs erneut ausführen.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const file = path.join(root, 'content/situationen-mehr.de.json');
const items = JSON.parse(fs.readFileSync(file, 'utf8'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const fileFor = pathname => {
  const rel = decodeURIComponent(pathname);
  if (rel.split('/').some(seg => seg.startsWith('.'))) return null;
  let f = path.resolve(root, '.' + rel);
  if (!f.startsWith(root + path.sep)) return null;
  try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch { return null; }
  return types[path.extname(f)] && fs.existsSync(f) ? f : null;
};
(async () => {
  const origin = 'https://dementiacoachapp.com';
  const browser = await chromium.launch({ headless: true });
  try {
    for (const item of items) {
      const captures = [];
      for (let n = 0; n < 2; n++) {
        const context = await browser.newContext({ viewport: { width: 1280, height: 1100 }, reducedMotion: 'reduce' });
        const errors = [];
        try {
          await context.addInitScript(() => {
            localStorage.setItem('demenzcoach.analyticsConsent.v1', 'denied');
            localStorage.setItem('demenzcoach.marketingConsent.v1', 'denied');
          });
          // Kauf-Block und Schloss-Test (de/verkauf.js) laden die Situations-Seiten nicht; sie gehören nicht ins statische HTML.
          await context.route('**/*', route => {
            const u = new URL(route.request().url()), f = u.origin === origin && !/^\/de\/(verkauf|schloss)/.test(u.pathname) ? fileFor(u.pathname) : null;
            return f ? route.fulfill({ status: 200, contentType: types[path.extname(f)], body: fs.readFileSync(f) }) : route.abort();
          });
          const page = await context.newPage(); page.setDefaultTimeout(15000);
          page.on('pageerror', e => errors.push(e.message));
          await page.goto(`${origin}/de/demenz-uebersetzer/${item.slug}.html`, { waitUntil: 'networkidle' });
          await page.locator('#translator-result:not([hidden])').waitFor();
          const observed = await page.evaluate(key => {
            const output = document.getElementById('translator-result');
            const clone = output.cloneNode(true); clone.querySelector('#translator-form')?.remove();
            const data = JSON.parse(document.getElementById('translator-data').textContent), entry = data.entries.find(e => e.key === key);
            const phrases = entry.phrases.map(p => window.DemenzTranslatorCore.personalize(p, { formal: false, callName: '', me: '', role: '' }, data.formal));
            return { html: clone.innerHTML, ok: phrases.every(p => output.textContent.includes(p)), input: document.getElementById('translator-input').value };
          }, item.key);
          if (errors.length) throw Error(`App errors ${item.key}: ${errors.join('; ')}`);
          if (!observed.ok || observed.input) throw Error(`Wrong public answer: ${item.key}`);
          const actual = new URL(page.url()).pathname;
          if (actual !== `/de/demenz-uebersetzer/${item.slug}.html`) throw Error(`Did not normalize to its path: ${item.key} -> ${actual}`);
          captures.push(observed.html);
        } finally { await context.close(); }
      }
      if (captures[0] !== captures[1]) { throw Error(`Nondeterministic DOM: ${item.key}`); }
      item.view = captures[0];
      console.log('captured', item.key, captures[0].length);
    }
    fs.writeFileSync(file, JSON.stringify(items, null, 1) + '\n');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
