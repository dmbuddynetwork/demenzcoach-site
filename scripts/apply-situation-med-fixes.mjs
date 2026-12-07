// Entfernt Gesundheits- und Medizinbezüge aus den festen Situations-Antworten (Daniel 7. Dez 2026:
// „keine Gesundheits Tipps / Medizin Tipps … Wir dürfen kein Medizinprodukt sein“).
// Quelle: content/situation-med-fixes.de.json (nur geänderte Felder je Eintrag/Gefühl).
// Ersetzt jeden alten Text 1:1 durch den neuen – in allen Seiten (Katalog translator-data, Antwort-Fragment),
// content/ready-situations.de.json (Eintrag + geprüfte Ansicht), Plan-Daten und Vorschau-Kopien –
// und schreibt danach alle dataHash-Werte neu (seo-generator-guard). Idempotent.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const root = path.resolve(process.argv[2] || '.');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const fixes = JSON.parse(read('content/situation-med-fixes.de.json'));
const readyFile = 'content/ready-situations.de.json';
const ready = JSON.parse(read(readyFile));
// Alte Texte: aus einer früheren Fassung (MED_BASE_READY / MED_BASE_PAGE), sonst aus dem aktuellen Stand.
const base = process.env.MED_BASE_READY ? JSON.parse(fs.readFileSync(process.env.MED_BASE_READY, 'utf8')) : ready;
const byKey = new Map(base.map(e => [e.key, e]));
const dataPattern = /(<script type="application\/json" id="translator-data">)([\s\S]*?)(<\/script>)/;
const catalog = JSON.parse((process.env.MED_BASE_PAGE ? fs.readFileSync(process.env.MED_BASE_PAGE, 'utf8') : read('de/demenz-uebersetzer/wer-sind-sie.html')).match(dataPattern)[2]);

const pairs = [];
const add = (a, b) => { if (typeof a === 'string' && typeof b === 'string' && a !== b && a.length >= 20) pairs.push([a, b]); };
const fields = (old, ch) => {
  for (const [f, v] of Object.entries(ch)) {
    if (f === 'formal' || f === 'retry') continue;
    if (Array.isArray(v)) v.forEach((n, i) => add(old[f]?.[i], n)); else add(old[f], v);
  }
};
for (const [key, ch] of Object.entries(fixes.entries)) {
  const e = byKey.get(key) || catalog.entries.find(x => x.key === key);
  if (!e) throw new Error(`Unknown entry ${key}`);
  fields(e, ch);
  for (const [f, v] of Object.entries(ch.retry || {})) add(e.retry?.[f], v);
  // Sie-Form der geänderten Sätze (Schlüssel und Wert der formal-Liste).
  (ch.phrases || []).forEach((n, i) => { const o = e.phrases[i]; if (o !== n) add(catalog.formal[o], ch.formal?.[n]); });
}
for (const [id, ch] of Object.entries(fixes.feelings || {})) {
  const f = catalog.feelings.find(x => x.id === id);
  if (!f) throw new Error(`Unknown feeling ${id}`);
  fields(f, ch);
}
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const jsonEsc = s => JSON.stringify(s).slice(1, -1);
// Wie translator.js quietCalls: Nummern in Hinweisen als tel:-Links.
const calls = [[/\b112\b/, '112'], [/\b110\b/, '110'], [/116 117/, '116117'], [/0800 111 0 111/, '08001110111']];
const linked = s => { let out = '', rest = s; for (;;) { const hits = calls.map(([re, tel]) => ({tel, m: re.exec(rest)})).filter(h => h.m).sort((x, y) => x.m.index - y.m.index); if (!hits.length) return out + esc(rest); const {tel, m} = hits[0]; out += esc(rest.slice(0, m.index)) + `<a class="translator-call-link" href="tel:${tel}">${esc(m[0])}</a>`; rest = rest.slice(m.index + m[0].length); } };
const forms = ([a, b]) => [[a, b], [esc(a), esc(b)], [jsonEsc(a), jsonEsc(b)], [jsonEsc(esc(a)), jsonEsc(esc(b))], ...(linked(a) !== esc(a) ? [[linked(a), linked(b)], [jsonEsc(linked(a)), jsonEsc(linked(b))]] : [])];
const seen = new Set();
const all = pairs.flatMap(forms).filter(([a]) => a.length && !seen.has(a) && seen.add(a)).sort((x, y) => y[0].length - x[0].length);
// Ist der neue Text der alte plus Zusatz, nur dort ersetzen, wo der Zusatz noch fehlt (idempotent).
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const swap = (text, a, b) => {
  if (b.startsWith(a)) {
    const re = new RegExp(reEsc(a) + '(?!' + reEsc(b.slice(a.length)) + ')', 'g');
    let n = 0; const out = text.replace(re, () => { n++; return b; }); return [out, n];
  }
  const n = text.split(a).length - 1; return [n ? text.split(a).join(b) : text, n];
};

const skipDirs = new Set(['.git', 'node_modules', 'scripts', 'docs', 'intern']);
const skipFiles = new Set(['content/situation-med-fixes.de.json']);
const files = [];
const walk = dir => {
  for (const d of fs.readdirSync(path.join(root, dir), {withFileTypes: true})) {
    const rel = dir ? `${dir}/${d.name}` : d.name;
    if (d.isDirectory()) { if (!skipDirs.has(d.name)) walk(rel); }
    else if (/\.(html|js|json)$/.test(d.name) && !skipFiles.has(rel)) files.push(rel);
  }
};
walk('');
let changedFiles = 0, replaced = 0;
for (const f of files) {
  const src = read(f);
  let out = src;
  for (const [a, b] of all) if (out.includes(a)) { const [o, n] = swap(out, a, b); out = o; replaced += n; }
  if (out !== src) { fs.writeFileSync(path.join(root, f), out); changedFiles++; }
}

// Formal-Liste: neue Sätze ergänzen, falls ein Katalog sie noch nicht kennt.
const formalAdd = Object.assign({}, ...Object.values(fixes.entries).map(c => c.formal || {}));
const sha = s => createHash('sha256').update(s).digest('hex');
for (const f of files.filter(f => f.endsWith('.html'))) {
  const html = read(f);
  const m = html.match(dataPattern);
  if (!m) continue;
  const data = JSON.parse(m[2]);
  if (!data.formal || !data.entries?.some(e => fixes.entries[e.key])) continue;
  let dirty = false;
  for (const [k, v] of Object.entries(formalAdd)) if (data.formal[k] !== v && data.entries.some(e => e.phrases?.includes(k))) { data.formal[k] = v; dirty = true; }
  if (dirty) fs.writeFileSync(path.join(root, f), html.replace(dataPattern, (_, a, _b, c) => a + JSON.stringify(data) + c));
}

// dataHash jeder geprüften Ansicht = Katalog ihrer Seite; clinicalSHA256 = geprüfte Inhalte (wie build-ready-situations.mjs).
const clinicalFields = ['says','variants','keywords','short','meanings','avoid','phrases','next','safety','safetyOnly','safetyFirst','urgentLead','selfCare','meaningTitle','phrasesTitle','safetyTitle','retry','goals'];
const clinicalHash = e => sha(JSON.stringify({...Object.fromEntries(clinicalFields.filter(k => k in e).map(k => [k, e[k]])), trickTexts: (e.tricks || []).map(t => Object.fromEntries(['id','title','text'].map(k => [k, t[k] ?? null])))}));
const next = JSON.parse(read(readyFile));
for (const e of next) {
  if (e.page?.clinicalSHA256) e.page.clinicalSHA256 = clinicalHash(e);
  const html = read(e.page.path.slice(1));
  const m = html.match(/<script\b[^>]*id=["']translator-data["'][^>]*>([\s\S]*?)<\/script>/i);
  e.view.bindings.dataHash = sha(JSON.stringify(JSON.parse(m[1])));
}
fs.writeFileSync(path.join(root, readyFile), JSON.stringify(next, null, 2) + '\n');

const left = [];
for (const f of files) { const s = read(f); for (const [a, b] of pairs) if (s.includes(a) && !b.includes(a)) left.push(`${f}: ${a.slice(0, 50)}`); else if (b.startsWith(a) && swap(s, a, b)[1]) left.push(`${f}: ${a.slice(0, 50)}`); }
console.log(JSON.stringify({pairs: pairs.length, changedFiles, replaced, left: left.length}));
if (left.length) { console.error(left.slice(0, 20).join('\n')); process.exitCode = 1; }
