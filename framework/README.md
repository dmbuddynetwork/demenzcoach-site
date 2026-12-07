# Spinoff-Framework

Eine Code-Basis für Demenz Coach und alle Spinoffs. Plan und Entscheidung: Daniel, 3. Dez 2026,
Karte „Spinoffs zuerst, SaaS-fähig“ (Plan: https://claude.ai/artifact/1jTncCqdcrpDDNkxrtgnQG).

```
brands/<id>/brand.json   Marke als Datensatz (Name, Domain, Farben, Preise, Backend, Firebase, Stripe, App, Analytics)
framework/brand-schema.json   festes Schema für jede Marke (später auch für die Datenbank)
framework/brand-check.mjs     Prüfung, läuft in CI (.github/workflows/pages.yml)
framework/neue-marke.mjs      legt eine neue Marke an (Kopie der Test-Marke, Eintrag in spinoff/brands.js)
framework/spinoff-smoke.mjs   Schnelltest des Spinoff-Workers (läuft in CI)
spinoff/                      Spinoff-Worker: eine Instanz für alle Spinoff-Domains, Vorlagen in spinoff/templates/
core/spinoff/                 gemeinsamer Stil und Browser-Skript der Spinoff-Seiten
alles andere                  gemeinsamer Kern und Demenz-Inhalte
```

## Spinoff-Worker

- Marke kommt aus der Domain (`brand.domain`, `www.`, `previewHosts`). Auf `*.workers.dev` und `localhost` wählt `?marke=<id>` die Marke.
- Vorlagen: Startseite (Frage → Ziel → Antwort über den gemeinsamen KI-Client), Angebot (gemeinsame Kasse `/abo/kasse.js`), Impressum, 404, robots.txt.
- Kern-Seiten aus dem Repo mit Marken-Umschreibung: Kündigen (§312k), Kündigung bestätigen, Widerruf, Garantie, Konto, E-Mail-Link, Datenschutz, Nutzungsbedingungen.
- Demenz-Inhalte gibt es auf Spinoff-Domains nicht (404). Marken mit Status ≠ `live` sind `noindex` und zeigen „Testseite“.
- Lokal: `cd spinoff && npx wrangler dev --local --port 8899`, dann http://localhost:8899/?marke=beispiel.
- Veröffentlichen: `npx wrangler deploy --config spinoff/wrangler.jsonc` (braucht Cloudflare-Zugang; später automatisch).

## Rauchtest-Marken (feste Antworten, Kauf als Hinweis)

- `texts.tiles[]` = Kacheln mit fester Antwort (`key`, `label`, `situation`, `sayNow[1–3]`, `avoid`, `why`, optional `image`). Antippen zeigt die Antwort sofort.

## Verkaufsseite (wie die Demenz-Startseite)

Mit `texts.tiles` baut der Worker die ganze Verkaufsseite: Eingabe oben (mit `askHeadline`), Bild-Kacheln, „So einfach geht es“, Beispiel-Antworten als Reiter, „Statt/Lieber“, „Drei Wege“, Preise mit Sparpreis und Tagespreis (`#preise`), Vertrauens-Leiste, Fragen (auch als FAQPage-Daten), Schluss-Aufruf und feste Leiste unten auf dem Handy.
- `texts.askTiles[]` (`key`, `label`, `text`, `image`): Bild-Kacheln, die `text` an die KI schicken.
- `texts.steps` ([Titel, Text]), `texts.contrasts` ([Statt, Lieber]), `texts.ways` ([Weg, Dauer, Text]): fehlt ein Feld, fällt der Abschnitt weg.
- Bilder liegen in `core/spinoff/marken/<id>/` (480×480 webp, Strichzeichnung wie Demenz) und kommen unter `/bilder/<datei>`. `texts.ogImage` = Vorschaubild 1200×630 für geteilte Links.
- Überschriften haben Standardtexte (`TEXT_DEFAULTS` in `spinoff/worker.js`); jede Marke kann sie in `texts` überschreiben.
- Keine erfundenen Bewertungen oder Stimmen: Kundenstimmen erst, wenn es echte gibt.
- `pricing.comingSoon: true` + `texts.comingSoon`: Kauf-Knöpfe öffnen nur diesen Hinweis. Keine Kasse, kein Stripe, keine E-Mail.
- Status `rauchtest`: kein Test-Banner, aber `noindex`. Nur mit `comingSoon` erlaubt (brand-check).
- Zähler: Browser sendet `POST /c/<event>` (`view`, `tile`, `cta`, `ask`, `answer`) mit `key` und `utm_content`. Der Worker schreibt anonym (kein Cookie, keine IP) in Workers Analytics Engine, Datensatz `spinoff_events`.
  Auswertung: `SELECT blob1 AS marke, blob2 AS ereignis, blob3 AS key, blob4 AS utm_content, SUM(_sample_interval) AS anzahl FROM spinoff_events WHERE timestamp > NOW() - INTERVAL '7' DAY GROUP BY 1,2,3,4`.

## Neue Marke

```sh
node framework/neue-marke.mjs <id> "<Name>" <domain>
# brands/<id>/brand.json anpassen: Thema, Texte, Farben, Preise, Rechtliches
node framework/brand-check.mjs
```

Offen vor der ersten echten Marke: eigene Datenschutz- und Nutzungsbedingungen je Marke (heute umgeschriebene Demenz-Texte, als Entwurf markiert),
Backend je Marke (Schritt 4: KI-Thema, Stripe-Produkt, Mail-Absender, Zähler, Abo nur für die eigene Marke).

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
3. ✓ Spinoff-Worker: eine Cloudflare-Worker-Instanz für alle Spinoff-Domains, Marke aus der Domain.
4. Backend für mehrere Marken (Repo `dementia`): Marke aus der Domain der Anfrage.
5. Test-Marke auf Test-Domain mit Stripe-Testmodus.
