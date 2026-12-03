#!/usr/bin/env node
// Neue Spinoff-Marke anlegen: node framework/neue-marke.mjs <id> "<Name>" <domain>
// Kopiert brands/beispiel/brand.json, setzt id, Name, Domain und Status "draft", trägt die Marke in spinoff/brands.js ein.
// Danach: Texte, Farben, Thema und Rechtstexte in brands/<id>/brand.json anpassen und node framework/brand-check.mjs laufen lassen.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [id, name, domain] = process.argv.slice(2);
if (!/^[a-z][a-z0-9-]{1,30}$/u.test(id || "") || !name || !/^[a-z0-9.-]+\.[a-z]{2,}$/u.test(domain || "")) {
  console.error('Aufruf: node framework/neue-marke.mjs <id> "<Name>" <domain>   (id: klein, a-z, 0-9, -)');
  process.exit(1);
}
const dir = path.join(root, "brands", id);
if (fs.existsSync(dir)) { console.error(`brands/${id} gibt es schon.`); process.exit(1); }
const brand = JSON.parse(fs.readFileSync(path.join(root, "brands/beispiel/brand.json"), "utf8"));
Object.assign(brand, { id, status: "draft", name: { de: name }, domain, origin: `https://${domain}`, storagePrefix: id.replace(/-/gu, "") });
brand.topic = { de: "TODO: Thema in einem Satz" };
brand.audience = "TODO: Zielgruppe";
brand.texts = { ...brand.texts, productName: `${name} Premium` };
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "brand.json"), JSON.stringify(brand, null, 2) + "\n");

const registry = path.join(root, "spinoff/brands.js");
const variable = id.replace(/-([a-z0-9])/gu, (_, c) => c.toUpperCase());
let source = fs.readFileSync(registry, "utf8");
source = source.replace(/(import [^\n]+ from "\.\.\/brands\/[^"]+\/brand\.json";\n)(?![\s\S]*import )/u, `$1import ${variable} from "../brands/${id}/brand.json";\n`);
source = source.replace(/export const BRANDS = \[([^\]]*)\];/u, (_, list) => `export const BRANDS = [${list.trim()}, ${variable}];`);
fs.writeFileSync(registry, source);
console.log(`Angelegt: brands/${id}/brand.json und Eintrag in spinoff/brands.js. Jetzt Texte anpassen, dann node framework/brand-check.mjs.`);
