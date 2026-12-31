// Prüft Pixel und Werbe-Ereignisse im Browser: ohne Einwilligung nichts, mit Einwilligung nur feste Namen, je Seite einmal.
// Start: python3 -m http.server 8899 im Repo, dann SITE_URL=http://127.0.0.1:8899/ node scripts/test-meta-ereignisse-browser.cjs
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const site = process.env.SITE_URL || 'http://127.0.0.1:8899/';
const ownHost = new URL(site).host;

(async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const open = async (path, storage = {}) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'de-DE' });
    const pixelRequests = [];
    const errors = [];
    // Alles außer der eigenen Seite bleibt blockiert: keine echten Meldungen, keine Kasse, keine KI.
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.host === ownHost) return route.continue();
      if (url.host.endsWith('facebook.net') || url.host.endsWith('facebook.com')) pixelRequests.push(url.href);
      return route.abort();
    });
    await context.addInitScript((values) => { for (const [key, value] of Object.entries(values)) if (localStorage.getItem(key) === null) localStorage.setItem(key, value); }, storage);
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(new URL(path, site).href, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.DemenzConsent));
    const events = () => page.evaluate(() => (window.fbq?.queue || []).map((entry) => Array.from(entry)));
    return { context, page, pixelRequests, errors, events };
  };
  const names = (list) => list.filter((entry) => /^track/.test(entry[0])).map((entry) => entry[1]);
  const banner = '.consent-accept';

  for (const path of ['de/index.html', 'en/index.html', 'chat/index.html', 'start/index.html']) {
    const first = await open(path);
    assert.equal(await first.page.evaluate(() => Boolean(window.fbq)), false, `${path}: Pixel vor der Einwilligung`);
    assert.equal(first.pixelRequests.length, 0, `${path}: Anfrage an Meta vor der Einwilligung`);
    await first.page.locator(banner).click();
    assert.deepEqual(names(await first.events()), ['PageView'], `${path}: PageView nach „Alle akzeptieren“`);
    assert.equal(first.pixelRequests.length, 1, `${path}: fbevents.js einmal`);
    assert.deepEqual(first.errors, [], `${path}: Skriptfehler`);
    await first.context.close();
  }

  // Ablehnen: weder Pixel noch Ereignisse. Ein altes Nein (v1) gilt weiter, ein altes Ja (v1) wird neu gefragt.
  const no = await open('de/index.html');
  await no.page.locator('.consent-decline').click();
  await no.page.evaluate(() => window.DemenzConsent.track('app_store_click', {}));
  assert.equal(await no.page.evaluate(() => Boolean(window.fbq)), false, 'Ablehnen lädt keinen Pixel');
  await no.context.close();
  const oldNo = await open('de/index.html', { 'demenzcoach.analyticsConsent.v1': 'denied', 'demenzcoach.marketingConsent.v1': 'denied' });
  assert.equal(await oldNo.page.locator(banner).isVisible(), false, 'altes Nein: kein Banner');
  await oldNo.context.close();
  const oldYes = await open('de/index.html', { 'demenzcoach.analyticsConsent.v1': 'granted', 'demenzcoach.marketingConsent.v1': 'granted' });
  assert.equal(await oldYes.page.locator(banner).isVisible(), true, 'altes Ja: neu fragen');
  assert.equal(await oldYes.page.evaluate(() => Boolean(window.fbq)), false, 'altes Ja: kein Pixel ohne neues Ja');
  await oldYes.context.close();

  // Seiten-Schritte werden zu Ereignissen: nur der Name, je Seitenaufruf einmal, nichts bei Notfall oder Fehler.
  const yes = await open('de/index.html', { 'demenzcoach.analyticsConsent.v1': 'denied', 'demenzcoach.marketingConsent.v2': 'granted' });
  await yes.page.evaluate(() => {
    const { track } = window.DemenzConsent;
    track('translator_ai', { step: 'safety', source: 'typed' });
    track('translator_ai', { step: 'error', source: 'typed' });
    track('translator_result', { result_key: 'none', input_source: 'typed', safety_hint: 'yes' });
  });
  assert.deepEqual(names(await yes.events()), ['PageView'], 'Notfall und Fehler melden nichts');
  await yes.page.evaluate(() => {
    const { track } = window.DemenzConsent;
    track('translator_ai', { step: 'answer', source: 'typed' });
    track('translator_result', { result_key: 'mutter', input_source: 'tile', safety_hint: 'no' });
    track('web_signup_verified', { assignment_id: 'geheim' });
    document.addEventListener('click', (event) => event.preventDefault());
    const link = Object.assign(document.createElement('a'), { href: 'https://apps.apple.com/app/id1?ct=test' });
    link.dataset.storeLink = 'test'; document.body.append(link); link.click(); link.click();
  });
  const sent = await yes.events();
  assert.deepEqual(names(sent), ['PageView', 'ViewContent', 'CompleteRegistration', 'AppStoreClick']);
  assert.deepEqual(sent.find((entry) => entry[1] === 'AppStoreClick').slice(0, 2), ['trackCustom', 'AppStoreClick']);
  assert.equal(/mutter|geheim|typed/.test(JSON.stringify(sent)), false, 'keine Inhalte an Meta');
  await yes.context.close();

  await browser.close();
  console.log('Meta-Ereignisse: alle Prüfungen bestanden');
})().catch((error) => { console.error(error); process.exit(1); });
