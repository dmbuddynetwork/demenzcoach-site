// Unnötige Live-Kassen aus offenen Tabs (Daniel, 8. Dez 2026: „Ja“ zum Fix). Ein offener Tab auf der Angebotsseite erneuert das
// Willkommensfenster alle 14 Minuten (angebot.js keepFresh). Vorher legte jede Erneuerung eine neue Stripe-Sitzung an, auch im
// Hintergrund-Tab und am verlassenen Rechner. Jetzt: nur bei sichtbarem Tab und Nutzung in den letzten 5 Minuten; sonst einmal,
// sobald die Person zurück ist. Der Klick auf den Kaufknopf öffnet die Kasse trotzdem sofort.
// Nur Test-Daten: cloudfunctions.net, js.stripe.com und checkout.stripe.com sind abgefangen, keine echten Konten oder Zahlungen.
// Uhr: Playwright clock (14 Minuten in Millisekunden vorspulen).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const auth = `const user={uid:'u1',email:null,emailVerified:false,isAnonymous:true,getIdToken:async()=>'tok'};
const auth={currentUser:null};export const getAuth=()=>auth;export const getRedirectResult=async()=>null;
export const signInAnonymously=async a=>{a.currentUser=user;return{user}};
export const onAuthStateChanged=(a,cb)=>{setTimeout(()=>cb(a.currentUser),0);return()=>{}};`;
const stripe = `window.__ece={mounted:[]};
window.Stripe=()=>({initCheckoutElementsSdk:async()=>({loadActions:async()=>({actions:{confirm:async()=>({type:'success'})}}),
createExpressCheckoutElement:o=>{let h={};return{on:(n,f)=>{h[n]=f},mount:el=>{window.__ece.mounted.push(el.dataset.apSlot||el.id);setTimeout(()=>h.availablepaymentmethodschange?.({paymentMethods:{applePay:true}}),0)}}}})});`;
// Sichtbarkeit steuerbar: window.__setVis('hidden'|'visible') wie ein echter Tabwechsel (Ereignis visibilitychange).
const visibility = (start) => {
  window.__vis = start;
  Object.defineProperty(Document.prototype, 'visibilityState', { configurable: true, get: () => window.__vis });
  Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: () => window.__vis === 'hidden' });
  window.__setVis = (value) => { window.__vis = value; document.dispatchEvent(new Event('visibilitychange')); };
};
const server = http.createServer((req, res) => { try {
  let n = new URL(req.url, 'http://localhost').pathname; if (n.endsWith('/')) n += 'index.html';
  const f = path.resolve(root, '.' + n); if (!f.startsWith(root + path.sep)) throw Error();
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
} catch { res.writeHead(404); res.end(); } });
const MIN = 60_000;
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser, cases = 0;
  const results = [];
  const run = async (name, { url = '/start/?direkt=1&src=ergebnis&entwurf=heute', applePay = false, startHidden = false, viewport = { width: 390, height: 844 }, isMobile = true }, check) => {
    const context = await browser.newContext({ viewport, isMobile, hasTouch: isMobile });
    const page = await context.newPage();
    const state = { sessions: [], offers: 0, offerDown: false, shift: 0, n: 0 };
    await page.clock.install();
    await page.addInitScript(visibility, startHidden ? 'hidden' : 'visible');
    if (applePay) await page.addInitScript(() => { window.ApplePaySession = { canMakePayments: () => true }; });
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
        if (u.pathname.endsWith('/config')) return route.fulfill({ headers, json: { checkoutMode: 'elements', hostedFallback: true, walletEmail: true, offers: { intro: { firstYear: 4999 } }, plans: { yearly: { amount: 6999, currency: 'eur' }, monthly: { amount: 1299, currency: 'eur' } }, trialDays: 7, textVersions: { terms: 'fx' }, publishableKey: 'pk_test_fx' } });
        if (u.pathname.endsWith('/offer')) {
          state.offers++;
          if (state.offerDown) return route.abort('failed');
          // Seitenzeit = echte Zeit + vorgespulte Zeit (state.shift): Fenster 15 Minuten wie der Server.
          return route.fulfill({ headers, json: { kind: 'intro', expiresAt: Date.now() + state.shift + 15 * MIN, token: `tok_${++state.n}`, emailBound: false, firstYear: 4999, regular: 6999, currency: 'eur' } });
        }
        if (u.pathname.endsWith('/session')) {
          const body = req.postDataJSON();
          state.sessions.push({ plan: body.plan, token: body.offer?.token || null, expiresAt: body.offer?.expiresAt || null, quick: !body.hostedFallback, at: Date.now() + state.shift });
          return route.fulfill({ headers, json: body.hostedFallback ? { checkoutMode: 'hosted', url: 'https://checkout.stripe.com/c/pay/cs_fx', trialDays: 7, plan: body.plan, firstYear: 4999 } : { clientSecret: 'cs_fx_secret', trialDays: 7, plan: body.plan, firstYear: 4999 } });
        }
        return route.fulfill({ headers, json: {} });
      }
      return route.abort();
    });
    const forward = async (ms) => { state.shift += ms; await page.clock.fastForward(ms); await page.clock.runFor(1500); await page.waitForTimeout(400); };
    const settle = async () => { await page.clock.runFor(1500); await page.waitForTimeout(500); };
    const prepared = () => state.sessions.filter(s => !s.quick);
    const currentToken = () => page.evaluate(() => window.DemenzAngebot?.current?.()?.token || null);
    try {
      await page.goto(origin + url);
      const decline = page.getByRole('button', { name: 'Nur Notwendiges', exact: true });
      if (await decline.count()) await decline.click();
      await check({ page, state, forward, settle, prepared, currentToken });
      cases++; results.push(`ok - ${name}`);
    } finally { await context.close(); }
  };
  try {
    browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });

    // 1) Der Fall aus den Zahlen (direkt_ergebnis): Tab bleibt im Hintergrund offen. 1 Stunde = 4 Erneuerungen, aber keine neue Kasse.
    for (const arm of ['heute', 'a']) await run(`Hintergrund-Tab (Fassung ${arm}): 1 Stunde, 4 Erneuerungen, 0 neue Kassen; Rückkehr: genau 1 mit frischem Angebot`, { url: `/start/?direkt=1&src=ergebnis&entwurf=${arm}` }, async ({ page, state, forward, settle, prepared, currentToken }) => {
      await page.locator('.start-cta').first().waitFor();
      await settle();
      assert.equal(prepared().length, 1, 'beim Öffnen genau eine vorbereitete Kasse');
      const firstToken = prepared()[0].token;
      assert.ok(firstToken, 'Kasse mit Willkommensangebot');
      await page.evaluate(() => window.__setVis('hidden'));
      const offersBefore = state.offers;
      for (let i = 0; i < 4; i++) await forward(14.5 * MIN);
      assert.ok(state.offers - offersBefore >= 4, `Angebot wird weiter still erneuert (${state.offers - offersBefore})`);
      assert.equal(prepared().length, 1, 'keine neue Kasse im Hintergrund');
      await page.evaluate(() => window.__setVis('visible'));
      await settle();
      assert.equal(prepared().length, 2, 'nach der Rückkehr genau eine neue Kasse');
      const token = await currentToken();
      assert.equal(prepared()[1].token, token, 'mit dem aktuellen Angebot, nicht einem alten');
      assert.ok(prepared()[1].expiresAt > Date.now() + state.shift, 'Angebot noch gültig');
      assert.match(await page.locator('.start-tiers').first().innerText(), /49,99/, 'Preis bleibt 49,99 €');
      if (process.env.SHOTS) { await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: path.join(process.env.SHOTS, `handy-nach-1-stunde-hintergrund-${arm}.png`) }); }
    });

    // 2) Sichtbar, aber niemand am Rechner (Desktop): nach 5 Minuten ohne Maus/Tasten keine neue Kasse; die erste Bewegung holt sie nach.
    await run('Verlassener Rechner: keine neue Kasse; erste Mausbewegung holt sie nach', { viewport: { width: 1280, height: 900 }, isMobile: false }, async ({ page, forward, settle, prepared, currentToken }) => {
      await page.locator('.start-cta').first().waitFor();
      await settle();
      assert.equal(prepared().length, 1);
      await forward(14.5 * MIN);
      await forward(14.5 * MIN);
      assert.equal(prepared().length, 1, 'keine neue Kasse ohne Nutzung');
      await page.mouse.move(400, 300); await page.mouse.move(420, 320);
      await settle();
      assert.equal(prepared().length, 2, 'erste Bewegung: genau eine neue Kasse');
      assert.equal(prepared()[1].token, await currentToken());
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'desktop-nach-30-min-ohne-nutzung.png') });
    });

    // 3) Aktive Nutzung: die Erneuerung bereitet die Kasse weiter sofort vor (Kauf bleibt schnell).
    await run('Aktive Nutzung: Erneuerung bereitet weiter sofort vor', {}, async ({ page, forward, settle, prepared, currentToken }) => {
      await page.locator('.start-cta').first().waitFor();
      await settle();
      await page.clock.fastForward(4 * MIN); await page.mouse.move(100, 200);
      await forward(10.5 * MIN); await page.mouse.move(120, 220); await settle();
      assert.equal(prepared().length, 2, 'neue Kasse nach Erneuerung, weil jemand die Seite nutzt');
      assert.equal(prepared()[1].token, await currentToken());
    });

    // 4) Rückkehr nach dem Hintergrund und direkt kaufen: Kasse öffnet sofort (Stripe-Seite am Handy), keine doppelte Sitzung.
    await run('Rückkehr + sofort kaufen: Kasse öffnet, keine doppelte Sitzung', {}, async ({ page, forward, settle, prepared }) => {
      await page.locator('.start-cta').first().waitFor();
      await settle();
      await page.evaluate(() => window.__setVis('hidden'));
      await forward(14.5 * MIN);
      await page.evaluate(() => window.__setVis('visible'));
      await page.locator('.start-cta').first().click();
      await page.waitForURL('https://checkout.stripe.com/**', { timeout: 15000 });
      assert.equal(prepared().length, 2, 'Rückkehr bereitet vor, der Klick nutzt dieselbe Sitzung');
      assert.equal(prepared()[1].token, `tok_${2}`);
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'handy-klick-stripe-seite.png') });
    });

    // 5) Tab im Hintergrund geöffnet (Mittelklick, Link aus Mail): keine Kasse, bis jemand hinsieht.
    await run('Im Hintergrund geöffnet: keine Kasse bis zum ersten Hinsehen', { startHidden: true }, async ({ page, settle, prepared }) => {
      await page.locator('.start-cta').first().waitFor({ state: 'attached' });
      await settle(); await settle();
      assert.equal(prepared().length, 0, 'keine Kasse im Hintergrund');
      await page.evaluate(() => window.__setVis('visible'));
      await settle();
      assert.equal(prepared().length, 1);
    });

    // 6) Angebot im Hintergrund abgelaufen (Server weg): nie eine Kasse mit abgelaufenem Angebot; Preis-Logik wie bisher.
    await run('Abgelaufenes Angebot wird nie an die Kasse geschickt', {}, async ({ page, state, forward, settle, prepared }) => {
      await page.locator('.start-cta').first().waitFor();
      await settle();
      await page.evaluate(() => window.__setVis('hidden'));
      state.offerDown = true;
      await forward(14.5 * MIN); await forward(2 * MIN);
      await page.evaluate(() => window.__setVis('visible'));
      await settle();
      for (const s of prepared()) if (s.token) assert.ok(s.expiresAt > s.at, `kein abgelaufenes Angebot an die Kasse (${s.token})`);
      state.offerDown = false;
      await page.mouse.move(50, 50); await settle();
      assert.equal(await page.locator('.start-cta').first().isVisible(), true, 'Kaufknopf bleibt');
    });

    // 7) Apple Pay (iPhone): im Hintergrund geöffnet → keine Apple-Pay-Sitzung; beim Hinsehen genau eine, mit gültigem Angebot.
    await run('Apple Pay: Sitzung erst beim Hinsehen, 1 Stunde Hintergrund ohne neue', { applePay: true, startHidden: true }, async ({ page, state, forward, settle }) => {
      await page.locator('.start-cta').first().waitFor({ state: 'attached' });
      await page.evaluate(() => document.querySelector('.start-ap-wrap')?.scrollIntoView({ block: 'center' }));
      await settle(); await settle();
      assert.equal(state.sessions.filter(s => s.quick).length, 0, 'keine Apple-Pay-Sitzung im Hintergrund');
      await page.evaluate(() => window.__setVis('visible'));
      await page.evaluate(() => document.querySelector('.start-ap-wrap')?.scrollIntoView({ block: 'center' }));
      await settle(); await settle();
      for (let i = 0; i < 10 && !(await page.evaluate(() => window.__ece?.mounted.includes('yearly'))); i++) await settle();
      assert.ok(await page.evaluate(() => window.__ece?.mounted.includes('yearly')), 'Apple-Pay-Knopf eingehängt');
      const quick = state.sessions.filter(s => s.quick);
      assert.equal(quick.length, 1, 'genau eine Apple-Pay-Sitzung');
      assert.ok(quick[0].token, 'Apple Pay mit Willkommensangebot (49,99 €)');
      await page.evaluate(() => window.__setVis('hidden'));
      for (let i = 0; i < 4; i++) await forward(14.5 * MIN);
      assert.equal(state.sessions.filter(s => s.quick).length, 1, 'keine neue Apple-Pay-Sitzung im Hintergrund');
    });

    // 8) Startseite /de/ (Verkaufsseite + Kauf-Block): im Hintergrund keine Kasse, beim Hinsehen normal.
    await run('/de/ im Hintergrund: keine Kasse; beim Kauf-Tipp sofort', { url: '/de/', startHidden: true }, async ({ page, settle, prepared }) => {
      await settle();
      await page.evaluate(() => document.querySelector('[data-hs-buy]')?.scrollIntoView());
      await settle(); await settle();
      assert.equal(prepared().length, 0, 'keine Kasse im Hintergrund');
      await page.evaluate(() => window.__setVis('visible'));
      await settle(); await settle();
      assert.ok(prepared().length <= 1, 'höchstens eine Kasse beim Hinsehen');
      await page.locator('[data-hs-buy]').first().click();
      await page.waitForURL('https://checkout.stripe.com/**', { timeout: 15000 });
      assert.ok(prepared().length >= 1 && prepared().length <= 2, 'Kauf-Tipp öffnet die Kasse sofort');
    });

    console.log(results.join('\n'));
    console.log(JSON.stringify({ ok: true, cases, realAccountsOrPurchases: false }));
  } finally { await browser?.close(); await new Promise(r => server.close(r)); }
})().catch(e => { console.error(e); process.exitCode = 1; });
