#!/usr/bin/env node
// SEO-Plan 7. Dez 2026 (Daniel, Karte „1 bis 5 plus Wort Demenzkranke“).
// Idempotent: Titel/Beschreibungen, Weihnachtslink im Footer, interne Links ohne 301.
// Der sichtbare Seitentext bleibt unverändert („Mensch mit Demenz“); „Demenzkranke“ nur in Titel und Meta.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const rel = (p) => path.relative(root, p).split(path.sep).join('/');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const write = (f, s) => fs.writeFileSync(path.join(root, f), s);
const changed = new Set();

// 1) Titel und Beschreibungen (nur <head>: title, og:, twitter:, JSON-LD).
const meta = {
  'de/ratgeber/demenz-fragt-nach-verstorbener-mutter.html': ['Demenzkranke fragt nach der verstorbenen Mutter – was sagen?', 'Wenn Demenzkranke nach der verstorbenen Mutter fragen: was dahintersteckt, ruhige Sätze ohne Streit und was du besser vermeidest.'],
  'de/ratgeber/demenz-nach-hause-was-sagen.html': ['Demenzkranke will nach Hause – warum, und was sagen?', 'Warum wollen Demenzkranke nach Hause, obwohl sie zu Hause sind? Mögliche Gründe, ruhige Sätze zum Vorlesen und kleine Schritte, die beruhigen.'],
  'de/ratgeber/demenz-diebstahlvorwuerfe.html': ['Demenzkranke beschuldigt dich des Diebstahls – was sagen?', '„Du hast mich bestohlen!“ Wenn Demenzkranke Angehörige beschuldigen: woher der Vorwurf kommt, ruhige Sätze ohne Streit und wie ihr gemeinsam sucht.'],
  'de/ratgeber/demenz-will-sich-nicht-waschen.html': ['Demenzkranke will sich nicht waschen – was hilft?', 'Wenn Demenzkranke Waschen oder Duschen verweigern: was dahinterstecken kann, Sätze, die Druck nehmen, und kleine Tricks für mehr Ruhe im Bad.'],
  'de/ratgeber/pflegende-angehoerige-ueberfordert.html': ['Demenz: Angehörige überfordert – was jetzt hilft', 'Pflege bei Demenz überfordert dich? Was dir jetzt hilft, wie du um Hilfe bittest und wo pflegende Angehörige Entlastung finden.'],
  'de/demenz-uebersetzer/du-hast-mein-geld-gestohlen.html': ['„Du hast mein Geld gestohlen“ – Demenzkranke beschuldigt dich', 'Warum Demenzkranke Geld verstecken und dann Diebstahl vorwerfen. Ruhige Sätze ohne Rechtfertigung und Tricks, damit weniger verloren geht.'],
  'de/demenz-uebersetzer/ich-habe-noch-nichts-gegessen.html': ['Demenzkranke sagt „Ich habe nichts gegessen“ – was tun?', 'Warum Demenzkranke das Essen vergessen und immer wieder Hunger haben. Ruhige Antworten statt Beweise und Tricks für Mahlzeiten im Alltag.'],
  'de/demenz-uebersetzer/ich-muss-noch-einkaufen.html': ['„Ich muss noch einkaufen“ – was Demenzkranken antworten?', 'Wenn Demenzkranke dringend einkaufen wollen: was hinter dem Satz stecken kann, ruhige Antworten ohne Streit und kleine Aufgaben, die helfen.'],
  'de/demenz-uebersetzer/ich-will-das-ausziehen.html': ['Warum ziehen sich Demenzkranke aus? Gründe und was hilft', 'Warum zieht sich ein Mensch mit Demenz immer wieder aus, auch vor anderen? Mögliche Gründe, ruhige Sätze und kleine Tricks für den Alltag.'],
  'de/demenz-uebersetzer/ich-bin-doch-nicht-dement.html': ['„Ich bin doch nicht dement!“ – merken Demenzkranke es?', 'Merken Demenzkranke, dass sie dement sind? Was hinter „Ich bin doch nicht dement!“ steckt und wie du antwortest, ohne zu streiten.'],
  'en/dementia-translator/i-havent-eaten-all-day.html': ['Dementia: “I haven’t eaten all day” – calm replies that help', 'Why a person with dementia says they have not eaten, even after a meal. Calm replies instead of proof, plus small mealtime tricks.'],
  'en/dementia-translator/ive-already-eaten.html': ['Dementia: “I’ve already eaten” – what to say at mealtimes', 'When a person with dementia refuses food and says they have already eaten: what may be behind it, gentle replies and mealtime tricks.'],
  'en/dementia-translator/i-dont-want-to-go-to-bed.html': ['Dementia: “I don’t want to go to bed” – gentle replies', 'Why a person with dementia resists going to bed in the evening. Gentle replies, a calm routine and small tricks for the night.'],
  'de/demenz-uebersetzer/wer-sind-sie.html': ['Demenz: Mutter erkennt mich nicht mehr – was sagen?', 'Wenn Demenzkranke ihre Angehörigen nicht mehr erkennen: warum das passiert, wie du dich ruhig vorstellst und was dir selbst in dem Moment hilft.'],
  'de/demenz-uebersetzer/da-ist-jemand-im-zimmer.html': ['Demenzkranke sehen Menschen, die nicht da sind – was tun?', 'Ein Mensch mit Demenz sieht Personen oder Tiere, die nicht da sind? Ruhige Sätze, was im Raum hilft und wann du ärztlichen Rat holen solltest.'],
  'de/demenz-uebersetzer/ich-bleibe-heute-im-bett.html': ['Demenzkranke will nicht aufstehen – was hilft morgens?', 'Demenzkranke will morgens nicht aus dem Bett? Was dahinterstecken kann, ruhige Sätze ohne Druck und kleine Schritte, um in den Tag zu kommen.'],
  'de/demenz-uebersetzer/hilfe-hilfe-rufen.html': ['Demenzkranke ruft ständig „Hilfe“ – warum, und was hilft?', 'Warum rufen Demenzkranke immer wieder um Hilfe? Welche Bedürfnisse dahinterstecken können, wie du ruhig reagierst und wann du ärztlich nachfragst.'],
  'de/demenz-uebersetzer/lass-mich-in-ruhe.html': ['„Lass mich in Ruhe!“ – wenn Demenzkranke dich abwehren', 'Wenn Demenzkranke dich wegschicken oder böse werden: was hinter der Abwehr stecken kann, ruhige Sätze zum Ausprobieren und wann du Hilfe holst.'],
  'de/demenz-uebersetzer/ich-will-nicht-ins-bett.html': ['Demenzkranke will nicht ins Bett – was hilft am Abend?', 'Ein Mensch mit Demenz will abends nicht schlafen gehen? Was hinter dem Satz stecken kann, ruhige Sätze und kleine Abendrituale, die helfen können.'],
  'de/weihnachten-mit-demenz/index.html': ['Weihnachten mit Demenz: Was sage ich? Tipps und Beschäftigung', 'Weihnachten mit Demenzkranken in der Familie: sofort ruhige Worte für schwierige Momente, 6 Tricks für ein ruhiges Fest und Ideen zur Beschäftigung.'],
};
const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
for (const [file, [title, desc]] of Object.entries(meta)) {
  let h = read(file);
  const end = h.indexOf('</head>');
  let head = h.slice(0, end);
  const fullTitle = /<title>([^<]*)<\/title>/.exec(head)[1];
  const suffixAt = fullTitle.lastIndexOf(' | ');
  const oldCore = suffixAt > 0 ? fullTitle.slice(0, suffixAt) : fullTitle;
  const oldDesc = /<meta name="description" content="([^"]*)"/.exec(head)[1];
  if (oldCore !== title) head = head.split(oldCore).join(title);
  const newDesc = escAttr(desc);
  if (oldDesc !== newDesc) head = head.split(oldDesc).join(newDesc);
  const out = head + h.slice(end);
  if (out !== h) { write(file, out); changed.add(file); }
}

// 2) Weihnachtsseite im Footer aller deutschen Seiten verlinken.
const xmas = '<a href="/de/weihnachten-mit-demenz/">Weihnachten mit Demenz</a>';
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  if (e.isDirectory()) return ['.git', 'node_modules', 'vorschau', 'spinoff', 'framework', 'intern', 'debby-preview'].includes(e.name) ? [] : walk(p);
  return e.name.endsWith('.html') ? [rel(p)] : [];
});
const all = walk(root);
const german = all.filter((f) => /^(de\/|alltagstricks\/)/.test(f) && !f.startsWith('de/weihnachten-mit-demenz/'));
for (const file of german) {
  let h = read(file);
  if (h.includes(`<footer`) && !/<footer[\s\S]*weihnachten-mit-demenz\/"[\s\S]*<\/footer>/.test(h)) {
    const out = h
      .replace(/(<footer class="e-footer">[\s\S]*?<a href="\/de\/ratgeber\/">Ratgeber<\/a>)/, `$1\n        ${xmas}`)
      .replace(/(<footer class="site-footer">[\s\S]*?<a href="\/de\/ratgeber\/">Alle Ratgeber<\/a>)/, `$1 ${xmas}`);
    if (out !== h) { write(file, out); changed.add(file); }
  }
}

// 3) Interne Links ohne 301: /ratgeber/… und /demenz-uebersetzer/<satz>.html → /de/….
const routes = JSON.parse(read('german-situation-routes.json')).pages;
const map = new Map();
for (const r of routes) for (const a of [r.from, ...(r.aliases || [])]) map.set(a, r.to);
for (const f of fs.readdirSync(path.join(root, 'de/ratgeber'))) if (f.endsWith('.html')) map.set(`/ratgeber/${f}`, `/de/ratgeber/${f === 'index.html' ? '' : f}`);
map.set('/ratgeber/', '/de/ratgeber/');
const skip = /^(ratgeber\/|demenz-uebersetzer\/[^/]+\.html$|index(-[a-z]+)?\.html$)/;
for (const file of all) {
  if (skip.test(file)) continue;
  const h = read(file);
  const out = h.replace(/href="(\/(?:ratgeber|demenz-uebersetzer)\/[^"#?]*)([#?][^"]*)?"/g, (m, p, rest = '') => map.has(p) ? `href="${map.get(p)}${rest}"` : m);
  if (out !== h) { write(file, out); changed.add(file); }
}
console.log(`seo-plan-7dec: ${changed.size} Dateien geändert`);
fs.writeFileSync(path.join(root, '.seo-plan-7dec-changed.txt'), [...changed].sort().join('\n') + '\n');
