#!/usr/bin/env node
// Spinoff-Framework: prüft alle Marken und den gemeinsamen Code.
//   node framework/brand-check.mjs
// 1. Jede brands/<id>/brand.json passt zum Schema framework/brand-schema.json.
// 2. Feste Marken-Werte (Backend-Adressen, Firebase, Stripe-Portal, App Store, GA4, Pixel) stehen im
//    gemeinsamen Code nur als Demenz-Fallback hinter window.SITE_BRAND (oder siteBrand), auf derselben Zeile.
// 3. Diese Fallbacks sind genau die Werte aus brands/demenz/brand.json (sonst würden Marke und Code auseinanderlaufen).
// 4. abo/abo-config.js liefert mit SITE_BRAND = Demenz genau dasselbe wie ohne SITE_BRAND.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const problems = [];
const fail = (message) => problems.push(message);

// ---------- 1. Schema ----------
const schema = JSON.parse(fs.readFileSync(path.join(root, "framework/brand-schema.json"), "utf8"));
const typeOf = (value) => Array.isArray(value) ? "array" : value === null ? "null" : Number.isInteger(value) ? "integer" : typeof value;

function validate(value, rule, where) {
  if (rule.$ref) return validate(value, rule.$ref.replace("#/", "").split("/").reduce((node, key) => node[key], schema), where);
  if ("const" in rule && value !== rule.const) return fail(`${where}: muss ${JSON.stringify(rule.const)} sein`);
  if (rule.enum && !rule.enum.includes(value)) return fail(`${where}: muss einer von ${rule.enum.join(", ")} sein`);
  if (rule.type) {
    const actual = typeOf(value);
    const ok = actual === rule.type || (rule.type === "number" && actual === "integer");
    if (!ok) return fail(`${where}: Typ ${actual}, erwartet ${rule.type}`);
  }
  if (typeof value === "string") {
    if (rule.pattern && !new RegExp(rule.pattern, "u").test(value)) fail(`${where}: "${value}" passt nicht zu ${rule.pattern}`);
    if (rule.minLength && value.length < rule.minLength) fail(`${where}: zu kurz`);
  }
  if (typeof value === "number" && "minimum" in rule && value < rule.minimum) fail(`${where}: kleiner als ${rule.minimum}`);
  if (Array.isArray(value)) {
    if (rule.minItems && value.length < rule.minItems) fail(`${where}: mindestens ${rule.minItems} Einträge`);
    if (rule.maxItems && value.length > rule.maxItems) fail(`${where}: höchstens ${rule.maxItems} Einträge`);
    if (rule.items) value.forEach((item, index) => validate(item, rule.items, `${where}[${index}]`));
  }
  if (typeOf(value) === "object") {
    for (const key of rule.required || []) if (!(key in value)) fail(`${where}: Feld "${key}" fehlt`);
    for (const [key, child] of Object.entries(value)) {
      if (rule.properties?.[key]) validate(child, rule.properties[key], `${where}.${key}`);
      else if (rule.additionalProperties && typeof rule.additionalProperties === "object") validate(child, rule.additionalProperties, `${where}.${key}`);
    }
  }
}

const brandsDir = path.join(root, "brands");
const brands = new Map();
for (const id of fs.readdirSync(brandsDir).sort()) {
  const file = path.join(brandsDir, id, "brand.json");
  if (!fs.existsSync(file)) continue;
  let brand;
  try { brand = JSON.parse(fs.readFileSync(file, "utf8")); } catch (error) { fail(`brands/${id}/brand.json: kein gültiges JSON (${error.message})`); continue; }
  validate(brand, schema, `brands/${id}`);
  if (brand.id !== id) fail(`brands/${id}: id "${brand.id}" muss dem Ordnernamen entsprechen`);
  if (brand.languages && !brand.languages.includes(brand.defaultLanguage)) fail(`brands/${id}: defaultLanguage fehlt in languages`);
  if (brand.origin !== `https://${brand.domain}`) fail(`brands/${id}: origin muss https://${brand.domain} sein`);
  brands.set(id, brand);
}
const demenz = brands.get("demenz");
// Spinoff-Marken: brauchen Texte für die Vorlagen und einen Eintrag in spinoff/brands.js.
const registrySource = fs.existsSync(path.join(root, "spinoff/brands.js")) ? fs.readFileSync(path.join(root, "spinoff/brands.js"), "utf8") : "";
for (const [id, brand] of brands) {
  if (id === "demenz") continue;
  if (!brand.texts) fail(`brands/${id}: Feld "texts" fehlt (Spinoff-Vorlagen brauchen es)`);
  const texts = brand.texts || {};
  // Startseite: entweder feste Antworten (texts.tiles) oder freie Frage an die KI (inputLabel + askButton).
  // layout "saas" (Software-Verkaufsseite, z. B. Wissenszwilling): eigene Demo mit festen Antworten (texts.demo).
  if (brand.layout === "saas") { if (!texts.demo?.length) fail(`brands/${id}: layout saas braucht texts.demo`); }
  else if (!texts.tiles?.length && !(texts.inputLabel && texts.askButton)) fail(`brands/${id}: texts.tiles oder texts.inputLabel + texts.askButton nötig`);
  const tileKeys = (texts.tiles || []).map((tile) => tile.key);
  if (new Set(tileKeys).size !== tileKeys.length) fail(`brands/${id}: texts.tiles hat doppelte key-Werte`);
  if (brand.pricing?.comingSoon === true && !texts.comingSoon) fail(`brands/${id}: pricing.comingSoon braucht texts.comingSoon`);
  if (brand.status === "live" && brand.pricing?.comingSoon === true) fail(`brands/${id}: live mit comingSoon ist nicht erlaubt (Kauf-Knopf ohne Kasse)`);
  if (brand.status === "rauchtest" && brand.pricing?.comingSoon !== true) fail(`brands/${id}: rauchtest braucht pricing.comingSoon=true (keine echten Käufe ohne Test-Banner)`);
  if (!registrySource.includes(`../brands/${id}/brand.json`)) fail(`brands/${id}: fehlt in spinoff/brands.js`);
  if (brand.domain === demenz?.domain) fail(`brands/${id}: Domain gehört Demenz Coach`);
}
if (!demenz) fail("brands/demenz/brand.json fehlt (Standard-Marke)");

// ---------- 2. + 3. Feste Werte nur als Fallback ----------
const skipDirs = new Set([".git", ".github", ".wrangler", "node_modules", "scripts", "framework", "brands", "vorschau", "debby-preview", "docs"]);
function* jsFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) { if (!skipDirs.has(entry.name)) yield* jsFiles(path.join(dir, entry.name)); }
    else if (entry.name.endsWith(".js") && entry.name !== "cloudflare-worker.js") yield path.join(dir, entry.name);
  }
}
// Muster für Werte, die je Marke anders sind. Neue Muster hier ergänzen, wenn neue Dienste dazukommen.
const brandBound = [
  /https:\/\/[a-z0-9-]+\.cloudfunctions\.net[^"'`\s)]*/gu,
  /https:\/\/billing\.stripe\.com\/p\/login\/[A-Za-z0-9]+/gu,
  /https:\/\/apps\.apple\.com\/app\/[^"'`\s?]*id\d+/gu,
  /\bG-[A-Z0-9]{10}\b/gu,
  /AIza[0-9A-Za-z_-]{30,}/gu,
  /[a-z0-9-]+\.firebaseapp\.com/gu,
  /\bpt=\d{6,}/gu
];
const leaves = (node, out = []) => {
  if (typeof node === "string") { if (node) out.push(node); }
  else if (node && typeof node === "object") for (const child of Object.values(node)) leaves(child, out);
  return out;
};
const knownValues = demenz ? leaves({ backend: demenz.backend, firebaseWeb: demenz.firebaseWeb, stripe: demenz.stripe, app: demenz.app, analytics: demenz.analytics, contact: demenz.contact }) : [];
const isKnown = (literal) => knownValues.some((value) => literal === value || literal.startsWith(value)
  || (literal.startsWith("pt=") && literal === `pt=${demenz.app?.appStoreProviderToken}`));
const exactFingerprints = demenz ? [demenz.analytics?.metaPixel, demenz.contact?.email].filter(Boolean) : [];

let fallbackCount = 0;
for (const file of jsFiles(root)) {
  const relative = path.relative(root, file);
  const lines = fs.readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    const found = brandBound.flatMap((pattern) => line.match(pattern) || []);
    for (const fingerprint of exactFingerprints) if (line.includes(fingerprint)) found.push(fingerprint);
    if (!found.length) return;
    if (/^\s*(\/\/|\*)/u.test(line)) return; // Kommentare zählen nicht
    const where = `${relative}:${index + 1}`;
    if (!/SITE_BRAND|\bsiteBrand/u.test(line)) fail(`${where}: fester Marken-Wert ohne SITE_BRAND (${found[0]}). Wert aus window.SITE_BRAND lesen, Demenz-Wert nur als Fallback.`);
    for (const literal of found) if (!isKnown(literal)) fail(`${where}: "${literal}" steht nicht in brands/demenz/brand.json`);
    fallbackCount += found.length;
  });
}

// ---------- 4. abo-config.js gleich mit und ohne SITE_BRAND ----------
function runConfig(siteBrand) {
  const sandbox = { location: { search: "", pathname: "/" }, sessionStorage: { setItem() {} } };
  sandbox.window = sandbox; sandbox.self = sandbox; sandbox.top = sandbox;
  if (siteBrand) sandbox.SITE_BRAND = siteBrand;
  vm.runInNewContext(fs.readFileSync(path.join(root, "abo/abo-config.js"), "utf8"), sandbox);
  return JSON.stringify(sandbox.DEMENZ_ABO_CONFIG);
}
if (demenz) {
  const plain = runConfig(null), branded = runConfig(demenz);
  if (plain !== branded) fail(`abo/abo-config.js: Ergebnis mit SITE_BRAND=demenz weicht ab.\n  ohne: ${plain}\n  mit:  ${branded}`);
}

if (problems.length) {
  console.error(`Marken-Prüfung: ${problems.length} Problem(e)`);
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log(`Marken-Prüfung ok: ${brands.size} Marke(n), ${fallbackCount} Demenz-Fallbacks im Kern, alle hinter SITE_BRAND und gleich brand.json.`);
