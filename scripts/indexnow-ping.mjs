#!/usr/bin/env node
// IndexNow (Bing, Yandex, Seznam, Naver): meldet geänderte Adressen sofort (9. Dez 2026, SEO-Technik PR A).
// Schlüssel liegt öffentlich als /<key>.txt im Hauptordner (so verlangt es IndexNow, kein Geheimnis).
// Aufruf nach dem Live-Gang:
//   node scripts/indexnow-ping.mjs                  -> alle Sitemap-Adressen mit lastmod >= heute-2 Tage
//   node scripts/indexnow-ping.mjs --all            -> alle Sitemap-Adressen
//   node scripts/indexnow-ping.mjs URL [URL ...]    -> nur diese Adressen
//   --dry                                           -> nur anzeigen, nichts senden
import fs from 'node:fs';
const HOST = 'dementiacoachapp.com';
const keyFile = fs.readdirSync('.').find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error('IndexNow-Schlüsseldatei fehlt');
const key = keyFile.slice(0, -4);
const args = process.argv.slice(2);
const dry = args.includes('--dry');
const all = args.includes('--all');
let urls = args.filter((a) => a.startsWith('https://'));
if (!urls.length) {
  const xml = fs.readFileSync('sitemap.xml', 'utf8');
  const since = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
  urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]+)<\/lastmod>)?/g)]
    .filter((m) => all || (m[2] && m[2] >= since)).map((m) => m[1]);
}
urls = urls.filter((u) => new URL(u).host === HOST);
console.log(`IndexNow: ${urls.length} Adressen`);
if (dry || !urls.length) process.exit(0);
for (let i = 0; i < urls.length; i += 10000) {
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key, keyLocation: `https://${HOST}/${keyFile}`, urlList: urls.slice(i, i + 10000) }),
  });
  console.log(`IndexNow: Antwort ${res.status} ${res.statusText}`);
  if (res.status >= 400) process.exitCode = 1;
}
