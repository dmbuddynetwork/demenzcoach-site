# Nutzerbedarf wird zu fertigen Situationen und statischen Seiten

Eine redaktionelle Quelle pro Sprache erzeugt fertige Web-App-Situationen und
statische, ohne JavaScript lesbare Seiten. Die ersten beiden Themen sind
„Toilette nicht finden“ und „Pflege mit Geschwistern aufteilen“.

## Wiederholbarer Ablauf

1. Einen ausdrücklich geprüften Export der bereits verallgemeinerten Sätze aus
   `translatorSharedSentences` lokal bereitstellen. Keine privaten Originalprompts,
   Nutzerkennungen, Sitzungsdaten, Namen oder Kontaktdaten verwenden. Das Kennzeichen
   `generalizedOnly` ist eine Herkunftserklärung, keine technische Bereinigung.
2. Den Export über Standardeingabe an den Importer übergeben. Das Ergebnis nur
   außerhalb des veröffentlichten Website-Verzeichnisses speichern:

   ```sh
   node scripts/import-situation-demand.mjs < /private/path/reviewed-export.json > ../private-demand-summary.json
   ```

   Eingabeformat: `{ "source": "translatorSharedSentences", "generalizedOnly": true,
   "records": [{ "language": "de", "sentence": "Ich finde die Toilette nicht.", "count": 1 }] }`.
   Das Beispiel ist ein allgemeiner Katalogsatz. Der Importer speichert keine
   Originaltexte und gibt nur bekannte Themenkennungen und aggregierte Zahlen aus.
   Wiederholte Zählstände desselben Satzes werden nicht addiert.
3. Bekannte Themen werden mit vorhandenen Seiten abgeglichen. Unbekannte Sätze
   erscheinen nur als Anzahl zur redaktionellen Prüfung. Der Importer erfindet
   daraus kein öffentliches Thema. Eine Redaktion prüft die sichere Quelle lokal,
   verallgemeinert das Anliegen und prüft, ob eine vorhandene Situation schon hilft.
4. Ein sinnvolles neues Thema in beiden `ready-situations.*.json` ergänzen:
   gleicher `page.topicId`, eindeutige feste Schlüssel/Pfade, gegenseitige
   `alternatePath`, eigenständige DE-/EN-Texte, konkrete Hilfe, Quellen und
   `reviewStatus: "pending"`. Keine Nutzertexte automatisch kopieren.
   Neue Themen benötigen `page.relatedLinks: [{path,label}]`. Ein Bild kann durch
   `assetReference: {language,key}` aus dem bestehenden Katalog gewählt werden;
   ohne explizite Auswahl erhalten andere Themen keine Toilettenzeichnung.
   Eigene Tricks benötigen passende Bilddatei und Maße.
5. Entwürfe mit `node scripts/build-ready-situations.mjs --preview` ansehen.
   Neue Entwurfsseiten sind `noindex,nofollow` und fehlen in der Sitemap.
6. Inhalt, englische Bedeutung, Sicherheit und Privatsphäre unabhängig prüfen.
   Erst nach diesem Abgleich `reviewStatus: "reviewed"` setzen. Das ist keine
   ärztliche Prüfung und keine Freigabe zur Veröffentlichung.
7. `node scripts/build-ready-situations.mjs` erzeugt indexierbare Kandidaten,
   ergänzt beide App-Kataloge, Auswahlknöpfe, statische Links, Metadaten,
   gegenseitige Sprachverweise und Sitemap-Einträge. Zweite Ausführung ohne
   Änderungen verändert keine Dateien. Nach einem älteren Website-Generator,
   der Katalogseiten neu erstellt, diesen Schritt erneut ausführen.
8. `node --test scripts/test-ready-situations.mjs` und
   `node scripts/validate-seo.mjs .` prüfen. Den Folgepatch koordiniert in den
   gemeinsamen Website-Stand integrieren. Neue feste Schlüssel müssen mit dem
   Verantwortlichen des persönlichen Angebots abgeglichen werden; dessen
   Situationsliste wird hier nicht geändert.
9. Den vollständigen gemeinsamen Stand über das bestehende `Site <sha> ok`-Gate
   veröffentlichen. Neue Seiten danach live prüfen. Sitemap oder korrekte
   Metadaten garantieren keine Aufnahme oder Platzierung bei Google.

## Bewusste Grenzen

- Kein neuer Datenbankzugriff, keine neue Erfassung und kein laufender Zeitplan.
- Keine automatische Veröffentlichung ungeprüfter Inhalte und keine neuen KI-Kosten.
- Der Importer erkennt derzeit exakte, bekannte allgemeine Katalogformulierungen;
  er ist kein freies KI-Clustering unbekannter Texte.
- `pflegeaufteilen` und `sharecare` bleiben gezielt auswählbar. Automatische
  Freitextzuordnung wird wegen der möglichen Verwechslung mit Patientenzitaten
  nicht aktiviert.
- Für neue normale Situationen sind passende Antworten und Sicherheitsinformationen
  erforderlich. Der Generator ersetzt die redaktionelle Arbeit nicht.

## Primärquellen zum Seitenformat

- [Google: Generative AI content](https://developers.google.com/search/docs/fundamentals/using-gen-ai-content)
- [Google: Localized versions](https://developers.google.com/search/docs/specialty/international/localized-versions)
- Fachquellen sind in den beiden Sprachdateien und den sichtbaren Seiten hinterlegt.
