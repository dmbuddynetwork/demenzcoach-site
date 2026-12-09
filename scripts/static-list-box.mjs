// Statische Ansichten der deutschen Situations-Seiten an den offenen Listen-Kasten anpassen (Daniel, 28. Nov 2026):
// Kasten „Alle Sätze als Liste für den Kühlschrank“ direkt unter den Sätzen statt zugeklappt in „Alle Sätze zum Ausdrucken“.
// translator.js rendert das Ergebnis beim Laden neu; diese Datei hält nur das ausgelieferte HTML gleich (kein Flackern,
// gleiche Ansicht ohne JavaScript). Gilt für die Seiten und die gespeicherten Ansichten in content/ready-situations.de.json.
// Idempotent. Aufruf: node scripts/static-list-box.mjs [root]
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const folded = /<details class="translator-extra-offers"><summary>Alle Sätze zum Ausdrucken<\/summary><aside class="translator-signup" aria-label="Kostenlose Liste per E-Mail"><form (?:inert )?class="translator-signup-form" novalidate="">[\s\S]*?<\/aside><\/details>/;
const fridge = (id, off) => `<aside class="translator-signup translator-signup-fridge" aria-label="Kostenlose Liste per E-Mail"><form ${off ? 'inert ' : ''}class="translator-signup-form" novalidate=""><h3 class="translator-signup-title">Alle Sätze als Liste für den Kühlschrank</h3><label for="${id}">Alle Situationen mit Sätzen auf einer Liste. Zum Ausdrucken. Kostenlos per E-Mail:</label><input id="${id}" type="email" name="EMAIL" autocomplete="email" placeholder="Deine E-Mail-Adresse" required="" inputmode="email"${off ? ' disabled' : ''}><button class="button" type="submit"${off ? ' disabled' : ''}>Liste kostenlos holen</button><small>Du bekommst die Liste, ab und zu einen neuen Satz und Hinweise auf Demenz Coach per E-Mail. Abmelden jederzeit mit einem Klick. <a class="text-link" href="/datenschutz.html#e-mail-liste">Datenschutz</a></small></form><p class="translator-signup-status" role="status"></p></aside>`;

// html: Ergebnis-HTML (Seite oder gespeicherte Ansicht). Gibt das neue HTML zurück oder null, wenn nichts zu tun ist.
const move = html => {
  const box = html.match(folded);
  if (!box || html.includes('translator-signup-fridge')) return null;
  const id = box[0].match(/<label for="([^"]+)"/)[1];
  const without = html.replace(folded, '');
  const start = without.indexOf('<div class="translator-phrases">');
  if (start < 0) return null;
  const art = without.indexOf('<img class="translator-scene-art"', start);
  const stepMatch = /<h[23]\b/.exec(without.slice(start)); // Schritt-Überschriften sind seit 9. Dez 2026 h2
  const step = stepMatch ? start + stepMatch.index : -1;
  const at = art >= 0 && (step < 0 || art < step) ? art : step;
  if (at < 0) return null;
  return without.slice(0, at) + fridge(id, box[0].includes('<form inert')) + without.slice(at);
};

let pages = 0, views = 0;
const jsonFile = path.join(root, 'content/ready-situations.de.json');
const entries = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
// Wie translator.js: kein Kasten bei Entlastung für Angehörige oder reinen Sicherheitsseiten.
const skip = new Set(entries.filter(e => e.selfCare || e.safetyOnly || e.feeling).map(e => path.join(root, e.page.path.slice(1))));
const dir = path.join(root, 'de/demenz-uebersetzer');
const targets = [...fs.readdirSync(dir).filter(f => f.endsWith('.html')).map(f => path.join(dir, f)),
  ...['de/ratgeber', 'de/angehoerige'].flatMap(d => fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d), { recursive: true }).filter(f => String(f).endsWith('.html')).map(f => path.join(root, d, String(f))) : [])];
for (const file of targets) {
  if (skip.has(file)) continue;
  const html = fs.readFileSync(file, 'utf8');
  const next = move(html);
  if (next) { fs.writeFileSync(file, next); pages++; }
}
for (const entry of entries) {
  const next = entry.view?.html && !entry.selfCare && !entry.safetyOnly && !entry.feeling ? move(entry.view.html) : null;
  if (next) { entry.view.html = next; views++; }
}
if (views) fs.writeFileSync(jsonFile, JSON.stringify(entries, null, 2) + '\n');
console.log(JSON.stringify({ pages, views }));
