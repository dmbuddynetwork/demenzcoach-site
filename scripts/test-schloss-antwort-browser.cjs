// „Schloss auf der Antwort“ auf /de/ (Daniel, 3. Dez 2026: „Nur /de/, Test 50/50“; seit 16. Dez 2026 für alle). Nur lokale Testdaten:
// Server-Antworten, Zähler und Anmeldung sind nachgebildet, nichts geht an den echten Dienst.
// Lauf: CHROME_PATH=/opt/pw-browsers/chromium node scripts/test-schloss-antwort-browser.cjs  (SCHLOSS_SHOTS=<ordner> für Bilder)
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createPreviewServer } = require('./generator-preview.cjs');
const shots = process.env.SCHLOSS_SHOTS || '';
const FAKE = "// Test-Ersatz für /abo/web-auth.js: Nutzer kommt aus window.__fakeUser.\nexport async function webAuth() {\n  return { auth: { get currentUser() { return window.__fakeUser || null; }, languageCode: 'de' }, sdk: {} };\n}\n";
const results = [];
let BASE = "";
const ok = (name, cond, extra = '') => { results.push([cond ? 'OK ' : 'FAIL', name, extra]); };
async function page(b, { phone = true, user = null, arm = 'b', storage = {} } = {}) {
  const ctx = await b.newContext(phone ? { ...devices['iPhone 13'] } : { viewport: { width: 1280, height: 900 } });
  const counts = [];
  await ctx.route(/cloudfunctions\.net/, async r => {
    const req = r.request();
    if (req.url().includes('quiz-count')) { try { counts.push(JSON.parse(req.postData()).step); } catch {} }
    return r.fulfill({ status: 204, body: '' });
  });
  await ctx.route(/googletagmanager|google-analytics|googleapis|gstatic|facebook|stripe/, r => r.abort());
  await ctx.route(/\/abo\/web-auth\.js/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE }));
  await ctx.addInitScript(({ user, arm, storage }) => {
    window.__fakeUser = user;
    // Zähler würde nur über https zählen: Endpunkt im Test sichtbar machen.
    try { localStorage.setItem('demenzcoach.schlossTest.v1', arm); for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); } catch {}
  }, { user, arm, storage });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  return { ctx, p, counts, errors };
}
async function tile(p) {
  await p.goto(BASE + '/de/', { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: /Nur Notwendiges|Ablehnen/ }).first().click().catch(() => {});
  await p.getByText('Will nach Hause').first().click();
  await p.waitForTimeout(600);
  await p.getByText('Jetzt beruhigen').first().click();
  await p.waitForTimeout(1500);
}
async function kacheln(b) {
  // 1. Arm b, anonym: gesperrt, Kauf-Block versteckt, Zähler antwort.
  {
    const { ctx, p, counts, errors } = await page(b, { arm: 'b' });
    await tile(p);
    const locked = await p.locator('.dz-locked').count();
    const visiblePhrases = await p.locator('.translator-answer > .translator-phrases > .translator-phrase').count();
    const buyVisible = await p.locator('.hs-answer-buy').isVisible().catch(() => false);
    ok('b: Schloss da', locked === 1);
    ok('b: genau 1 Satz lesbar', visiblePhrases === 1, String(visiblePhrases));
    ok('b: Kauf-Block versteckt', !buyVisible);
    ok('b: Sicherheitshinweis-Karte sichtbar', await p.locator('#translator-result > .translator-notes').isVisible());
    ok('b: Zähler schlossb_antwort', counts.includes('schlossb_antwort'), counts.join(','));
    const stored = await p.evaluate(() => JSON.parse(localStorage.getItem('demenzcoach.schlossOffen.v1') || 'null'));
    ok('b: Antwort gemerkt', stored?.arm === 'b' && stored.blocks?.length > 3, JSON.stringify(stored)?.slice(0, 120));
    await p.locator('.dz-lock-button').scrollIntoViewIfNeeded();
    if (shots) await p.screenshot({ path: shots + '/b-handy-gesperrt.png' });
    await p.locator('.dz-lock-button').click();
    await p.waitForTimeout(1500);
    const sheet = await p.locator('dialog.dc-signup-sheet[open]').count();
    ok('b: Knopf öffnet Anmelde-Fenster', sheet === 1);
    ok('b: Zähler schlossb_tipp', counts.includes('schlossb_tipp'));
    if (shots) await p.screenshot({ path: shots + '/b-handy-anmeldung.png' });
    // Anmeldung fertig (wie Google oder Link im anderen Tab): Fenster schließt, Antwort frei.
    await p.evaluate(() => { window.__fakeUser = { uid: 'u1', isAnonymous: false, emailVerified: true, email: 'x@netsetter.de' }; document.querySelector('dialog.dc-signup-sheet .dc-signup-sheet-close')?.click(); window.dispatchEvent(new Event('demenz-auth-changed')); });
    await p.waitForTimeout(1200);
    ok('b: nach Anmeldung frei', await p.locator('.dz-locked').count() === 0 && await p.locator('.dz-unlocked').count() === 1);
    ok('b: alle Sätze sichtbar', await p.locator('.translator-answer > .translator-phrases > .translator-phrase').count() >= 3);
    ok('b: Kauf-Block wieder da', await p.locator('.hs-answer-buy').first().isVisible().catch(() => false));
    ok('b: Zähler schlossb_konto', counts.includes('schlossb_konto'), counts.join(','));
    await p.locator('.dz-unlocked').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, -120));
    if (shots) await p.screenshot({ path: shots + '/b-handy-frei.png' });
    ok('b: keine JS-Fehler', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // 2. Test beendet (16. Dez 2026): Ein Gerät mit früher gespeichertem Arm a bekommt jetzt auch das Schloss.
  {
    const { ctx, p, counts, errors } = await page(b, { arm: 'a' });
    await tile(p);
    ok('früher a: jetzt Schloss', await p.locator('.dz-locked').count() === 1);
    ok('früher a: Kauf-Block versteckt', !(await p.locator('.hs-answer-buy').first().isVisible().catch(() => false)));
    ok('früher a: zählt als schlossb', counts.includes('schlossb_antwort') && !counts.some(c => c.startsWith('schlossa')), counts.join(','));
    ok('früher a: alter Arm gelöscht', await p.evaluate(() => localStorage.getItem('demenzcoach.schlossTest.v1')) === null);
    ok('früher a: keine JS-Fehler', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // 2b. Neues Gerät ohne gespeicherten Arm: Schloss.
  {
    const { ctx, p, counts, errors } = await page(b, { arm: '' });
    await tile(p);
    ok('neu: Schloss', await p.locator('.dz-locked').count() === 1);
    ok('neu: zählt als schlossb', counts.includes('schlossb_antwort'), counts.join(','));
    ok('neu: keine JS-Fehler', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // 2c. ?schloss=a zeigt die alte Ansicht zum Vergleichen und zählt nicht.
  {
    const { ctx, p, counts, errors } = await page(b, { arm: '' });
    await p.goto(BASE + '/de/?schloss=a', { waitUntil: 'networkidle' });
    await p.getByRole('button', { name: /Nur Notwendiges|Ablehnen/ }).first().click().catch(() => {});
    await p.getByText('Will nach Hause').first().click();
    await p.waitForTimeout(600);
    await p.getByText('Jetzt beruhigen').first().click();
    await p.waitForTimeout(1500);
    ok('?schloss=a: kein Schloss', await p.locator('.dz-locked').count() === 0);
    ok('?schloss=a: Kauf-Block sichtbar', await p.locator('.hs-answer-buy').first().isVisible().catch(() => false));
    ok('?schloss=a: nicht gezählt', !counts.some(c => c.startsWith('schloss')), counts.join(','));
    ok('?schloss=a: keine JS-Fehler', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // 3. Arm b, angemeldet: kein Schloss, nicht gezählt.
  {
    const { ctx, p, counts, errors } = await page(b, { arm: 'b', user: { uid: 'u1', isAnonymous: false, emailVerified: true, email: 'x@netsetter.de' } });
    await tile(p);
    ok('b angemeldet: kein Schloss', await p.locator('.dz-locked').count() === 0);
    ok('b angemeldet: keine Zeile Freigeschaltet', await p.locator('.dz-unlocked').count() === 0);
    ok('b angemeldet: nicht gezählt', !counts.some(c => c.startsWith('schloss')), counts.join(','));
    ok('b angemeldet: keine JS-Fehler', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // 4. Rückkehr über E-Mail-Link: gemerkte Antwort oben, frei, gezählt.
  {
    const pending = JSON.stringify({ arm: 'b', at: Date.now() - 60000, said: '„Ich will nach Hause.“', blocks: [['h', 'Das kannst du sagen'], ['q', '„Du möchtest nach Hause. Erzähl mir, wie es da ist.“'], ['q', '„Du fühlst dich hier gerade nicht wohl. Ich bin bei dir.“'], ['h', 'Das kannst du tun'], ['p', 'Geht zusammen ein paar Schritte.'], ['h', 'Was dahintersteckt'], ['p', '„Zuhause“ meint oft ein Gefühl.']] });
    const { ctx, p, counts, errors } = await page(b, { arm: 'b', user: { uid: 'u1', isAnonymous: false, emailVerified: true, email: 'x@netsetter.de' }, storage: { 'demenzcoach.schlossOffen.v1': pending } });
    await p.goto(BASE + '/de/', { waitUntil: 'networkidle' });
    await p.getByRole('button', { name: /Nur Notwendiges|Ablehnen/ }).first().click().catch(() => {});
    await p.waitForTimeout(800);
    ok('Rückkehr: Antwort oben gezeigt', await p.locator('.dz-restored').isVisible().catch(() => false));
    ok('Rückkehr: 2 Sätze', await p.locator('.dz-restored .translator-phrase').count() === 2);
    ok('Rückkehr: Kauf-Block', await p.locator('.dz-restored .hs-answer-buy').count() === 1);
    ok('Rückkehr: Zähler schlossb_konto', counts.includes('schlossb_konto'), counts.join(','));
    ok('Rückkehr: Merker gelöscht', await p.evaluate(() => localStorage.getItem('demenzcoach.schlossOffen.v1')) === null);
    await p.locator('.dz-restored').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, -80));
    if (shots) await p.screenshot({ path: shots + '/b-handy-rueckkehr.png' });
    ok('Rückkehr: keine JS-Fehler', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // 5. Desktop gesperrt.
  {
    const { ctx, p, errors } = await page(b, { arm: 'b', phone: false });
    await tile(p);
    await p.locator('.dz-lock-button').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, 200));
    if (shots) await p.screenshot({ path: shots + '/b-desktop-gesperrt.png' });
    ok('Desktop: Schloss da', await p.locator('.dz-locked').count() === 1);
    ok('Desktop: keine JS-Fehler', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}
const access = { enabled: true, contract: 'signup-bonus-v1', verified: false, paid: false, remaining: 0, registeredAdditional: 3, signupBeforePaywall: true, signupPlacement: 'after-first' };
async function run(b, arm, { safety = false, selfSupport = false } = {}) {
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const counts = [];
  await ctx.route(/cloudfunctions\.net/, async r => {
    const url = r.request().url();
    if (url.includes('quiz-count')) { try { counts.push(JSON.parse(r.request().postData()).step); } catch {} return r.fulfill({ status: 204, body: '' }); }
    const json = body => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, GET' }, body: '' });
    if (url.includes('/translator-web/access')) return json({ ...access, remaining: 1 });
    if (url.includes('/translator-web/goals')) return json({ contract: 'outcomes-v1', kind: 'goals', selectionMode: 'guessed', goals: [{ goal: 'act_now', label: 'Jetzt beruhigen' }, { goal: 'understand', label: 'Verstehen, was dahintersteckt' }, { goal: 'prepare_talk', label: 'Gespräch vorbereiten' }] });
    if (url.includes('/translator-web')) {
      if (selfSupport) return json({ kind: 'self_support', steps: ['Atme dreimal tief durch.', 'Trink ein Glas Wasser.'], meaning: 'Du bist gerade sehr erschöpft, das ist verständlich.', avoid: 'Alles allein tragen.', nextStep: 'Ruf heute eine vertraute Person an.', safetyLevel: 'standard', safetyMessage: null, access });
      return json({ kind: 'answer', phrases: ['Du suchst deine Schlüssel. Wir finden sie zusammen.', 'Ich helfe dir suchen. Wo warst du zuletzt?', 'Komm, wir trinken erst einen Tee.'], meaning: 'Verstecken gibt Sicherheit. Dein Vater will etwas Wichtiges schützen.', avoid: 'Du hast sie schon wieder versteckt!', nextStep: 'Leg einen festen Platz für die Schlüssel fest, zum Beispiel eine rote Schale.', safetyLevel: safety ? 'urgent' : 'standard', safetyMessage: null, access });
    }
    return r.fulfill({ status: 204, body: '' });
  });
  await ctx.route(/googletagmanager|google-analytics|googleapis|gstatic|facebook|stripe/, r => r.abort());
  await ctx.route(/\/abo\/web-auth\.js/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE }));
  await ctx.addInitScript(a => { try { localStorage.setItem('demenzcoach.schlossTest.v1', a); } catch {} }, arm);
  const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(BASE + '/de/', { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: /Nur Notwendiges|Ablehnen/ }).first().click().catch(() => {});
  await p.fill('#translator-input', 'Mein Vater versteckt seine Autoschlüssel im Kühlschrank und wird wütend.');
  await p.locator('#translator-form').evaluate(f => f.requestSubmit());
  await p.waitForTimeout(2500);
  const goalBtn = p.getByText('Jetzt beruhigen').first();
  if (await goalBtn.count()) await goalBtn.click();
  await p.waitForTimeout(3000);
  return { ctx, p, counts, errors };
}
async function kiAntworten(b) {
  {
    const { ctx, p, counts, errors } = await run(b, 'b');
    ok('KI b: Antwort da', await p.locator('.translator-ai-answer').count() >= 1);
    ok('KI b: Schloss da', await p.locator('.translator-ai-answer .dz-locked').count() === 1);
    ok('KI b: 1 Satz lesbar', await p.locator('.translator-ai-answer > .translator-phrases > .translator-phrase').count() === 1);
    await p.waitForTimeout(7000);
    ok('KI b: kein Anmelde-Fenster von selbst nach 6 s', await p.locator('dialog.dc-signup-sheet[open]').count() === 0);
    ok('KI b: Kauf-Block versteckt', !(await p.locator('.hs-answer-buy').first().isVisible().catch(() => false)));
    ok('KI b: Zähler', counts.includes('schlossb_antwort'), counts.join(','));
    await p.locator('.dz-lock-button').scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, 150));
    if (shots) await p.screenshot({ path: shots + '/ki-b-handy-gesperrt.png' });
    ok('KI b: keine JS-Fehler', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    const { ctx, p, counts, errors } = await run(b, 'a');
    ok('KI früher a: jetzt Schloss', await p.locator('.dz-locked').count() === 1);
    await p.waitForTimeout(7000);
    ok('KI früher a: kein Anmelde-Fenster von selbst', await p.locator('dialog.dc-signup-sheet[open]').count() === 0);
    ok('KI früher a: Zähler schlossb', counts.includes('schlossb_antwort') && !counts.some(c => c.startsWith('schlossa')), counts.join(','));
    ok('KI früher a: keine JS-Fehler', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    const { ctx, p, errors } = await run(b, 'b', { safety: true });
    ok('KI b Notfall: kein Schloss', await p.locator('.dz-locked').count() === 0, String(await p.locator('.safety-note, .safety-urgent').count()));
    ok('KI b Notfall: keine JS-Fehler', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    const { ctx, p, errors } = await run(b, 'b', { selfSupport: true });
    ok('KI b Entlastung: kein Schloss', await p.locator('.dz-locked').count() === 0, String(await p.locator('.translator-ai-self-support').count()));
    ok('KI b Entlastung: keine JS-Fehler', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
}

(async () => {
  const preview = await createPreviewServer();
  const b = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  BASE = preview.origin;
  try { await kacheln(b); await kiAntworten(b); }
  finally { await b.close(); await preview.close(); }
  for (const r of results) console.log(r.join('  '));
  const failed = results.filter(r => r[0] !== 'OK ');
  console.log(`${results.length - failed.length}/${results.length}`);
  if (failed.length) process.exit(1);
})();
