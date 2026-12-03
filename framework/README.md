# Spinoff-Framework

Eine Code-Basis für Demenz Coach und alle Spinoffs. Plan und Entscheidung: Daniel, 3. Dez 2026,
Karte „Spinoffs zuerst, SaaS-fähig“ (Plan: https://claude.ai/artifact/1jTncCqdcrpDDNkxrtgnQG).

```
brands/<id>/brand.json   Marke als Datensatz (Name, Domain, Farben, Preise, Backend, Firebase, Stripe, App, Analytics)
framework/brand-schema.json   festes Schema für jede Marke (später auch für die Datenbank)
framework/brand-check.mjs     Prüfung, läuft in CI (.github/workflows/pages.yml)
alles andere                  gemeinsamer Kern und Demenz-Inhalte
```

## Regeln für den Kern

- Der Browser liest Marken-Werte aus `window.SITE_BRAND` (Inhalt von `brands/<id>/brand.json`).
- Auf dementiacoachapp.com ist `SITE_BRAND` nicht gesetzt. Dann gilt der Demenz-Wert direkt daneben als Fallback.
  Beispiel: `globalThis.SITE_BRAND?.stripe?.portalLoginURL || "https://billing.stripe.com/p/login/…"`.
- Ein Spinoff setzt `SITE_BRAND` in jede Seite (Spinoff-Worker, Schritt 3). Dann gilt der Fallback nie.
- Neue feste Werte (Backend-Adresse, Firebase, Stripe-Portal, App Store, GA4, Pixel) nur so einbauen.
  `node framework/brand-check.mjs` schlägt sonst fehl.
- Speicher-Schlüssel (`demenzcoach.*`) bleiben vorerst gleich, damit Besucher ihre Einwilligung und Daten behalten.

## Prüfen

```sh
node framework/brand-check.mjs
```

Prüft: Schema jeder Marke, jeder feste Wert im Kern steht hinter `SITE_BRAND`, jeder Fallback ist gleich
`brands/demenz/brand.json`, und `abo/abo-config.js` liefert mit und ohne `SITE_BRAND = demenz` dasselbe.

## Nächste Schritte

1. ✓ Marken-Datei für Demenz, Kern liest Werte daraus (keine sichtbare Änderung).
2. Demenz-Texte aus den Kern-Skripten in Marken-Texte ziehen.
3. Spinoff-Worker: eine Cloudflare-Worker-Instanz für alle Spinoff-Domains, Marke aus der Domain, sechs Vorlagen.
4. Backend für mehrere Marken (Repo `dementia`): Marke aus der Domain der Anfrage.
5. Test-Marke auf Test-Domain mit Stripe-Testmodus.
