// Apple Pay auf Situationsseiten (Daniel, 17. Dez 2026: „Ja, Website + Server“). Am 16. Dez öffnete ein Besucher 11 Situationsseiten
// schnell nacheinander. Jede Seite legte für Apple Pay eine Stripe-Sitzung an (Kaufblock 400 px vor dem Bild). Ab Sitzung 11 in
// 10 Minuten kam 429 (11× checkout_quick_429_rate_limited). Jetzt: Apple Pay erst, wenn der Kaufblock 1 s lang im Bild ist;
// 429 bei der Vorbereitung zählt nicht als Fehler; der Kaufknopf öffnet die Kasse immer.
// Nur Test-Daten: cloudfunctions.net, js.stripe.com und checkout.stripe.com sind abgefangen, keine echten Konten oder Zahlungen.
//   node scripts/test-kauf-block-apple-pay-browser.cjs        SHOTS=<ordner> für Bildschirmfotos
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const auth = `const user={uid:'u1',email:null,emailVerified:false,isAnonymous:true,getIdToken:async()=>'tok'};
const auth={currentUser:null};export const getAuth=()=>auth;export const getRedirectResult=async()=>null;
export const signInAnonymously=async a=>{a.currentUser=user;return{user}};
export const onAuthStateChanged=(a,cb)=>{setTimeout(()=>cb(a.currentUser),0);return()=>{}};`;
const stripe = `window.__ece={mounted:0};
window.Stripe=()=>({initCheckoutElementsSdk:async()=>({loadActions:async()=>({actions:{confirm:async()=>({type:'success'})}}),
createExpressCheckoutElement:o=>{let h={};return{on:(n,f)=>{h[n]=f},mount:el=>{window.__ece.mounted++;setTimeout(()=>h.availablepaymentmethodschange?.({paymentMethods:{applePay:true}}),0)}}}})});`;
const server = http.createServer((req, res) => { try {
  let n = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); if (n.endsWith('/')) n += 'index.html';
  const f = path.resolve(root, '.' + n); if (!f.startsWith(root + path.sep)) throw Error();
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
} catch { res.writeHead(404); res.end(); } });
const PAGES = fs.readdirSync(path.join(root, 'de/demenz-uebersetzer')).filter(name => name.endsWith('.html') && name !== 'index.html').slice(0, 11)
  .map(name => `/de/demenz-uebersetzer/${name}`);
const IPHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' };
const MAC = { viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false,
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15' };

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const results = [];
  // state.sessionStatus: Antwort des Servers auf /session (200 oder 429 wie das Limit), state.faults: gemeldete Seitenfehler.
  const run = async (name, device, check) => {
    const context = await browser.newContext(device);
    await context.addInitScript(() => { window.ApplePaySession = { canMakePayments: () => true }; });
    const state = { sessions: [], faults: [], quickStatus: 200, buyStatus: 200 };
    await context.route('**/*', async route => {
      const req = route.request(), u = new URL(req.url());
      const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization,Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
      if (u.origin === origin) return route.continue();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (u.pathname.endsWith('/firebase-app.js')) return route.fulfill({ headers, contentType: 'text/javascript', body: 'export const initializeApp=()=>({});' });
      if (u.pathname.endsWith('/firebase-auth.js')) return route.fulfill({ headers, contentType: 'text/javascript', body: auth });
      if (u.hostname === 'js.stripe.com') return route.fulfill({ contentType: 'text/javascript', body: stripe });
      if (u.hostname === 'checkout.stripe.com') return route.fulfill({ contentType: 'text/html', body: '<h1>Stripe hosted fixture</h1>' });
      if (u.hostname.endsWith('cloudfunctions.net')) {
        if (u.pathname.endsWith('/client-error')) { try { state.faults.push(JSON.parse(req.postData() || '{}').kind); } catch { state.faults.push('?'); } return route.fulfill({ status: 204, headers }); }
        if (u.pathname.endsWith('/config')) return route.fulfill({ headers, json: { checkoutMode: 'elements', hostedFallback: true, walletEmail: true, offers: { intro: { firstYear: 4999 } }, plans: { yearly: { amount: 6999, currency: 'eur' }, monthly: { amount: 1299, currency: 'eur' } }, trialDays: 7, textVersions: { terms: 'fx' }, publishableKey: 'pk_test_fx' } });
        if (u.pathname.endsWith('/offer')) return route.fulfill({ headers, json: { kind: 'intro', expiresAt: Date.now() + 15 * 60_000, token: 'tok_1', emailBound: false, firstYear: 4999, regular: 6999, currency: 'eur' } });
        if (u.pathname.endsWith('/session')) {
          const body = req.postDataJSON();
          const quick = !body.hostedFallback;
          state.sessions.push({ quick, source: body.source });
          const status = quick ? state.quickStatus : state.buyStatus;
          if (status !== 200) return route.fulfill({ status, headers, json: { code: status === 429 ? 'rate_limited' : 'stripe_unavailable', message: 'x' } });
          return route.fulfill({ headers, json: quick ? { clientSecret: 'cs_fx_secret', trialDays: 7, plan: body.plan, firstYear: 4999 } : { checkoutMode: 'hosted', url: 'https://checkout.stripe.com/c/pay/cs_fx', trialDays: 7, plan: body.plan, firstYear: 4999 } });
        }
        return route.fulfill({ headers, json: {} });
      }
      return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    const quick = () => state.sessions.filter(s => s.quick).length;
    const open = async (url) => {
      await page.goto(origin + url);
      const decline = page.getByRole('button', { name: 'Nur Notwendiges', exact: true });
      if (await decline.count().catch(() => 0)) await decline.click().catch(() => {});
      await page.locator('.kb [data-kb-buy]').first().waitFor({ state: 'attached', timeout: 10000 });
    };
    const showBlock = () => page.evaluate(() => document.querySelector('.kb .kb-wrap')?.scrollIntoView({ block: 'center' }));
    const waitMounted = async (count = 1) => { for (let i = 0; i < 40 && await page.evaluate(() => window.__ece?.mounted || 0) < count; i++) await page.waitForTimeout(100); };
    try {
      await check({ page, state, quick, open, showBlock, waitMounted });
      assert.deepEqual(errors, [], 'keine JavaScript-Fehler');
      results.push(`ok - ${name}`);
    } catch (problem) {
      results.push(`FAIL - ${name}: ${problem.message}`);
      process.exitCode = 1;
    } finally { await context.close(); }
  };

  // 1) Der Fall vom 16. Dez: 11 Situationsseiten schnell nacheinander (je 0,5 s, Kaufblock kurz im Bild) -> keine Sitzung.
  await run('11 Seiten schnell durchklicken: 0 Apple-Pay-Sitzungen, 0 Fehler', IPHONE, async ({ page, state, quick, open, showBlock }) => {
    for (const url of PAGES) { await open(url); await showBlock(); await page.waitForTimeout(500); }
    assert.equal(PAGES.length, 11);
    assert.equal(quick(), 0, `keine Sitzung beim Durchklicken (${quick()})`);
    assert.deepEqual(state.faults, []);
  });

  // 2) Lesen: Kaufblock 1 s im Bild -> genau eine Sitzung, Apple Pay sichtbar.
  await run('iPhone: Kaufblock 1 s im Bild -> 1 Sitzung, Apple Pay da', IPHONE, async ({ page, quick, open, showBlock, waitMounted }) => {
    await open(PAGES[0]);
    await showBlock();
    await page.waitForTimeout(600);
    assert.equal(quick(), 0, 'vor 1 s noch keine Sitzung');
    await waitMounted();
    assert.equal(quick(), 1, 'genau eine Sitzung');
    assert.equal(await page.locator('.kb .kb-ap').first().isVisible(), true, 'Apple-Pay-Platz sichtbar');
    assert.equal(await page.locator('.kb .kb-alt').first().isVisible(), true, '„Mit Karte oder anderer Zahlart“ sichtbar');
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'iphone-kaufblock-apple-pay.png') });
  });

  // 3) Kaufblock nie im Bild (oben lesen, wieder weg): keine Sitzung.
  await run('Kaufblock nie 1 s im Bild: keine Sitzung', IPHONE, async ({ page, quick, open }) => {
    await open(PAGES[1]);
    await page.evaluate(() => window.scrollTo(0, 0));
    const inView = await page.evaluate(() => { const r = document.querySelector('.kb .kb-wrap').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; });
    await page.waitForTimeout(2000);
    if (!inView) assert.equal(quick(), 0, 'Block unter dem Bild: keine Sitzung');
    else assert.ok(quick() <= 1, 'Block schon oben im Bild: höchstens eine Sitzung');
  });

  // 4) Durchscrollen ohne Halt: Block kürzer als 1 s im Bild -> keine Sitzung; danach Halt -> eine.
  await run('Vorbeiscrollen: keine Sitzung; Halt am Block: genau eine', IPHONE, async ({ page, quick, open, showBlock, waitMounted }) => {
    await open(PAGES[2]);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await showBlock(); await page.waitForTimeout(400);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(1500);
    const blockVisibleAtEnd = await page.evaluate(() => { const r = document.querySelector('.kb .kb-wrap').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; });
    if (!blockVisibleAtEnd) assert.equal(quick(), 0, 'kurz vorbei: keine Sitzung');
    await showBlock(); await waitMounted();
    assert.equal(quick(), 1, 'Halt am Block: genau eine Sitzung');
  });

  // 5) Server-Limit erreicht (429): kein Seitenfehler gemeldet, Kaufknopf öffnet die Stripe-Seite.
  await run('429 bei der Vorbereitung: kein Fehler gemeldet, Kaufknopf führt zu Stripe', IPHONE, async ({ page, state, quick, open, showBlock }) => {
    state.quickStatus = 429;
    await open(PAGES[3]);
    await showBlock();
    await page.waitForTimeout(2500);
    assert.equal(quick(), 1, 'ein Versuch, kein Wiederholen');
    assert.deepEqual(state.faults, [], `kein checkout_quick_429 (${state.faults.join(',')})`);
    assert.equal(await page.locator('.kb .kb-ap').first().isHidden(), true, 'Apple-Pay-Platz bleibt zu');
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'iphone-429-kaufknopf-bleibt.png') });
    await page.locator('.kb [data-kb-buy]').first().click();
    await page.waitForURL('https://checkout.stripe.com/**', { timeout: 15000 });
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'iphone-429-stripe-seite.png') });
  });

  // 6) Echte Störung (503) wird weiter gemeldet.
  await run('Echte Störung 503 wird weiter gemeldet', IPHONE, async ({ page, state, open, showBlock }) => {
    state.quickStatus = 503;
    await open(PAGES[4]);
    await showBlock();
    for (let i = 0; i < 40 && !state.faults.some(kind => kind.startsWith('checkout_quick_')); i++) await page.waitForTimeout(100);
    assert.ok(state.faults.includes('checkout_quick_503_stripe_unavailable'), `gemeldet: ${state.faults.join(',')}`);
  });

  // 7) Schneller Kauf: Tippen auf den Knopf, bevor Apple Pay fertig ist -> Stripe-Seite öffnet sofort.
  await run('Sofort tippen (vor Apple Pay): Stripe-Seite öffnet', IPHONE, async ({ page, open, showBlock }) => {
    await open(PAGES[5]);
    await showBlock();
    await page.locator('.kb [data-kb-buy]').first().click();
    await page.waitForURL('https://checkout.stripe.com/**', { timeout: 15000 });
  });

  // 8) Mac Safari: Block 1 s im Bild -> Apple Pay; Kauf über „andere Zahlart“ öffnet die Kasse im Layer.
  await run('Mac Safari: Apple Pay nach 1 s, „andere Zahlart“ öffnet die Kasse', MAC, async ({ page, state, quick, open, showBlock, waitMounted }) => {
    await open(PAGES[6]);
    await showBlock();
    await waitMounted();
    assert.equal(quick(), 1);
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'mac-kaufblock-apple-pay.png') });
    await page.locator('.kb .kb-alt').first().click();
    for (let i = 0; i < 50 && !state.sessions.some(s => !s.quick); i++) await page.waitForTimeout(100);
    assert.ok(state.sessions.some(s => !s.quick), 'Kasse wird angelegt');
  });

  await browser.close(); server.close();
  console.log(results.join('\n'));
  console.log(`${results.filter(line => line.startsWith('ok')).length}/${results.length} ok`);
})().catch(problem => { console.error(problem); process.exit(1); });
