// Entfernt Gesundheits- und Medizinbezüge aus den Alltagstricks im Situations-Katalog (Daniel 7. Dez 2026:
// „keine Gesundheits Tipps / Medizin Tipps … nirgends“).
// - Trick „zaehne-pruefen“ (Zähne/Prothese auf Druckstellen prüfen) fällt aus allen Katalog-Listen der Situationen;
//   die Seite selbst heißt jetzt „Fester Platz für Becher, Bürste und Prothese“ (alltagstricks/sources.json).
// - „Kräftiger würzen“ verliert den Satz über den Geschmackssinn im Alter.
// Danach werden clinicalSHA256 und dataHash aller geprüften Ansichten neu berechnet (seo-generator-guard). Idempotent.
// Aufruf: node scripts/apply-trick-med-fixes.mjs .   (danach node scripts/build-alltagstricks.mjs .)
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const root = path.resolve(process.argv[2] || '.');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const REMOVE = 'zaehne-pruefen';
const textSwaps = [
  ['Würze ruhig etwas kräftiger, zum Beispiel mit Kräutern. Im Alter schmeckt man oft weniger.', 'Würze ruhig etwas kräftiger, zum Beispiel mit Kräutern. Das Essen duftet dann mehr.'],
  ['<span>Zähne und Prothese nachsehen</span>', '<span>Fester Platz für Becher, Bürste und Prothese</span>'],
];

// Entfernt Trick-Objekte {id: REMOVE, href: /alltagstricks/…} aus jedem Array, ersetzt die alten Texte.
const clean = v => {
  if (Array.isArray(v)) return v.filter(x => !(x && typeof x === 'object' && x.id === REMOVE && String(x.href || '').startsWith('/alltagstricks/'))).map(clean);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)]));
  if (typeof v === 'string') return textSwaps.reduce((s, [a, b]) => s.split(a).join(b), v);
  return v;
};

const skipDirs = new Set(['.git', 'node_modules', 'scripts', 'docs', 'intern', 'alltagstricks']);
const files = [];
const walk = dir => {
  for (const d of fs.readdirSync(path.join(root, dir), {withFileTypes: true})) {
    const rel = dir ? `${dir}/${d.name}` : d.name;
    if (d.isDirectory()) { if (!skipDirs.has(d.name)) walk(rel); }
    else if (/\.(html|js|json)$/.test(d.name)) files.push(rel);
  }
};
walk('');

const jsonScript = /(<script type="application\/(?:ld\+)?json"[^>]*>)([\s\S]*?)(<\/script>)/g;
let changed = 0;
for (const f of files) {
  const src = read(f);
  let out = src;
  if (f.endsWith('.html')) {
    out = out.replace(jsonScript, (all, a, body, c) => {
      if (!body.includes(REMOVE) && !textSwaps.some(([x]) => body.includes(x))) return all;
      let data; try { data = JSON.parse(body); } catch { return all; }
      return a + JSON.stringify(clean(data)) + c;
    });
    for (const [a, b] of textSwaps) out = out.split(a).join(b);
  } else if (f.endsWith('.json') && (src.includes(`"${REMOVE}"`) || textSwaps.some(([x]) => src.includes(x)))) {
    const data = JSON.parse(src);
    const indent = /^\{\n( +)/.exec(src)?.[1].length || 0;
    out = JSON.stringify(clean(data), null, indent || undefined) + (src.endsWith('\n') ? '\n' : '');
  }
  if (out !== src) { fs.writeFileSync(path.join(root, f), out); changed++; }
}

// clinicalSHA256 und dataHash wie scripts/apply-situation-med-fixes.mjs.
const sha = s => createHash('sha256').update(s).digest('hex');
const clinicalFields = ['says','variants','keywords','short','meanings','avoid','phrases','next','safety','safetyOnly','safetyFirst','urgentLead','selfCare','meaningTitle','phrasesTitle','safetyTitle','retry','goals'];
const clinicalHash = e => sha(JSON.stringify({...Object.fromEntries(clinicalFields.filter(k => k in e).map(k => [k, e[k]])), trickTexts: (e.tricks || []).map(t => Object.fromEntries(['id','title','text'].map(k => [k, t[k] ?? null])))}));
const readyFile = 'content/ready-situations.de.json';
const ready = JSON.parse(read(readyFile));
for (const e of ready) {
  if (e.page?.clinicalSHA256) e.page.clinicalSHA256 = clinicalHash(e);
  const m = read(e.page.path.slice(1)).match(/<script\b[^>]*id=["']translator-data["'][^>]*>([\s\S]*?)<\/script>/i);
  e.view.bindings.dataHash = sha(JSON.stringify(JSON.parse(m[1])));
}
fs.writeFileSync(path.join(root, readyFile), JSON.stringify(ready, null, 2) + '\n');

const left = files.filter(f => { const s = read(f); return s.includes('Zähne und Prothese nachsehen') || s.includes('Im Alter schmeckt man oft weniger'); });
console.log(JSON.stringify({files: files.length, changed, left}));
if (left.length) process.exitCode = 1;
