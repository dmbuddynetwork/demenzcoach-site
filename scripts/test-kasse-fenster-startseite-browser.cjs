// Test 28. Nov 2026: Auf /de/ und /en/ (Verkaufs-Startseite) lag das Kassen-Fenster ungestaltet am Seitenende. Beim Kauf-Tipp
// sprang die Seite dorthin, Ladeanzeige und Fehlermeldung waren nicht zu sehen. Dieser Test prüft Handy und Desktop:
// Fenster liegt über der Seite, Seite springt nicht, Fehler mit „Erneut versuchen“ ist sichtbar und wird gezählt.
// Nur Test-Daten: Firebase, Stripe und Server sind Attrappen. Keine echten Konten oder Zahlungen.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const auth = `const user={uid:'u1',email:null,emailVerified:false,isAnonymous:true,getIdToken:async()=>'tok'};
const auth={currentUser:user};export const getAuth=()=>auth;export const getRedirectResult=async()=>null;export const signInAnonymously=async()=>({user});
export const onAuthStateChanged=(a,cb)=>{setTimeout(()=>cb(a.currentUser),0);return()=>{}};export const onIdTokenChanged=onAuthStateChanged;
export const setPersistence=async()=>{};export const browserLocalPersistence={};export const indexedDBLocalPersistence={};export const initializeAuth=()=>auth;`;
const server = http.createServer((req, res) => { try {
  let n = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); if (n.endsWith('/')) n += 'index.html';
  const f = path.resolve(root, '.' + n); if (!f.startsWith(root + path.sep)) throw Error();
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
} catch { res.writeHead(404); res.end(); } });
const shots = process.env.SHOTS || '';
if (shots) fs.mkdirSync(shots, { recursive: true });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const results = [];
  const devices = { handy: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, handy360: { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }, desktop: { viewport: { width: 1366, height: 860 } } };
  try {
    for (const [lang, buyLabel, errorText] of [['de', /7 Tage kostenlos testen/, /Zahlung (konnte nicht geladen werden|kann gerade nicht starten)/], ['en', /Try 7 days free/, /payment (could not load|cannot start)/i]]) {
      for (const [name, device] of Object.entries(devices)) {
        const context = await browser.newContext(device);
        const page = await context.newPage();
        const faults = [], pageErrors = [];
        page.on('pageerror', e => pageErrors.push(String(e)));
        await context.route('**/*', async route => {
          const req = route.request(), url = new URL(req.url());
          const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
          if (url.origin === origin) return route.continue();
          if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
          if (url.pathname.endsWith('/firebase-app.js')) return route.fulfill({ headers, contentType: 'text/javascript', body: 'export const initializeApp=()=>({});export const getApps=()=>[];export const getApp=()=>({});' });
          if (url.pathname.endsWith('/firebase-auth.js')) return route.fulfill({ headers, contentType: 'text/javascript', body: auth });
          if (url.hostname.endsWith('cloudfunctions.net')) {
            if (url.pathname.endsWith('/client-error')) { try { faults.push(JSON.parse(req.postData() || '{}').kind); } catch {} return route.fulfill({ status: 204, headers, body: '' }); }
            // Kasse: Einstellungen kommen langsam (2 s) und scheitern dann. So sind Ladeanzeige und Fehler sichtbar.
            if (url.pathname.includes('/web-checkout')) { await new Promise(r => setTimeout(r, 2000)); return route.fulfill({ status: 503, headers, json: { code: 'unavailable', message: 'busy' } }); }
            return route.fulfill({ status: 204, headers, body: '' });
          }
          return route.abort();
        });
        await page.goto(`${origin}/${lang}/`);
        const decline = page.getByRole('button', { name: /^(Ablehnen|Decline)$/ });
        if (await decline.count()) await decline.first().click();
        const buy = page.getByRole('button', { name: buyLabel }).first();
        await buy.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        const before = await page.evaluate(() => scrollY);
        await buy.click();
        const sheet = page.locator('.kasse');
        await sheet.waitFor({ state: 'visible', timeout: 5000 });
        const box = await page.evaluate(() => { const k = document.querySelector('.kasse'), c = document.querySelector('.kasse-card'), r = c.getBoundingClientRect(), s = getComputedStyle(k);
          return { position: s.position, top: r.top, bottom: r.bottom, vh: innerHeight, scrollY, bg: getComputedStyle(c).backgroundColor, wide: document.documentElement.scrollWidth > innerWidth }; });
        assert.equal(box.position, 'fixed', `${lang} ${name}: Fenster liegt über der Seite`);
        assert.ok(Math.abs(box.scrollY - before) < 5, `${lang} ${name}: Seite springt nicht (${before} -> ${box.scrollY})`);
        assert.ok(box.top >= 0 && box.bottom <= box.vh + 1, `${lang} ${name}: Fenster ganz im Bild`);
        assert.notEqual(box.bg, 'rgba(0, 0, 0, 0)', `${lang} ${name}: Fenster hat einen Hintergrund`);
        assert.equal(box.wide, false, `${lang} ${name}: kein seitliches Scrollen`);
        if (shots) await page.screenshot({ path: path.join(shots, `${lang}-${name}-1-laedt.png`) });
        const error = sheet.locator('.abo-error');
        await error.waitFor({ state: 'visible', timeout: 30000 });
        assert.match(await error.innerText(), errorText);
        const retry = sheet.getByRole('button', { name: /Erneut versuchen|Try again/ });
        assert.equal(await retry.isVisible(), true, `${lang} ${name}: „Erneut versuchen“ sichtbar`);
        const r = await retry.boundingBox();
        assert.ok(r && r.y >= 0 && r.y + r.height <= box.vh + 1, `${lang} ${name}: „Erneut versuchen“ im Bild`);
        assert.ok(faults.some(k => /^checkout_load_/.test(k)), `${lang} ${name}: Ladefehler gezählt (${faults.join(',')})`);
        if (shots) await page.screenshot({ path: path.join(shots, `${lang}-${name}-2-fehler.png`) });
        await sheet.getByRole('button', { name: /Schließen|Close/ }).click();
        await sheet.waitFor({ state: 'detached', timeout: 3000 });
        assert.deepEqual(pageErrors, [], `${lang} ${name}: keine JS-Fehler`);
        results.push(`${lang} ${name}: Fenster über der Seite, kein Sprung, Fehler sichtbar und gezählt (${faults.filter(k => /^checkout_/.test(k)).join(', ')})`);
        await context.close();
      }
    }
  } finally { await browser.close(); server.close(); }
  console.log(JSON.stringify({ ok: true, cases: results.length, results }, null, 1));
})().catch(error => { console.error(error); process.exit(1); });
