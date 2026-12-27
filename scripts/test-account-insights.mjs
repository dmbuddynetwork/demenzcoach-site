import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const code = await readFile(new URL('../abo/account-insights.js', import.meta.url), 'utf8');
const { startAccountInsights, sourceCategory } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const endpoint = 'https://europe-west1-dementica-df17b.cloudfunctions.net/accountInsights';
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
function fixture({ informed = true, granted = false, anonymous = false, blockedStorage = false } = {}) {
  const store = new Map(), requests = [], handlers = new Map();
  if (informed) store.set('demenzcoach.accountAnalyticsConsent.v1', 'granted');
  let consent = granted, observer, resolveToken;
  const user = { uid: 'synthetic-owner', isAnonymous: anonymous, getIdToken: async () => 'synthetic-token' };
  const auth = { currentUser: user };
  const host = { location: new URL('https://dementiacoachapp.com/de/?utm_medium=email&patient=private'), document: { referrer: '' },
    DemenzConsent: { statistics: () => consent },
    localStorage: { getItem: key => store.get(key) ?? null, setItem(key, value) { if (blockedStorage) throw Error('blocked'); store.set(key, value); } },
    addEventListener(name, callback) { handlers.set(name, callback); },
    fetch: async (url, options) => { requests.push({ url, ...options, body: JSON.parse(options.body) }); return { status: 204 }; }
  };
  const controller = startAccountInsights({ host, auth, sdk: { onIdTokenChanged(_, callback) { observer = callback; } }, endpoint });
  return { host, auth, requests, controller, emit: (name, detail) => handlers.get(name)?.({ detail }),
    setConsent(value) { consent = value; handlers.get('demenz-analytics-consent-changed')?.(); },
    deferToken() { let first = true; user.getIdToken = () => { if (!first) return Promise.resolve('synthetic-token'); first = false; return new Promise(resolve => { resolveToken = resolve; }); }; return () => resolveToken('synthetic-token'); },
    observe() { observer(); } };
}
test('no consent and anonymous accounts never produce account observations', async () => {
  for (const options of [{}, { granted: true, anonymous: true }]) {
    const f = fixture(options); f.emit('demenz-account-registered'); await tick(); assert.equal(f.requests.length, 0);
  }
});
test('only bounded metadata is sent; refreshes deduplicate and old accounts stay unknown', async () => {
  const f = fixture({ granted: true }); await tick(); f.observe(); await tick();
  assert.equal(f.requests.length, 1); const body = f.requests[0].body;
  assert.equal(body.event, 'seen'); assert.equal(body.source, 'newsletter');
  assert.equal(body.platform, 'web'); assert.equal(body.environment, 'production');
  assert.equal(JSON.stringify(body).includes('private'), false);
  f.emit('demenz-account-milestone', 'arbitrary care text'); await tick(); assert.equal(f.requests.length, 1);
  f.emit('demenz-account-registered'); await tick(); assert.equal(f.requests.at(-1).body.event, 'registered');
});
test('withdrawal removes platform observations and regrant uses a new epoch', async () => {
  const f = fixture({ granted: true }); await tick(); const epoch = f.requests[0].body.consentEpoch;
  f.setConsent(false); await tick(); assert.equal(f.requests.at(-1).method, 'DELETE');
  assert.equal(f.requests.at(-1).body.consentEpoch, epoch);
  f.emit('demenz-account-milestone', 'success'); await tick(); const count = f.requests.length;
  f.setConsent(true); await tick(); assert.equal(f.requests.length, count + 1);
  assert.ok(f.requests.at(-1).body.consentEpoch > epoch);
});
test('withdrawal or account change while token is pending suppresses the send', async () => {
  for (const logout of [false, true]) {
    const f = fixture({ granted: true }); await tick(); const release = f.deferToken();
    f.emit('demenz-account-milestone', 'success');
    if (logout) f.auth.currentUser = { uid: 'other', isAnonymous: false }; else f.setConsent(false);
    release(); await tick(); assert.equal(f.requests.filter(r => r.method === 'POST').length, 1);
  }
});
test('storage failures never prevent optional measurement or account access', async () => {
  const f = fixture({ granted: true, blockedStorage: true }); await tick(); assert.equal(f.requests.length, 1);
});
test('campaigns and referrers become categories, never raw identifiers', () => {
  const location = new URL('https://dementiacoachapp.com/de/');
  assert.equal(sourceCategory(location, 'https://www.google.de/search?q=private'), 'search');
  assert.equal(sourceCategory(location, 'https://dementiacoachapp.com/private'), 'unknown');
  assert.equal(sourceCategory(location, 'bad-url'), 'unknown');
  assert.equal(sourceCategory(new URL(location + '?utm_medium=cpc&patient=private')), 'paid');
});

test('old statistics consent alone never enables account-linked measurement', async () => {
  const f = fixture({ granted: true, informed: false }); await tick();
  f.emit('demenz-account-registered'); await tick(); assert.equal(f.requests.length, 0);
});
