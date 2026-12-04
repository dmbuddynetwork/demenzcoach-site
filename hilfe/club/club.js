// Demenz Coach Club: Warteliste in drei Schritten (wie joy.co). Nichts wird im Browser gespeichert.
// Senden über das bestehende Kontaktformular (contactForm, Thema „sonstiges“): kommt als E-Mail bei uns an.
(function () {
  "use strict";
  var brand = window.SITE_BRAND || {};
  var endpoint = (brand.backend && brand.backend.contactEndpoint) || "https://europe-west1-dementica-df17b.cloudfunctions.net/contactForm/v1/contact"; // SITE_BRAND-Fallback
  var mail = (brand.contact && brand.contact.email) || "debby@dementiacoachapp.com"; // SITE_BRAND-Fallback
  var form = document.getElementById("club-form");
  if (!form) return;
  var steps = Array.prototype.slice.call(form.querySelectorAll("fieldset[data-step]"));
  var back = document.getElementById("club-back");
  var next = document.getElementById("club-next");
  var send = document.getElementById("club-send");
  var status = document.getElementById("club-status");
  var done = document.getElementById("club-done");
  var current = 0;

  function picked(name) {
    var box = form.querySelector('.club-choice[data-name="' + name + '"]');
    return Array.prototype.slice.call(box.querySelectorAll('button[aria-pressed="true"]')).map(function (b) { return b.textContent.trim(); });
  }
  function update() {
    steps.forEach(function (step, i) { step.hidden = i !== current; });
    back.hidden = current === 0;
    var last = current === steps.length - 1;
    next.hidden = last;
    send.hidden = !last;
    next.disabled = current === 0 ? picked("rolle").length === 0 : current === 1 ? picked("hilfe").length === 0 : false;
  }
  form.querySelectorAll(".club-choice").forEach(function (box) {
    var single = box.hasAttribute("data-single");
    box.addEventListener("click", function (event) {
      var button = event.target.closest("button");
      if (!button) return;
      var on = button.getAttribute("aria-pressed") !== "true";
      if (single) box.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
      button.setAttribute("aria-pressed", on ? "true" : "false");
      update();
      if (single && on) setTimeout(function () { current = 1; update(); }, 250);
    });
  });
  next.addEventListener("click", function () { if (!next.disabled) { current += 1; update(); steps[current].querySelector("legend").scrollIntoView({ block: "nearest" }); } });
  back.addEventListener("click", function () { current -= 1; status.hidden = true; update(); });

  function show(state, text) { status.hidden = false; status.setAttribute("data-state", state); status.textContent = text; }
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var data = new FormData(form);
    var name = String(data.get("name") || "").trim();
    var email = String(data.get("email") || "").trim();
    if (name.length < 2 || email.indexOf("@") < 1 || !data.get("privacy")) {
      show("error", "Bitte gib Vorname und E-Mail ein und setze das Häkchen.");
      return;
    }
    var message = "Warteliste Demenz Coach Club (/hilfe/club/)\n" +
      "Rolle: " + picked("rolle").join(", ") + "\n" +
      "Hilfe bei: " + picked("hilfe").join(", ");
    send.disabled = true;
    show("sending", "Wird gesendet …");
    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name, email: email, topic: "sonstiges", message: message, website: String(data.get("website") || ""), privacyNoticeRead: true }),
      credentials: "omit",
      referrerPolicy: "no-referrer"
    }).then(function (response) {
      if (response.ok) {
        form.hidden = true;
        done.hidden = false;
        done.scrollIntoView({ block: "center" });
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
