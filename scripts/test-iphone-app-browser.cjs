// iPhone-Startseite: Antwort offen, darunter der Knopf zum App Store (Daniel, 26. Dez 2026).
// CHROME_PATH=/opt/pw-browsers/chromium node scripts/test-iphone-app-browser.cjs
const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');
const { createPreviewServer } = require('./generator-preview.cjs');

(async () => {
  const preview = await createPreviewServer({ root: require('node:path').join(__dirname, '..') });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const open = async (device, query = '') => {
    const context = await browser.newContext({ ...devices[device], locale: 'de-DE' });
    const steps = []; const errors = [];
    await context.route(/cloudfunctions\.net/, route => {
      if (route.request().url().includes('quiz-count')) steps.push(JSON.parse(route.request().postData()).step);
      return route.fulfill({ status: 204, body: '' });
    });
    await context.route(/googletagmanager|google-analytics|googleapis|gstatic|facebook|stripe/, route => route.abort());
    await context.route(/apps\.apple\.com/, route => route.fulfill({ contentType: 'text/html', body: 'App Store' }));
    await context.route(/\/abo\/web-auth\.js/, route => route.fulfill({ contentType: 'text/javascript', body: "export async function webAuth(){return{auth:{currentUser:null,languageCode:'de'},sdk:{}}}" }));
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${preview.origin}/de/${query}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Nur Notwendiges/ }).first().click().catch(() => {});
    await page.getByText('Will nach Hause').first().click();
    await page.getByText('Jetzt beruhigen').first().click();
    await page.locator('.hs-answer-buy').waitFor({ state: 'attached' });
    return { context, page, steps, errors };
  };
  const cases = {
    'iPhone: Antwort offen, sechs Knöpfe zum App Store, kein Anmelde-Fenster': async () => {
      const { context, page, steps, errors } = await open('iPhone 13');
      await page.waitForTimeout(8000); // das Anmelde-Fenster käme nach 6 s
      assert.equal(await page.locator('.dz-locked').count(), 0);
      assert.equal(await page.locator('.ki-angebot').count(), 0);
      const links = await page.locator('.hs-store-btn').evaluateAll(all => all.map(a => a.href));
      assert.equal(links.length, 6);
      for (const link of links) assert.match(link, /^https:\/\/apps\.apple\.com\/app\/apple-store\/id6790763941\?pt=120702089&ct=web_iphone_[a-z]+&mt=8$/);
      assert.equal(await page.locator('.hs-answer-buy [data-hs-buy]').count(), 0);
      assert.ok(await page.locator('[data-hs-buy="preis_jahr"]').count(), 'Pläne im Browser bleiben');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const before = steps.length;
      await Promise.all([context.waitForEvent('page').catch(() => null), page.locator('.hs-answer-buy .hs-store-btn').click()]);
      await page.waitForTimeout(500);
      assert.ok(steps.slice(before).includes('home_app'), steps.join());
      assert.deepEqual(errors, []);
      await context.close();
    },
    'iPhone mit ?weg=web und Android: alles wie bisher': async () => {
      for (const [device, query] of [['iPhone 13', '?weg=web'], ['Pixel 7', '']]) {
        const { context, page, errors } = await open(device, query);
        await page.locator('.dz-locked').waitFor({ state: 'attached' });
        assert.equal(await page.locator('.hs-store-btn').count(), 0, device);
        assert.ok(await page.locator('.hs-answer-buy [data-hs-buy]').count(), device);
        assert.deepEqual(errors, []);
        await context.close();
      }
    }
  };
  let failed = 0;
  await Promise.all(Object.entries(cases).map(async ([name, run]) => {
    try { await run(); console.log('ok  ', name); } catch (error) { failed += 1; console.log('FAIL', name, error.message); }
  }));
  await browser.close(); await preview.close();
  process.exit(failed ? 1 : 0);
})();
