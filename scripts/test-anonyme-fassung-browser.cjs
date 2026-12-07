// Daniel, 7 Dec 2026 („Alte lesen + anonym neu sammeln“, then „Ja“ to removing the visible line): the answer
// after a goal choice stores only the AI-cleaned anonymous sentence again. Nothing about it is shown on the page.
// Real pages + real backend logic (in process), simulated auth/model. External hosts are blocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const backend = process.env.BACKEND_ROOT;
if (!backend) throw new Error('BACKEND_ROOT is required');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  let file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
  try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file)); }
  catch { res.writeHead(404); res.end(); }
});
const fakeAuth = `
const verified=()=>localStorage.getItem('test.auth.verified')==='yes';
const user={uid:'browser-user',get isAnonymous(){return !verified()},get emailVerified(){return verified()},get email(){return verified()?'caregiver@example.test':null},providerData:[],getIdToken:async()=>verified()?'verified':'anonymous'};
const auth={currentUser:user};
const sdk={
 EmailAuthProvider:{credentialWithLink(email,url){if(email!=='caregiver@example.test')throw Object.assign(new Error(),{code:'auth/invalid-action-code'});return {email,url}}},
 isSignInWithEmailLink(_,url){return new URL(url).searchParams.has('oobCode')},
 async sendSignInLinkToEmail(_,email,settings){window.__testEmailLink=settings.url+'&oobCode=synthetic-email-code';window.__testEmailSettings=settings},
 async linkWithCredential(){if(localStorage.getItem('test.auth.collision'))throw Object.assign(new Error(),{code:'auth/credential-already-in-use'});localStorage.setItem('test.auth.verified','yes')},
 async signInWithCredential(){localStorage.setItem('test.auth.verified','yes')},async reauthenticateWithCredential(){}}
export async function webAuth(){if(localStorage.getItem('test.auth.hang'))await new Promise(()=>{});if(localStorage.getItem('test.auth.failure'))throw new Error('synthetic offline');return {auth,sdk}};
`;


const typed = { de: 'Mama Gisela sucht in Köln ihre Tasche', en: 'Mom Linda is looking for her bag in Boston' };
const clean = { de: 'Meine Mutter sucht ihre Tasche.', en: 'My mother is looking for her bag.' };

(async () => {
  const { handleRequest } = await import(pathToFileURL(path.join(backend, 'server.mjs')));
  const { createTranslatorUsageService, createMemoryTranslatorUsageRepository } = await import(pathToFileURL(path.join(backend, 'translator-usage.mjs')));
  const { resetTranslatorWebLimitsForTests } = await import(pathToFileURL(path.join(backend, 'translator-web.mjs')));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const shots = process.env.SHOT_DIR || '';
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium' });
  const originalFetch = globalThis.fetch;
  let language = 'de';
  globalThis.fetch = async (_, options) => {
    const call = JSON.parse(options.body);
    const out = value => new Response(JSON.stringify({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(value) }] }] }), { status: 200 });
    if (call.text?.format?.name === 'translator_web_goals') {
      const goal = language === 'en' ? { goal: 'choice_1', caregiverBenefit: 'Help her feel safe', label: 'Help her find calm' } : { goal: 'choice_1', caregiverBenefit: 'Ihr Sicherheit geben', label: 'Sie beruhigen' };
      return out({ mode: 'guessed', sourceWish: '', question: '', goals: [goal] });
    }
    const response = language === 'en'
      ? { answerMode: 'communication', phrases: ['I am here with you.', 'Shall we look together?'], avoidSaying: 'You lost it again.', explanation: 'The bag may feel like safety to her.', nextStep: 'Look together for a moment.', whatToCheck: null, fallbackStep: null, sharedClosing: null, safetyLevel: 'standard', emergencyMessage: null }
      : { answerMode: 'communication', phrases: ['Ich bin bei dir.', 'Sollen wir zusammen suchen?'], avoidSaying: 'Du hast sie schon wieder verlegt.', explanation: 'Die Tasche gibt ihr vielleicht Sicherheit.', nextStep: 'Such kurz gemeinsam.', whatToCheck: null, fallbackStep: null, sharedClosing: null, safetyLevel: 'standard', emergencyMessage: null };
    return out({ topic: 'dementia_care', factPlan: { speakerIdentityQuote: '', activityOrReasonQuote: '', contextQuotes: [] }, publicSentence: clean[language], publicSentenceUseful: true, response });
  };
  let checks = 0;
  try {
    for (const [lang, width, schloss, verified] of [['de', 390, 'a', true], ['de', 1280, 'a', true], ['de', 390, 'b', false], ['en', 390, '', true]]) {
      language = lang;
      const records = new Map(); const bodies = [];
      const shareStore = {
        async record(sentence, _day, lng) { const key = `${lng}:${sentence}`; records.set(key, (records.get(key) || 0) + 1); },
        async undo(sentence, lng) { const key = `${lng}:${sentence}`; const n = (records.get(key) || 0) - 1; if (n > 0) records.set(key, n); else records.delete(key); }
      };
      const usage = createTranslatorUsageService({ repository: createMemoryTranslatorUsageRepository(), minimumRegisteredAdditional: 3, registeredUnlimited: true, verifyIDToken: async (token) => {
        if (!['anonymous', 'verified'].includes(token)) throw new Error();
        return { uid: 'browser-user', firebase: { sign_in_provider: 'anonymous' }, ...(token === 'verified' ? { email: 'caregiver@example.test', email_verified: true } : {}) };
      }, entitlement: async () => ({ active: false }), purchaseExists: async () => false });
      const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
      const errors = []; context.on('page', (page) => page.on('pageerror', (error) => errors.push(error.message)));
      await context.addInitScript(v => { try { if (v) localStorage.setItem('test.auth.verified', 'yes'); } catch { /* about:blank */ } }, verified);
      await context.route('**/*', async (route) => {
        const request = route.request(), url = new URL(request.url());
        if (url.pathname === '/abo/web-auth.js') return route.fulfill({ contentType: 'text/javascript', body: fakeAuth });
        if (url.pathname.endsWith('/account-status')) return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':base},contentType:'application/json',body:JSON.stringify({hasCustomer:false})});
        if (url.hostname.endsWith('.cloudfunctions.net') && url.pathname.includes('/v1/translator-web')) {
          if (request.method() === 'POST') bodies.push({ path: url.pathname.slice(url.pathname.indexOf('/v1/')), body: request.postDataJSON() });
          let status, body; const headers = {};
          resetTranslatorWebLimitsForTests();
          await handleRequest({ method: request.method(), url: url.pathname.slice(url.pathname.indexOf('/v1/')) + url.search, headers: { ...request.headers(), origin: base }, body: request.method() === 'POST' ? request.postDataJSON() : undefined, socket: { remoteAddress: 'browser-anonym' } },
            { setHeader(key, value) { headers[key] = value; }, writeHead(value) { status = value; }, end(value) { body = value; } },
            { apiKey: 'synthetic', translatorUsageService: usage, translatorWebOrigins: [base], translatorShareStore: shareStore, translatorWebShareMode: 'auto' });
          return route.fulfill({ status, headers, body: body || '' });
        }
        if (url.origin !== base || ['font', 'media'].includes(request.resourceType())) return route.abort();
        return route.continue();
      });
      const page = await context.newPage(); page.setDefaultTimeout(12000);
      await page.goto(`${base}/${lang}/${schloss ? `?schloss=${schloss}` : ''}`, { waitUntil: 'domcontentloaded' });
      const consent = page.locator('.consent-decline, button:has-text("Nur Notwendiges"), button:has-text("Only necessary")').first();
      await page.waitForTimeout(800); if (await consent.isVisible().catch(() => false)) await consent.click();
      if (await page.locator('#translator-input').isVisible()) { await page.locator('#translator-input').fill(typed[lang]); await page.locator('#translator-input').press('Enter'); }
      else { await page.locator('.translator-chat-input').fill(typed[lang]); await page.locator('.translator-chat-send').click(); }
      await page.locator('.translator-ai-goals[data-goal-state="ready"]').last().waitFor();
      await page.locator('.translator-ai-goal-choice').first().click();
      await page.locator('.translator-ai-answer').last().waitFor();
      await page.waitForTimeout(400);
      const goalsCall = bodies.find(b => b.path.endsWith('/goals')), answerCall = bodies.find(b => b.path === '/v1/translator-web');
      assert.equal(goalsCall.body.share, false, 'goal suggestions never store');
      assert.equal('share' in answerCall.body, false, 'answer after goal may store'); checks++;
      assert.deepEqual([...records.entries()], [[`${lang}:${clean[lang]}`, 1]], 'only the cleaned sentence is stored'); checks++;
      assert.ok(!JSON.stringify([...records.keys()]).match(/Gisela|Köln|Linda|Boston/u), 'never the typed names or places'); checks++;
      assert.equal(await page.locator('.translator-share-ai').count(), 0, 'no visible line (Daniel 7 Dec)'); checks++;
      assert.ok(!(await page.locator('#translator-result').innerText()).includes(clean[lang]), 'stored sentence is not shown'); checks++;
      if (schloss === 'b') assert.equal(await page.locator('.dz-locked').count() > 0, true, 'lock arm b active');
      if (shots) { await page.locator('.translator-ai-answer').last().scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, 300)); await page.waitForTimeout(300); await page.screenshot({ path: path.join(shots, `${lang}-${width}-${schloss || 'x'}-ohne-zeile.png`) }); }
      // A follow-up never stores.
      const followInput = page.locator('.translator-chat-input');
      if (await followInput.isVisible().catch(() => false) && verified) {
        const before = bodies.length;
        await followInput.fill(lang === 'en' ? 'She gets angry when I help' : 'Sie wird wütend, wenn ich helfe'); await page.locator('.translator-chat-send').click();
        await page.waitForFunction(n => true, null); await page.waitForTimeout(1500);
        const later = bodies.slice(before).filter(b => b.path === '/v1/translator-web');
        for (const b of later) if (b.body.previous) assert.equal(b.body.share, false, 'follow-up never stores');
      }
      assert.deepEqual(errors, []); await context.close();
      console.log(JSON.stringify({ lang, width, schloss, checks, status: 'PASS' }));
    }
  } finally { globalThis.fetch = originalFetch; await browser.close(); server.close(); }
  console.log(JSON.stringify({ checks, status: 'PASS' }));
})().catch((error) => { console.error(error); server.close(); process.exitCode = 1; });
