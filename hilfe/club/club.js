// Demenz Coach Club: Warteliste als Fenster in 5 Schritten. Nichts wird im Browser gespeichert.
// Senden über das bestehende Kontaktformular (contactForm, Thema „sonstiges“): kommt als E-Mail bei uns an.
(function () {
  "use strict";
  var brand = window.SITE_BRAND || {};
  var endpoint = (brand.backend && brand.backend.contactEndpoint) || "https://europe-west1-dementica-df17b.cloudfunctions.net/contactForm/v1/contact"; // SITE_BRAND-Fallback
  var mail = (brand.contact && brand.contact.email) || "debby@dementiacoachapp.com"; // SITE_BRAND-Fallback
  var sheet = document.getElementById("club-sheet");
  var form = document.getElementById("club-form");
  if (!sheet || !form) return;
  var steps = Array.prototype.slice.call(form.querySelectorAll("fieldset[data-step]"));
  var stepText = document.getElementById("club-step");
  var bar = document.getElementById("club-bar");
  var back = document.getElementById("club-back");
  var skip = document.getElementById("club-skip");
  var next = document.getElementById("club-next");
  var send = document.getElementById("club-send");
  var status = document.getElementById("club-status");
  var done = document.getElementById("club-done");
  var current = 0;
  var opener = null;
  var source = "";

  function picked(name) {
    var box = form.querySelector('.choice[data-name="' + name + '"]');
    return Array.prototype.slice.call(box.querySelectorAll('button[aria-pressed="true"]')).map(function (b) { return b.textContent.trim(); });
  }
  function val(name) { return String(form.elements[name] ? form.elements[name].value : "").trim(); }
  function contactOk() { return val("name").length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val("email")); }
  function ready() {
    if (current === 0) return picked("rolle").length > 0;
    if (current === 1) return picked("wohnen").length > 0;
    if (current === 2) return contactOk();
    if (current === 3) return picked("hilfe").length > 0;
    return true;
  }
  function update() {
    steps.forEach(function (step, i) { step.hidden = i !== current; });
    stepText.textContent = "Schritt " + (current + 1) + " von " + steps.length;
    bar.style.width = ((current + 1) / steps.length * 100) + "%";
    var last = current === steps.length - 1;
    back.hidden = current === 0;
    skip.hidden = !(current === 1 || current === 3); // Lage und Hilfe darf man überspringen
    next.hidden = last;
    send.hidden = !last;
    next.disabled = !ready();
  }
  function go(to) {
    current = to;
    status.hidden = true;
    update();
    form.scrollTop = 0;
  }
  function open(where) {
    source = where || "";
    opener = document.activeElement;
    sheet.hidden = false;
    document.body.classList.add("sheet-open");
    update();
    var first = steps[current].querySelector("button");
    if (first) first.focus({ preventScroll: true });
  }
  function close() {
    sheet.hidden = true;
    document.body.classList.remove("sheet-open");
    if (opener && opener.focus) opener.focus({ preventScroll: true });
  }

  document.querySelectorAll("[data-open]").forEach(function (button) {
    button.addEventListener("click", function () { open(button.getAttribute("data-open")); });
  });
  document.getElementById("club-close").addEventListener("click", close);
  document.getElementById("club-ok").addEventListener("click", close);
  sheet.addEventListener("click", function (event) { if (event.target === sheet) close(); });
  document.addEventListener("keydown", function (event) { if (event.key === "Escape" && !sheet.hidden) close(); });

  form.querySelectorAll(".choice").forEach(function (box) {
    var single = box.hasAttribute("data-single");
    box.addEventListener("click", function (event) {
      var button = event.target.closest("button");
      if (!button) return;
      var on = button.getAttribute("aria-pressed") !== "true";
      if (single) box.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
      button.setAttribute("aria-pressed", on ? "true" : "false");
      if (button.hasAttribute("data-other")) form.querySelectorAll(".other").forEach(function (el) { el.hidden = !on; });
      update();
    });
  });
  ["name", "email"].forEach(function (name) { form.elements[name].addEventListener("input", update); });

  next.addEventListener("click", function () { if (ready()) go(current + 1); });
  skip.addEventListener("click", function () { go(current + 1); });
  back.addEventListener("click", function () { go(current - 1); });

  function show(state, text) { status.hidden = false; status.setAttribute("data-state", state); status.textContent = text; }
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!contactOk()) { go(2); show("error", "Bitte gib deinen Vornamen und deine E-Mail ein."); return; }
    var lines = [
      "Warteliste Demenz Coach Club (/hilfe/club/, Knopf: " + (source || "?") + ")",
      "Rolle: " + picked("rolle").join(", "),
      "Wohnt: " + (picked("wohnen").join(", ") || "übersprungen") + (form.elements.diagnose.checked ? " · Diagnose noch offen" : ""),
      "Nachname: " + (val("last") || "-"),
      "WhatsApp: " + (val("phone") || "-"),
      "Tipps per Mail: " + (form.elements.tipps.checked ? "ja" : "nein"),
      "Hilfe bei: " + (picked("hilfe").join(", ") || "übersprungen") + (val("other") ? " · " + val("other") : "")
    ];
    var name = (val("name") + " " + val("last")).trim();
    send.disabled = true;
    show("sending", "Wird gesendet …");
    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name, email: val("email"), topic: "sonstiges", message: lines.join("\n"), website: val("website"), privacyNoticeRead: true }),
      credentials: "omit",
      referrerPolicy: "no-referrer"
    }).then(function (response) {
      if (response.ok) {
        form.hidden = true;
        done.hidden = false;
        document.getElementById("club-ok").focus({ preventScroll: true });
        document.querySelectorAll("[data-open]").forEach(function (b) { b.textContent = "Eingetragen ✓"; b.disabled = true; });
      } else if (response.status === 429) {
        show("error", "Gerade kamen sehr viele Anmeldungen. Bitte versuch es gleich noch einmal oder schreib an " + mail + ".");
      } else {
        show("error", "Das hat leider nicht geklappt. Bitte schreib an " + mail + ".");
      }
    }).catch(function () {
      show("error", "Das hat leider nicht geklappt. Bitte schreib an " + mail + ".");
    }).then(function () { send.disabled = false; });
  });

  // Beispiele im Einstieg: Tippen zeigt das nächste (kein Automatik-Wechsel, 60+ brauchen Ruhe)
  var examples = Array.prototype.slice.call(document.querySelectorAll("[data-ex]"));
  var exDots = Array.prototype.slice.call(document.querySelectorAll(".ex-dots i"));
  var exNext = document.getElementById("club-ex-next");
  var exAt = 0;
  if (exNext && examples.length) exNext.addEventListener("click", function () {
    exAt = (exAt + 1) % examples.length;
    examples.forEach(function (ex, i) { ex.hidden = i !== exAt; });
    exDots.forEach(function (dot, i) { dot.classList.toggle("on", i === exAt); });
  });

  // Feste Leiste unten (Handy): nur wenn weder der Einstiegs-Knopf noch der Schluss-Kasten zu sehen ist
  var sticky = document.getElementById("club-sticky");
  var heroBtn = document.getElementById("club-hero-btn");
  var closer = document.querySelector(".closer");
  if (sticky && heroBtn && closer && "IntersectionObserver" in window) {
    var seen = { hero: true, closer: false };
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { seen[e.target === heroBtn ? "hero" : "closer"] = e.isIntersecting; });
      sticky.hidden = seen.hero || seen.closer || !done.hidden;
    });
    io.observe(heroBtn);
    io.observe(closer);
  }
  update();
})();
