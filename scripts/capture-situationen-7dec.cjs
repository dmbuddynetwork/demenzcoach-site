// Rendert die feste Antwort der 30 neuen Situationen mit der echten App (wie scripts/export-ready-situations.cjs):
// /de/?situation=<key>&ziel=jetzt, ohne Einwilligung, ohne externe Anfragen, zweimal in frischem Kontext.
// Schreibt das Ergebnis als view in content/situationen-7dec.de.json. Danach build-situationen-7dec.mjs erneut ausführen.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const file = path.join(root, 'content/situationen-7dec.de.json');
const items = JSON.parse(fs.readFileSync(file, 'utf8'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  try {
    const rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (rel.split('/').some(s => s.startsWith('.'))) throw Error('hidden');
    let f = path.resolve(root, '.' + rel);
    if (!f.startsWith(root + path.sep)) throw Error('outside');
    if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!types[path.extname(f)]) throw Error('type');
    res.setHeader('Content-Type', types[path.extname(f)]); res.setHeader('Cache-Control', 'no-store');
    res.end(fs.readFileSync(f));
  } catch { res.writeHead(404); res.end(); }
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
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
          await context.route('**/*', route => { const u = new URL(route.request().url()); return u.origin === origin && !/^\/de\/(verkauf|schloss)/.test(u.pathname) ? route.continue() : route.abort(); });
          const page = await context.newPage(); page.setDefaultTimeout(15000);
          page.on('pageerror', e => errors.push(e.message));
          await page.goto(`${origin}/de/?situation=${item.key}&ziel=jetzt`, { waitUntil: 'networkidle' });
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
          captures.push(observed.html.split(origin).join('https://dementiacoachapp.com'));
        } finally { await context.close(); }
      }
      if (captures[0] !== captures[1]) { throw Error(`Nondeterministic DOM: ${item.key}`); }
      item.view = captures[0];
      console.log('captured', item.key, captures[0].length);
    }
    fs.writeFileSync(file, JSON.stringify(items, null, 1) + '\n');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; server.close(); });
