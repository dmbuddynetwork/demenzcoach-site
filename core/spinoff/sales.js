// Spinoff-Startseite im Demenz-Look (Daniel, 7. Dez 2026: „mindestens genauso optimiert wie die Demenz Coach App“).
// Gleicher Ablauf wie /de/: Situation eintippen oder Kachel antippen -> „Was möchtest du jetzt erreichen?“ -> Antwort
// mit „Das kannst du sagen / tun / Was dahintersteckt / Besser nicht“ -> Kauf-Block (Rauchtest: „startet bald“).
// Gleiche Klassen wie demenz-uebersetzer/translator.js, damit translator.css + einfach.css denselben Look geben.
// KI: gemeinsamer Client window.DemenzTranslatorAI; das Backend erkennt die Marke an der Domain (Origin).
const data = (() => { try { return JSON.parse(document.getElementById('sp-sales')?.textContent || 'null'); } catch { return null; } })() || {};
const brand = window.SITE_BRAND || {};
const texts = brand.texts || {};
const utmContent = (() => { try { return new URLSearchParams(location.search).get('utm_content') || ''; } catch { return ''; } })();
const track = (event, key = '') => {
  try {
    const body = JSON.stringify({ key, utm_content: utmContent, path: location.pathname });
    if (!navigator.sendBeacon?.(`/c/${event}`, body)) fetch(`/c/${event}`, { method: 'POST', body, keepalive: true }).catch(() => {});
  } catch { /* Zählen stört nie */ }
};
const el = (tag, props = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'text') node.textContent = value;
    else if (key === 'className') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of [].concat(children)) if (child) node.append(child);
  return node;
};
const svg = (paths, className) => {
  const span = el('span', { className, 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  return span;
};
const ICONS = {
  talk: '<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17H4a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 4 5.5Z"/><path d="M7.5 10h9M7.5 13h6"/>',
  understand: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z"/>',
  plan: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="m3.5 6.5 1.5 1.5 2.5-3M3.5 12l1.5 1.5 2.5-3M3.5 17.5 5 19l2.5-3"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z"/>',
  shield: '<path d="M12 3 5 6v5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>'
};
// Symbol zum Ziel. Nie ein Fragezeichen (wie Demenz): ohne Treffer die Sprechblase.
const goalIcon = (goal) => {
  const label = String(goal.label || '').toLocaleLowerCase('de');
  const id = String(goal.goal || goal.id || '');
  if (/grenz|schütz|schutz|sicher|nein sagen|abgrenz/u.test(label)) return ICONS.shield;
  if (/plan|vorbereit|organisier|schritt|regel|absprache|termin/u.test(label) || id === 'organize') return ICONS.plan;
  if (/versteh|verstehen|warum|einordnen/u.test(label) || id === 'understand') return ICONS.understand;
  if (/ruhe|ruhig|durchatmen|kraft|trost|mich selbst|für mich|nähe|tür offen/u.test(label) || id === 'self_care') return ICONS.heart;
  return ICONS.talk;
};
const plain = (label) => String(label || '').replace(/:\s*$/u, '');
// Die KI liefert Sätze manchmal schon mit Anführungszeichen; <q> setzt eigene. Sonst stünde „„…““ da.
const unquote = (text) => String(text || '').trim().replace(/^[„"“”‚‘'»«]+|[“”"„‘’'«»]+$/gu, '').trim();

const form = document.getElementById('translator-form');
const input = document.getElementById('translator-input');
const result = document.getElementById('translator-result');
const hint = document.getElementById('translator-empty-hint');
const ai = window.DemenzTranslatorAI;

// Wechselnde Beispiele im Eingabefeld (wie Demenz).
const placeholders = Array.isArray(data.placeholders) ? data.placeholders.filter(Boolean) : [];
if (input && placeholders.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let index = 0;
  setInterval(() => { if (!input.value && document.activeElement !== input) input.placeholder = placeholders[++index % placeholders.length]; }, 3500);
}

const show = (...nodes) => {
  result.replaceChildren(...nodes);
  result.hidden = false;
  result.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
const waiting = () => el('div', { className: 'translator-ai-wait', role: 'status' }, [
  el('p', { className: 'translator-ai-wait-title' }, [el('span', { className: 'translator-spinner', 'aria-hidden': 'true' }), 'Deine Antwort wird geschrieben …']),
  el('span', { className: 'translator-ai-wait-bar', 'aria-hidden': 'true' }),
  el('ol', { className: 'translator-ai-steps', 'aria-hidden': 'true' }, ['Situation einordnen', 'Dein Anliegen berücksichtigen', 'Passende Hilfe formulieren'].map((text) => el('li', { text })))
]);
const said = (text) => el('div', { className: 'translator-said' }, [el('div', { className: 'translator-said-text' }, [
  el('p', { className: 'translator-said-label', text: plain(data.heardLabel) || 'Die Situation' }),
  el('h2', { className: 'translator-said-bubble', text: `„${text}“` })
])]);
// Sicherheitshinweis: Text vom Server plus feste Hilfenummern der Marke (der Server liefert nie Nummern).
const safetyNote = (message) => el('aside', { className: 'safety-note', role: 'note' }, [
  message ? el('p', { text: message }) : null,
  texts.safetyNote ? el('p', { text: texts.safetyNote }) : null
]);
const notice = (text) => el('p', { className: 'translator-ai-status', role: 'status', text });
const newSituation = () => el('p', { className: 'sp-again' }, [el('button', { type: 'button', className: 'hs-btn hs-btn-light', text: 'Neue Situation eingeben', onclick: () => {
  input.value = ''; result.hidden = true; result.replaceChildren();
  input.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => input.focus({ preventScroll: true }), 400);
} })]);
const buyBlock = () => (typeof window.SpinoffAnswerBuy === 'function' ? window.SpinoffAnswerBuy() : null);

function answerNode(answer, goal) {
  const nodes = [];
  if (answer.safetyLevel && answer.safetyLevel !== 'standard') nodes.push(safetyNote(answer.safetyMessage));
  if (goal) nodes.push(el('p', { className: 'translator-chosen-ai-goal', text: `Dein Ziel: ${goal.label}` }));
  if (answer.kind === 'self_support') {
    nodes.push(el('h3', { className: 'translator-step', text: 'Das kann dir jetzt helfen' }),
      el('ol', { className: 'translator-self-support-steps' }, answer.steps.map((text) => el('li', { className: 'translator-meaning', text }))));
  } else {
    nodes.push(el('h3', { className: 'translator-step', text: plain(data.sayLabel) || 'Das kannst du sagen' }),
      el('div', { className: 'translator-phrases' }, answer.phrases.map((phrase) => el('div', { className: 'translator-phrase' }, [el('q', { text: unquote(phrase) })]))));
    if (answer.nextStep) nodes.push(el('h3', { className: 'translator-step', text: plain(data.doLabel) || 'Das kannst du tun' }), el('p', { className: 'translator-meaning translator-ai-next', text: answer.nextStep }));
  }
  if (answer.meaning) nodes.push(el('h3', { className: 'translator-step', text: 'Was dahintersteckt' }), el('p', { className: 'translator-meaning translator-ai-meaning', text: answer.meaning }));
  if (answer.avoid) nodes.push(el('p', { className: 'translator-ai-avoid' }, [el('strong', { text: answer.kind === 'self_support' ? 'Das hilft dir nicht: ' : 'Besser nicht: ' }), answer.kind === 'self_support' ? answer.avoid : `„${unquote(answer.avoid)}“`]));
  nodes.push(el('div', { className: 'translator-notes', role: 'note' }, [el('p', { className: 'translator-disclaimer' }, [
    'KI-Antworten können Fehler enthalten. Allgemeine Hinweise ohne Gewähr, keine Rechts- oder Therapieberatung. ',
    el('a', { className: 'text-link', href: '/datenschutz.html', text: 'Datenschutz und KI' })
  ])]));
  return el('div', { className: `translator-ai-answer${answer.kind === 'self_support' ? ' translator-ai-self-support' : ''}` }, nodes);
}

// Antwort zu einem Ziel holen und in den Platz unter den Zielen schreiben.
async function answerFor(text, goal, slot) {
  slot.replaceChildren(waiting());
  slot.scrollIntoView({ behavior: 'smooth', block: 'start' });
  let answer;
  try { answer = await ai.ask(text, goal ? { goal: { id: goal.goal, label: goal.label } } : {}); } catch { answer = { kind: 'error' }; }
  if (answer?.kind === 'answer' || answer?.kind === 'self_support') {
    slot.replaceChildren(answerNode(answer, goal), buyBlock(), newSituation());
    track('answer', goal?.goal ? String(goal.goal).slice(0, 40) : '');
    slot.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  slot.replaceChildren(special(answer) || notice('Das hat nicht geklappt. Bitte versuche es noch einmal.'));
}

// Sonderfälle wie auf der Demenz-Seite: Sicherheit, fremdes Thema, Rückfrage, aufgebraucht, Fehler.
function special(answer) {
  if (answer?.kind === 'safety') return safetyNote(answer.message || 'Bei Gefahr: Notruf 112.');
  if (answer?.kind === 'off_topic') return notice(texts.offTopic || 'Dabei kann ich hier nicht helfen. Beschreibe bitte eine Situation zum Thema dieser Seite.');
  if (answer?.kind === 'clarification' || answer?.kind === 'goal_clarification') {
    return el('div', { className: 'translator-ai-answer' }, [el('h3', { className: 'translator-step', text: 'Kurze Rückfrage' }), el('p', { className: 'translator-meaning', text: answer.question }),
      el('p', { className: 'translator-meaning', text: 'Ergänze deinen Text oben und tippe noch einmal auf den Knopf.' })]);
  }
  if (answer?.kind === 'access') {
    setTimeout(() => document.getElementById('preise')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 1200);
    return notice('Für heute sind die freien Antworten aufgebraucht. Unten siehst du, was bald kommt.');
  }
  if (answer?.reason === 'busy') return notice('Gerade sind viele Anfragen da. Bitte gleich noch einmal.');
  return null;
}

let running = false;
async function ask(text) {
  if (running) return;
  running = true;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    track('ask');
    show(said(text), waiting());
    let goals;
    try { goals = await ai.askGoals?.(text); } catch { goals = null; }
    const stop = special(goals);
    if (stop) { show(said(text), stop); if (goals?.kind === 'goal_clarification') input.focus(); return; }
    const list = goals?.kind === 'goals' && Array.isArray(goals.goals) ? goals.goals : [];
    const slot = el('div', { className: 'translator-goal-answer' });
    if (list.length > 1) {
      const heading = el('h2', { className: 'translator-goal-question', id: 'translator-goal-heading', tabindex: '-1', text: data.goalQuestion || 'Was möchtest du jetzt erreichen?' });
      const choices = el('div', { className: 'translator-goals translator-ai-goal-choices', role: 'group', 'aria-labelledby': 'translator-goal-heading' });
      for (const goal of list) {
        const choice = el('button', { type: 'button', className: 'translator-ai-goal-choice translator-goal', 'aria-pressed': 'false', onclick: () => {
          if (choices.dataset.busy === 'true') return;
          for (const other of choices.children) other.setAttribute('aria-pressed', String(other === choice));
          choices.dataset.busy = 'true';
          answerFor(text, goal, slot).finally(() => { choices.dataset.busy = 'false'; });
        } }, [svg(goalIcon(goal), 'translator-goal-icon'), el('span', { className: 'translator-goal-label', text: goal.label }), svg(ICONS.arrow, 'translator-goal-arrow')]);
        choices.append(choice);
      }
      show(said(text), el('section', { className: 'translator-ai translator-ai-goals' }, [heading, choices, slot]));
      heading.focus({ preventScroll: true });
      return;
    }
    show(said(text), slot);
    await answerFor(text, list[0], slot);
  } finally {
    running = false;
    button.disabled = false;
  }
}

if (form && input && result) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (text.length < 3) { if (hint) hint.textContent = 'Bitte zuerst einen Satz eintippen – oder eine Situation auswählen.'; input.focus(); return; }
    if (hint) hint.textContent = '';
    if (!ai) { show(notice('Das hat nicht geklappt. Bitte lade die Seite neu.')); return; }
    ask(text);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); form.requestSubmit(); }
  });
  // Kacheln: Situation ins Feld und direkt fragen (wie die Demenz-Kacheln).
  for (const tile of document.querySelectorAll('.e-tile[data-sp-tile]')) {
    tile.addEventListener('click', (event) => {
      event.preventDefault();
      const situation = tile.dataset.situation || tile.textContent.trim();
      input.value = situation;
      track('tile', tile.dataset.spTile);
      ask(situation);
    });
  }
}
// „Was steht euch zu?“: Aufklappen zählt je Betrag, der Knopf zeigt im Rauchtest nur „startet bald“.
for (const item of document.querySelectorAll('[data-claim]')) {
  item.addEventListener('toggle', () => { if (item.open) track('claim', item.dataset.claim); });
}
document.querySelector('[data-claim-cta]')?.addEventListener('click', () => {
  track('claimcta');
  const note = document.querySelector('[data-claim-soon]');
  if (note) { note.hidden = false; note.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
});
track('view', 'home');
