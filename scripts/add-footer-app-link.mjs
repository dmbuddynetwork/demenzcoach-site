// Fußbereich: Link auf /de/app/ in jeder deutschen Fußleiste „Weitere Seiten“ (SEO 8. Dez 2026, Daniel „Alle 4 Schritte“).
// Grund: /de/app/ rankt für „demenz app“ auf Platz 11 und hatte nur einen internen Link.
// Fügt den Link nach „Ratgeber“ ein, sonst vor „Impressum“. Idempotent. Die Builder (alltagstricks, hub, ratgeber-app,
// simulator) haben den Link schon im Template; dieses Skript deckt die kopierten Seiten ab (Situationen, /de/, Übersicht).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const skip = new Set(['.git', 'node_modules', 'intern', 'docs', 'scripts', 'framework', 'vorschau', 'legacy', 'en']);
// Alte Kopien unter /demenz-uebersetzer/ leiten per 301 auf /de/ weiter und bleiben unverändert.
const skipRel = new Set(['demenz-uebersetzer']);
const link = '<a href="/de/app/">Demenz Coach App</a>';
let changed = 0;
const walk = dir => {
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (skip.has(e.name) || skipRel.has(path.relative(root, p))) continue;
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.html')) fix(p);
  }
};
const fix = file => {
  const html = fs.readFileSync(file, 'utf8');
  const next = html.replace(/(<nav aria-label="Weitere Seiten">)([\s\S]*?)(<\/nav>)/, (all, open, body, close) => {
    if (body.includes('href="/de/app/"')) return all;
    const after = body.match(/([ \t]*)<a href="\/de\/ratgeber\/">[^<]*<\/a>\n?/);
    if (after) return open + body.replace(after[0], after[0] + (after[0].endsWith('\n') ? `${after[1]}${link}\n` : link)) + close;
    const before = body.match(/([ \t]*)<a href="\/impressum\.html">/);
    if (before) return open + body.replace(before[0], `${before[1]}${link}\n${before[0]}`) + close;
    return all;
  });
  if (next !== html) { fs.writeFileSync(file, next); changed++; }
};
walk(root);
console.log(`Fußleisten mit App-Link ergänzt: ${changed}`);
