import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';
const source = await readFile(new URL('../abo/ki-freigabe.js', import.meta.url), 'utf8');
function fixture(enabled, language = 'de') {
  const host = { DEMENZ_ABO_CONFIG: { translatorGate: { enabled } }, document: { readyState: 'loading', documentElement: { lang: language }, addEventListener() {} }, addEventListener() {} };
  // No dynamic-import callback: auth cannot initialize, which exercises its
  // real failure path without creating users or requesting any model response.
  runInContext(source, createContext({ window: host }));
  return host.DemenzKiFreigabe;
}
test('a new client retains the access handshake when Firebase authentication cannot initialize', async () => {
  const value = await fixture(true).requestContext({ requestID: 'synthetic-operation' });
  assert.equal(value['X-Translator-Access-Contract'], 'signup-bonus-v1');
  assert.equal(value['X-Translator-Request-ID'], 'synthetic-operation');
  assert.equal(value.Authorization, undefined);
});
test('disabled clients retain the existing legacy transport without a handshake', async () => {
  assert.equal(Object.keys(await fixture(false).requestContext({ requestID: 'synthetic-operation' })).length, 0);
});
test('regional English uses the English signup and account return path', () => {
  for (const locale of ['en', 'en-US', 'en-GB']) assert.equal(fixture(false, locale).returnPath(), '/en/dementia-translator/');
  assert.equal(fixture(false, 'de-DE').returnPath(), '/de/');
});
test('parallel and back-to-back access checks share one request (28 Nov 2026: 2-3 checks per page hit the 30/10 min limit)', async () => {
  let calls = 0;
  const host = { DEMENZ_ABO_CONFIG: { translatorGate: { enabled: true } }, document: { readyState: 'loading', documentElement: { lang: 'de' }, addEventListener() {} }, addEventListener() {},
    fetch: async () => { calls += 1; return { ok: true, json: async () => ({ enabled: true, needsSession: true, contract: 'signup-bonus-v1' }) }; } };
  runInContext(source, createContext({ window: host, AbortSignal }));
  const gate = host.DemenzKiFreigabe;
  const [a, b] = await Promise.all([gate.refresh(), gate.refresh()]);
  assert.equal(calls, 1);
  assert.deepEqual(a, b);
  await gate.refresh();
  assert.equal(calls, 1, 'a check right after the first one reuses it');
});
test('a failed access check is not reused', async () => {
  let calls = 0;
  const host = { DEMENZ_ABO_CONFIG: { translatorGate: { enabled: true } }, document: { readyState: 'loading', documentElement: { lang: 'de' }, addEventListener() {} }, addEventListener() {},
    fetch: async () => { calls += 1; return { ok: false, status: 429, json: async () => ({}) }; } };
  runInContext(source, createContext({ window: host, AbortSignal }));
  await assert.rejects(host.DemenzKiFreigabe.refresh());
  await assert.rejects(host.DemenzKiFreigabe.refresh());
  assert.equal(calls, 2);
});
