// Vier gleiche Fragen auf /de/ und auf allen deutschen Situations-Seiten (Daniel, 28. Nov 2026:
// „KI offen benennen + gleiche FAQ“). Eine Quelle für beide Orte:
// - /de/ (de/verkauf.js) setzt die Preise live vom Server ein (Willkommenspreis inklusive).
// - Situations-Seiten (scripts/enrich-situation-schema.mjs) bekommen die festen Listenpreise als HTML.
// Kurze Sätze, nicht medizinisch, keine Preis- oder Zeitdruck-Versprechen.
export const listPrices = { yearly: '69,99 € im Jahr', monthly: '12,99 € im Monat' };

// prices.yearly / prices.monthly: Text oder DOM-Knoten.
export const commonFaq = (prices = listPrices, trialDays = 7) => [
  ['Ist das kostenlos?', [
    'Die Sätze auf den Situations-Seiten und die Liste zum Ausdrucken sind kostenlos. ',
    'Für eure eigene Situation bekommst du eine Antwort ohne Anmeldung. Mit einem kostenlosen Konto bekommst du weitere Antworten. ',
    `Für alle Funktionen gibt es ein Abo. Die ersten ${trialDays} Tage sind kostenlos.`
  ]],
  ['Schreibt das eine KI?', [
    'Ja, zum Teil. Beschreibst du eure eigene Situation, schreibt eine KI die Antwort. KI heißt künstliche Intelligenz. ',
    'Sie folgt festen Regeln für Gespräche bei Demenz: ruhig bleiben, nicht widersprechen, Gefühle ernst nehmen. ',
    'Die festen Sätze auf den Situations-Seiten sind vorab geprüft und ändern sich nicht. ',
    'Prüfe jede Antwort mit deinem Gefühl. Du kennst deinen Menschen am besten.'
  ]],
  ['Ersetzt das eine Beratung?', [
    'Nein. Demenz Coach hilft dir bei Worten und im Alltag. Es ersetzt keine Pflegeberatung und keinen ärztlichen Rat. Es stellt keine Diagnose. ',
    'Kostenlose Pflegeberatung bekommst du bei deiner Pflegekasse oder einem Pflegestützpunkt. Im Notfall rufe die 112.'
  ]],
  ['Was kostet die App?', [
    'Laden ist kostenlos. Ein Abo gilt im Browser und in der iPhone-App. ',
    `Die ersten ${trialDays} Tage sind kostenlos. Danach kostet der 12-Monats-Plan `, prices.yearly, ', der 1-Monats-Plan ', prices.monthly, '. Alle Preise inklusive MwSt. ',
    'Kündigen geht online, ohne Anruf.'
  ]]
];
