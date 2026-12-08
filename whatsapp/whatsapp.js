// Einstiegsseite /whatsapp/ (8. Dez 2026). Die Knöpfe sind normale wa.me-Links (gehen auch ohne JavaScript).
// Hier nur: zählen (ohne Einwilligung, nur Summen je Tag, siehe abo/zaehler.js) und am Computer einen Hinweis zeigen.
// Wege: /whatsapp/gruppe = fbg (Facebook-Gruppe), /whatsapp/seite = fbs (Facebook-Seite), sonst wsd. Stufen: view, tap, satz.
(function () {
  var path = location.pathname.toLowerCase().replace(/\/+$/, "");
  var way = /\/whatsapp\/gruppe$/.test(path) ? "fbg" : /\/whatsapp\/seite$/.test(path) ? "fbs" : "wsd";
  var counter = window.DemenzZaehler || { once: function () {}, count: function () {} };
  counter.once(way + "_view");
  document.addEventListener("click", function (event) {
    var link = event.target && event.target.closest && event.target.closest("a[data-ws]");
    if (link) counter.once(way + "_" + link.getAttribute("data-ws"));
  }, true);
  // Am Computer (Maus, kein Touch) öffnet wa.me WhatsApp Web oder die Desktop-App: das sagen wir vorher.
  var desktop = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (desktop) {
    var hint = document.querySelector("[data-ws-desktop]");
    if (hint) hint.hidden = false;
  }
})();
