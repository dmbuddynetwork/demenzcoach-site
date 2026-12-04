// Demenz Coach Club: Warteliste als Blatt in 5 Schritten, 1:1 wie joy.co. Nichts wird im Browser gespeichert.
// 4. Dez 12:38: Schritt 5 = Plan wählen (Gratis/Quartal/Jahr), Preis-Knöpfe wählen den Plan vor. Heute wird nichts bezahlt.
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
  var dots = Array.prototype.slice.call(form.querySelectorAll(".steps-dots i"));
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
  function plan() {
    var on = form.querySelector('.choice[data-name="plan"] button[aria-pressed="true"]');
    return on ? on.getAttribute("data-plan") : "";
  }
  function setPlan(id) {
    form.querySelectorAll('.choice[data-name="plan"] button').forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-plan") === id ? "true" : "false"); });
  }
  function val(name) { return String(form.elements[name] ? form.elements[name].value : "").trim(); }
  function contactOk() { return val("name").length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val("email")); }
  function ready() {
    if (current === 0) return picked("rolle").length > 0;
    if (current === 1) return picked("wohnen").length > 0;
    if (current === 2) return contactOk();
    if (current === 3) return picked("hilfe").length > 0;
    if (current === 4) return plan() !== "";
    return true;
  }
  function update() {
    steps.forEach(function (step, i) { step.hidden = i !== current; });
    dots.forEach(function (dot, i) { dot.classList.toggle("on", i === current); });
    var last = current === steps.length - 1;
    back.hidden = current === 0;
    skip.hidden = !(current === 1 || current === 3); // wie joy.co: Lage und Hilfe darf man überspringen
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
    if (source.indexOf("preis-") === 0) setPlan(source.slice(6));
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
      "Plan: " + (plan() || "-") + " (heute nichts bezahlt)",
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
  update();
})();
