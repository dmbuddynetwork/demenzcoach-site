#!/usr/bin/env node
// Setzt <lastmod> je Sitemap-Adresse: Datum der letzten Änderung der Datei (Git),
// geänderte, noch nicht committete Dateien bekommen das heutige Datum. Idempotent.
// Aufruf vor dem Push: node scripts/sitemap-lastmod.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const dirty = new Set(git('status', '--porcelain').split('\n').filter(Boolean).map((l) => l.slice(3)));
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const fileFor = (loc) => {
  let p = new URL(loc).pathname.replace(/^\//, '');
  if (p === '' ) p = 'index.html';
  if (p.endsWith('/')) p += 'index.html';
  return fs.existsSync(p) ? p : null;
};
let xml = fs.readFileSync('sitemap.xml', 'utf8');
let n = 0;
xml = xml.replace(/(<loc>([^<]+)<\/loc>)(\s*<lastmod>[^<]*<\/lastmod>)?/g, (m, locTag, loc) => {
  const f = fileFor(loc);
  if (!f) return locTag;
  const date = dirty.has(f) ? today : (git('log', '-1', '--format=%cs', '--', f) || today);
  n++;
  return `${locTag}\n    <lastmod>${date}</lastmod>`;
});
fs.writeFileSync('sitemap.xml', xml);
console.log(`sitemap-lastmod: ${n} Adressen mit lastmod`);
