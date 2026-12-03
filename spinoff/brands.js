// Alle Spinoff-Marken. Heute Dateien im Repo, später eine Datenbank (gleiches Schema, framework/brand-schema.json).
// Demenz Coach steht hier bewusst nicht: dementiacoachapp.com läuft über den eigenen Worker.
// Neue Marke: Ordner brands/<id>/ mit brand.json anlegen (node framework/neue-marke.mjs <id>) und hier eintragen.
import beispiel from "../brands/beispiel/brand.json";

export const BRANDS = [beispiel];
