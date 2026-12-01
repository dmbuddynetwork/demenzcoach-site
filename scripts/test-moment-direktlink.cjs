// Anzeigen-Direktlink /de/?moment=<Schlüssel> (1. Dez 2026): Situation öffnet ohne Tippen auf /de/,
// die Werbe-Kennung bleibt, nach der Zielwahl steht der Kauf-Block unter der Antwort.
// Lokal: python3 -m http.server 8899 im Repo, dann SITE_URL=http://127.0.0.1:8899/ node --test scripts/test-moment-direktlink.cjs
// Ruft nie die echte Kasse oder KI auf (alle externen Dienste sind blockiert).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const site = (process.env.SITE_URL || 'http://127.0.0.1:8899/').replace(/\/?$/, '/');
let browser;
before(async () => { browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); });
after(async () => { await browser?.close(); });

const open = async (query) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Nur die getestete Website laden, alle fremden Dienste (Kasse, KI, Analytics) blockieren.
  const host = new URL(site).host;
  await page.route(url => url.host !== host, route => route.abort());
  await page.goto(`${site}de/${query}`, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  return { page, errors };
};
const state = page => page.evaluate(() => ({
  ad: document.documentElement.dataset.homeAd,
  src: document.documentElement.dataset.homeSrc,
  said: document.querySelector('#translator-result .translator-said')?.textContent || '',
  goals: document.querySelectorAll('#translator-result .translator-goal-choice button, #translator-result button').length,
  buy: Boolean(document.querySelector('#translator-result > .translator-answer + .hs-answer-buy'))
}));

test('moment=geld öffnet die Zielfrage auf /de/ und behält die Anzeige', async () => {
  const { page, errors } = await open('?moment=geld&src=fbads&utm_source=facebook&utm_medium=paid&utm_campaign=ads_saetze&utm_content=geld');
  let s = await state(page);
  assert.equal(s.ad, 'geld');
  assert.equal(s.src, 'fbads');
  assert.match(s.said, /Geld gestohlen/);
  assert.ok(s.goals >= 3, 'Zielfrage fehlt');
  await page.click('#translator-result button');
  await page.waitForTimeout(1200);
  s = await state(page);
  assert.ok(s.buy, 'Kauf-Block fehlt unter der Antwort');
  assert.equal(s.ad, 'geld');
  assert.deepEqual(errors, []);
  await page.close();
});

test('unbekannter moment zeigt die normale Startseite', async () => {
  const { page, errors } = await open('?moment=gibtesnicht&src=fbads&utm_content=x');
  const s = await state(page);
  assert.equal(s.said, '');
  assert.equal(s.ad, 'x');
  assert.deepEqual(errors, []);
  await page.close();
});
