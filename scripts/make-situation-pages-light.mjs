// Leichte Situationsseiten (SEO 8. Dez 2026, Daniel „Alle 4 Schritte“, Schritt 4).
// Die alten deutschen Situationsseiten trugen den ganzen Katalog (77 Einträge, ~390 KB JSON, ~104 KB gezippt pro Seite).
// Wie die 71 leichten Seiten (build-situationen-mehr.mjs) tragen sie jetzt nur ihren eigenen Eintrag und ihre eigene Route.
// Zusätzlich bleiben die Sicherheits- und Entlastungs-Einträge (safetyOnly/selfCare, ~12 KB) im Katalog, damit getippte
// Notfall- und Überlastungs-Sätze auf jeder Seite gleich erkannt werden wie auf /de/.
// Quelle des vollen Katalogs: de/index.html (bleibt voll, dort wird frei getippt). Die Vorlage
// de/demenz-uebersetzer/ich-nehme-keine-tabletten.html bleibt ebenfalls voll (Vorlage für build-situationen-mehr.mjs).
// Schreibt je Seite den neuen dataHash in content/ready-situations.de.json (seo-generator-guard prüft ihn).
// Idempotent. Läuft am Ende von build-situationen-7dec.mjs; nach jedem Lauf, der den vollen Katalog in Seiten schreibt, erneut ausführen.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const dataPattern = /(<script type="application\/json" id="translator-data">)([\s\S]*?)(<\/script>)/;
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const KEEP_FULL = new Set(['de/index.html', 'de/demenz-uebersetzer/ich-nehme-keine-tabletten.html']);

const full = JSON.parse(read('de/index.html').match(dataPattern)[2]);
if (!Array.isArray(full.entries) || full.entries.length < 50) throw new Error('de/index.html: full catalog expected');
const shared = full.entries.filter(e => e.safetyOnly || e.selfCare);
const readyFile = 'content/ready-situations.de.json';
const ready = JSON.parse(read(readyFile));
let changed = 0, bytesBefore = 0, bytesAfter = 0;
for (const e of ready) {
  const rel = e.page?.path?.slice(1);
  if (!rel || e.page.lightData || KEEP_FULL.has(rel) || !fs.existsSync(path.join(root, rel))) continue;
  const html = read(rel);
  const m = html.match(dataPattern);
  if (!m) throw new Error(`No translator-data: ${rel}`);
  const data = JSON.parse(m[2]);
  // Eintrag, Routen und Grunddaten immer frisch aus dem vollen Katalog von de/index.html (dort pflegen die Builder sie).
  const own = full.entries.find(x => x.key === e.key) || data.entries.find(x => x.key === e.key);
  if (!own) throw new Error(`Own entry ${e.key} missing for ${rel}`);
  const entries = [own, ...shared.filter(x => x.key !== own.key)];
  const keys = new Set(entries.map(x => x.key));
  const light = {...full, entries, generatorRoutes: (full.generatorRoutes || []).filter(r => keys.has(r.key))};
  if (!light.generatorRoutes.some(r => r.key === e.key && r.path === e.page.path)) throw new Error(`Own route missing: ${rel}`);
  const json = JSON.stringify(light);
  if (json.includes('<')) throw new Error(`Unexpected < in app data: ${rel}`);
  const next = html.replace(dataPattern, (_, a, _b, c) => a + json + c);
  bytesBefore += m[2].length; bytesAfter += json.length;
  if (next !== html) { fs.writeFileSync(path.join(root, rel), next); changed++; }
  e.view.bindings.dataHash = sha(json);
}
fs.writeFileSync(path.join(root, readyFile), JSON.stringify(ready, null, 2) + '\n');
console.log(JSON.stringify({changed, kbBefore: Math.round(bytesBefore / 1024), kbAfter: Math.round(bytesAfter / 1024)}));
