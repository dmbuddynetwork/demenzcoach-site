// Alle Spinoff-Marken. Heute Dateien im Repo, später eine Datenbank (gleiches Schema, framework/brand-schema.json).
// Demenz Coach steht hier bewusst nicht: dementiacoachapp.com läuft über den eigenen Worker.
// Neue Marke: Ordner brands/<id>/ mit brand.json anlegen (node framework/neue-marke.mjs <id>) und hier eintragen.
import beispiel from "../brands/beispiel/brand.json";
// Rauchtest 3. Dez 2026 (Thread „Beste Spinoff-Themen nach ROI finden“): feste Antworten, Kauf-Knopf „Startet bald“.
import ruhigantworten from "../brands/ruhigantworten/brand.json";
import brueckensaetze from "../brands/brueckensaetze/brand.json";
import elternwerdenalt from "../brands/elternwerdenalt/brand.json";
import wissenszwilling from "../brands/wissenszwilling/brand.json";
// Daniel 7. Dez 2026: BuddyPro-Seite getrennt von der Coachvox-Seite (Wissenszwilling).
import kibegleiter from "../brands/kibegleiter/brand.json";

export const BRANDS = [beispiel, ruhigantworten, brueckensaetze, elternwerdenalt, wissenszwilling, kibegleiter];
