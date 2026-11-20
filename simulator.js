// Practice conversations (German and English). One thought per screen, styled like the iOS trainer:
// 1. Pick a situation (picture card) or describe your own.
// 2. The person says something; you tap one of three answer rows (marker, sentence, chevron).
// 3. Short, warm result: your choice, a better sentence if needed, the person's reply, then "Next" or "Try another way".
// 4. After at most five sentences: a calm ending with one tip and a quiet hint at the app.
// Only the situation, the conversation so far and the language are sent. The server stores nothing.
// Analytics (after consent) only receives fixed words and numbers, never typed text.
(() => {
  const root = document.getElementById('sim');
  const live = document.getElementById('sim-live');
  const dataElement = document.getElementById('sim-data');
  if (!root || !dataElement) return;
  const data = JSON.parse(dataElement.textContent);
  const ui = data.ui;
  const english = data.lang === 'en';
  const moods = ['upset', 'unsure', 'calmer', 'calm'];
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  // Only on a local machine may the AI address be overridden for testing.
  const endpoint = (local && new URLSearchParams(location.search).get('api')) || data.endpoint;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

  const track = (name, parameters) => { if (typeof websiteAnalytics !== 'undefined') websiteAnalytics.track(name, parameters); };
  const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
  const svgNS = 'http://www.w3.org/2000/svg';
  const h = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (name === 'class') node.className = value;
      else if (name === 'text') node.textContent = value;
      else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
      else node.setAttribute(name, value === true ? '' : value);
    }
    for (const child of children.flat()) if (child !== undefined && child !== null && child !== false) node.append(child);
    return node;
  };
  // Small line icons (check, x, bulb, chevron, arrow), drawn inline so no icon font is needed.
  const paths = {
    check: 'M5 12.5l4.5 4.5L19 7.5',
    cross: 'M7 7l10 10M17 7L7 17',
    bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z',
    chevron: 'M9 5l7 7-7 7',
    arrow: 'M5 12h14M13 6l6 6-6 6'
  };
  const icon = (name, className = 'sim-icon') => {
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', className);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', paths[name]);
    svg.append(path);
    return svg;
  };
  const top = () => root.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
  const upper = (text) => text ? text[0].toLocaleUpperCase() + text.slice(1) : text;
  const shuffle = (list) => { const copy = [...list]; for (let i = copy.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; } return copy; };
  const announce = (text) => { if (!live) return; live.textContent = ''; setTimeout(() => { live.textContent = text; }, 60); };

  // Own description: the picture of the situation sharing the most word stems, otherwise two hands.
  const stopwords = new Set(['ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'der', 'die', 'das', 'und', 'oder', 'mein', 'meine', 'meinen', 'meinem', 'meiner', 'dein', 'deine',
    'sein', 'seine', 'ihre', 'will', 'wollen', 'mama', 'papa', 'mutter', 'vater', 'oma', 'opa', 'sagt', 'sagen', 'nachts', 'immer', 'wieder', 'dann', 'wenn', 'nicht', 'mich', 'mir',
    'with', 'that', 'this', 'what', 'when', 'wants', 'mother', 'father', 'says', 'again', 'always', 'have', 'from', 'about', 'they', 'then', 'will', 'does', 'doesn']);
  const words = (text) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter((word) => word.length >= 4 && !stopwords.has(word)).map((word) => word.slice(0, 5));
  const vocab = data.situations.map((situation) => ({ situation, stems: new Set(words([situation.says, ...situation.kw].join(' '))) }));
  const pictureFor = (text) => {
    const found = words(text);
    const best = vocab.map(({ situation, stems }) => ({ situation, score: found.filter((stem) => stems.has(stem)).length })).filter((item) => item.score > 0).sort((a, b) => b.score - a.score)[0];
    return best?.situation ?? null;
  };

  const fresh = () => ({ person: null, turns: [], mood: 'unsure', round: 0, choices: [], result: null, before: null, picked: null,
    busy: false, done: false, ended: false, wrapUp: null, error: null, safety: null, offTopic: false, writing: false, good: 0 });
  const state = { view: 'home', showAll: false, freeOpen: false, session: 0, sit: null, ...fresh() };

  // ---------- Connection to the AI ----------
  const call = async (body) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 32000);
    try {
      const response = await fetch(endpoint, { method: 'POST', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal });
      if (response.status === 429) return { kind: 'error', reason: 'busy' };
      if (!response.ok) return { kind: 'error', reason: 'unavailable' };
      const value = await response.json();
      const text = (item, min, max) => typeof item === 'string' && [...item.trim()].length >= min && [...item.trim()].length <= max;
      if (value?.kind === 'off_topic') return { kind: 'off_topic' };
      if (value?.kind === 'safety') return text(value.message, 5, 1200) ? { kind: 'safety', message: value.message } : { kind: 'error', reason: 'unavailable' };
      const valid = value?.kind === 'sim' && text(value.reaction, 2, 220) && moods.includes(value.mood) && Array.isArray(value.choices) && value.choices.length === 3
        && value.choices.every((choice) => text(choice, 3, 140)) && text(value.person?.label, 3, 30)
        && (value.phase !== 'turn' || (['good', 'ok', 'tricky'].includes(value.feedback?.rating) && text(value.feedback?.why, 5, 340) && text(value.feedback?.better, 3, 180)))
        && (value.done !== true || (text(value.wrapUp?.worked, 5, 340) && text(value.wrapUp?.nextTime, 5, 340)));
      return valid ? value : { kind: 'error', reason: 'unavailable' };
    } catch {
      return { kind: 'error', reason: 'unavailable' };
    } finally {
      clearTimeout(timer);
    }
  };
  const requestBody = () => ({
    situation: state.sit.text, mode: state.sit.mode, ...(state.sit.who ? { who: state.sit.who } : {}),
    turns: state.turns.map(({ from, text }) => ({ from, text })),
    ...(state.turns.at(-1)?.from === 'you' ? { mood: state.mood } : {}), ...(english ? { language: 'en' } : {})
  });
  const who = () => upper(state.person?.label) || ui.thePerson;

  // ---------- Flow ----------
  const begin = async (sit) => {
    state.session += 1;
    const session = state.session;
    Object.assign(state, { view: 'scene', sit, ...fresh(), busy: true });
    if (sit.mode === 'line') state.turns = [{ from: 'person', text: sit.text }];
    track('simulator_start', { situation_key: sit.key || 'free', mode: sit.mode });
    render({ focus: true });
    const result = await call(requestBody());
    if (session !== state.session) return;
    state.busy = false;
    if (result.kind === 'safety') state.safety = result.message;
    else if (result.kind === 'off_topic') state.offTopic = true;
    else if (result.kind === 'error') state.error = result.reason;
    else {
      state.person = result.person;
      state.mood = result.mood;
      state.choices = shuffle(result.choices);
      if (sit.mode === 'description') {
        state.turns = [{ from: 'person', text: result.reaction }];
        sit.picture ||= pictureFor(sit.text);
      }
      announce(`${fill(ui.says, { who: who() })} ${state.turns.at(-1).text}`);
    }
    render({ focus: Boolean(state.error || state.safety || state.offTopic) });
  };

  const say = async (value) => {
    const text = value.replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!text || state.busy || state.done || state.turns.at(-1)?.from !== 'person') return;
    const session = state.session;
    // Snapshot so "Try another way" can take the sentence back.
    state.before = { turns: state.turns, mood: state.mood, choices: state.choices, round: state.round };
    Object.assign(state, { busy: true, error: null, picked: text, writing: false });
    state.turns = [...state.turns, { from: 'you', text }];
    state.round += 1;
    render();
    const result = await call(requestBody());
    if (session !== state.session) return;
    state.busy = false;
    if (result.kind === 'error') {
      // Take the sentence back so it can be said again.
      Object.assign(state, { ...state.before, error: result.reason, picked: null, before: null });
      return render();
    }
    if (result.kind === 'safety') { state.safety = result.message; return render({ focus: true }); }
    if (result.kind === 'off_topic') { state.offTopic = true; return render({ focus: true }); }
    state.mood = result.mood;
    state.turns = [...state.turns, { from: 'person', text: result.reaction }];
    state.result = { said: text, feedback: result.feedback, reaction: result.reaction };
    if (result.feedback.rating === 'good') state.good += 1;
    state.choices = result.done ? [] : shuffle(result.choices);
    if (result.done) { state.done = true; state.wrapUp = result.wrapUp; }
    track('simulator_turn', { round: state.round, rating: result.feedback.rating, mood: result.mood });
    if (result.done) track('simulator_done', { final_mood: result.mood, rounds: state.round, good_count: state.good, situation_key: state.sit.key || 'free' });
    announce(`${ui.verdict[result.feedback.rating]} ${fill(ui.answers, { who: who() })} ${result.reaction}`);
    render({ focus: true });
  };

  const next = () => {
    state.result = null;
    state.picked = null;
    if (state.done) {
      state.ended = true;
      announce(fill(ui.doneTitle[state.mood], { who: who() }));
    } else {
      announce(`${fill(ui.says, { who: who() })} ${state.turns.at(-1).text}`);
    }
    render({ focus: true });
  };

  const retry = () => {
    if (!state.before) return;
    Object.assign(state, { ...state.before, result: null, picked: null, before: null, done: false, wrapUp: null });
    render({ focus: true });
  };

  const home = () => { state.session += 1; state.view = 'home'; render({ focus: true }); };

  // ---------- Building blocks ----------
  const pictureOf = (calm = false) => {
    const base = state.sit.picture || state.sit;
    const image = calm && base.afterImage ? base.afterImage : (base.image || { src: data.fallbackImage, width: 480, height: 420 });
    return h('img', { class: 'sim-picture', src: image.src, width: image.width, height: image.height, alt: '' });
  };
  const heading = (id, text, className = '') => h('h2', { id, class: className || null, tabindex: '-1', 'data-focus': true, text });
  const dots = (label) => h('div', { class: 'sim-wait', role: 'status' },
    h('span', { class: 'sim-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('span', { text: label }));

  // The situation card: picture, who speaks, what they say (like the trainer's situation card in the app).
  const personCard = (line) => h('section', { class: 'sim-card sim-person', 'aria-labelledby': 'sim-says' },
    pictureOf(),
    h('div', { class: 'sim-person-text' },
      h('p', { id: 'sim-says', class: 'sim-label', text: fill(ui.says, { who: who() }) }),
      line ? h('p', { class: 'sim-line', text: line }) : dots(ui.prepare)));

  // One answer row, like LearningAnswerOptionRow: letter in a circle, the sentence, a chevron.
  const choiceRow = (choice, index) => {
    const picked = state.picked === choice;
    return h('button', {
      type: 'button',
      class: `sim-choice${picked ? ' is-picked' : ''}`,
      disabled: state.busy ? true : null,
      'aria-pressed': state.busy ? String(picked) : null,
      onclick: () => say(choice)
    },
    h('span', { class: 'sim-marker', 'aria-hidden': 'true', text: String.fromCharCode(65 + index) }),
    h('span', { class: 'sim-choice-text', text: choice }),
    icon('chevron', 'sim-icon sim-chevron'));
  };

  const errorNote = () => state.error ? h('div', { class: 'sim-note', role: 'alert' },
    h('p', { text: state.error === 'busy' ? ui.busy : ui.unavailable }),
    state.choices.length === 0 ? h('button', { type: 'button', class: 'sim-primary', onclick: () => begin(state.sit) }, h('span', { text: ui.retry })) : null,
    // Fallback without AI: the ready-made conversation trainer.
    h('a', { class: 'sim-quiet', href: data.trainerHref, text: ui.trainer })) : null;

  const question = () => {
    const last = state.turns.at(-1);
    const waitingForStart = state.busy && state.choices.length === 0;
    const own = () => {
      const field = h('textarea', { id: 'sim-say', rows: '2', maxlength: '200', placeholder: ui.ownPlaceholder, enterkeyhint: 'send', 'aria-label': ui.ownLabel });
      const form = h('form', { class: 'sim-own', autocomplete: 'off' }, field, h('button', { class: 'sim-primary', type: 'submit' }, h('span', { text: ui.sayButton }), icon('arrow')));
      form.addEventListener('submit', (event) => { event.preventDefault(); say(field.value); });
      return form;
    };
    const answers = state.error && state.choices.length === 0 ? null : h('section', { class: 'sim-answer', 'aria-labelledby': 'sim-ask' },
      heading('sim-ask', ui.ask),
      waitingForStart ? dots(ui.prepare) : state.choices.map(choiceRow),
      state.busy && !waitingForStart ? dots(fill(ui.wait, { who: who() })) : null,
      state.busy ? null : (state.writing ? own() : h('button', { type: 'button', class: 'sim-quiet', text: ui.ownOpen,
        onclick: () => { state.writing = true; render(); root.querySelector('#sim-say')?.focus(); } })));
    return [personCard(last?.from === 'person' ? last.text : (state.picked ? state.before?.turns.at(-1)?.text : null)), errorNote(), answers];
  };

  // Result after a tap, like LearningResultCard: verdict, your choice, a better sentence, why; then the reply.
  const resultView = () => {
    const { said, feedback, reaction } = state.result;
    const good = feedback.rating === 'good';
    const step = (kind, label, text) => h('div', { class: `sim-step is-${kind}` },
      h('span', { class: 'sim-step-icon' }, icon(kind === 'good' ? 'check' : 'cross')),
      h('div', {}, h('p', { class: 'sim-step-label', text: label }), h('p', { class: 'sim-step-text', text })));
    const actions = h('div', { class: 'sim-actions' },
      h('button', { type: 'button', class: 'sim-primary', onclick: next }, h('span', { text: state.done ? ui.finish : ui.next }), icon('arrow')),
      !good && !state.done ? h('button', { type: 'button', class: 'sim-quiet', onclick: retry, text: ui.tryAgain }) : null);
    return [
      h('section', { class: `sim-card sim-result is-${feedback.rating}`, 'aria-labelledby': 'sim-verdict' },
        h('div', { class: 'sim-verdict-row' },
          h('span', { class: 'sim-verdict-icon' }, icon(good ? 'check' : 'bulb')),
          heading('sim-verdict', ui.verdict[feedback.rating])),
        step(good ? 'good' : 'concern', ui.yourChoice, said),
        good ? null : step('good', ui.better, feedback.better),
        h('p', { class: 'sim-why', text: feedback.why })),
      h('section', { class: 'sim-card sim-person is-reply', 'aria-labelledby': 'sim-reply' },
        pictureOf(state.done && state.mood === 'calm'),
        h('div', { class: 'sim-person-text' },
          h('p', { id: 'sim-reply', class: 'sim-label', text: fill(ui.answers, { who: who() }) }),
          h('p', { class: 'sim-line', text: reaction }))),
      actions
    ];
  };

  const endView = () => {
    const calm = ['calm', 'calmer'].includes(state.mood);
    return [h('section', { class: 'sim-end', 'aria-labelledby': 'sim-done-title' },
      pictureOf(state.mood === 'calm'),
      heading('sim-done-title', fill(ui.doneTitle[state.mood], { who: who() })),
      h('p', { class: 'sim-end-text', text: calm ? state.wrapUp.worked : state.wrapUp.nextTime }),
      calm ? h('div', { class: 'sim-tip' },
        h('span', { class: 'sim-tip-icon' }, icon('bulb')),
        h('div', {}, h('p', { class: 'sim-step-label', text: ui.remember }), h('p', { text: state.wrapUp.nextTime }))) : null,
      h('div', { class: 'sim-actions' },
        h('button', { type: 'button', class: 'sim-primary', onclick: () => begin(state.sit) }, h('span', { text: ui.again }), icon('arrow')),
        h('button', { type: 'button', class: 'sim-quiet', onclick: home, text: ui.other })),
      h('p', { class: 'sim-app' }, ui.appLead, ' ',
        h('a', { href: data.appHref, 'data-store-link': 'simulator-done', onclick: () => track('simulator_cta_click', { target: 'app' }), text: ui.app })))];
  };

  // ---------- Screens ----------
  const scene = () => {
    const back = h('button', { type: 'button', class: 'sim-back', onclick: home }, h('span', { 'aria-hidden': 'true', text: '‹' }), ui.back);
    if (state.safety || state.offTopic) {
      return [back, h('div', { class: `sim-note${state.safety ? ' is-safety' : ''}`, role: 'alert' },
        h('p', { 'data-focus': true, tabindex: '-1', text: state.safety || ui.offTopic }),
        h('button', { type: 'button', class: 'sim-primary', onclick: home }, h('span', { text: ui.other })))];
    }
    if (state.ended) return [back, endView()];
    if (state.result) return [back, resultView()];
    return [back, question()];
  };

  const start = () => {
    const shown = state.showAll ? data.situations : data.situations.slice(0, data.firstCount);
    const tiles = h('ul', { class: 'sim-tiles', role: 'list' }, shown.map((situation) => h('li', {}, h('button', { type: 'button', class: 'sim-tile',
      onclick: () => begin({ key: situation.key, text: situation.says, mode: 'line', who: situation.who, image: situation.image, afterImage: situation.afterImage }) },
      h('img', { src: situation.image.src, width: situation.image.width, height: situation.image.height, alt: '', loading: 'lazy' }),
      h('span', { text: situation.says })))));
    let free = null;
    if (state.freeOpen) {
      const field = h('textarea', { id: 'sim-free', rows: '2', maxlength: '200', placeholder: ui.freePlaceholder, enterkeyhint: 'go' });
      const hint = h('p', { class: 'sim-hint', role: 'status' });
      free = h('form', { class: 'sim-free', autocomplete: 'off' },
        h('label', { for: 'sim-free', text: ui.freeLabel }), field, hint,
        h('button', { class: 'sim-primary', type: 'submit' }, h('span', { text: ui.freeButton }), icon('arrow')),
        h('p', { class: 'sim-fine' }, ui.freeNote, ' ', h('a', { href: data.privacyHref, text: ui.privacyLink })));
      free.addEventListener('submit', (event) => {
        event.preventDefault();
        const text = field.value.replace(/\s+/g, ' ').trim();
        if ([...text].length < 3) { hint.textContent = ui.freeTooShort; field.focus(); return; }
        begin({ key: '', text, mode: 'description', picture: null });
      });
    }
    return [tiles,
      state.showAll ? null : h('button', { type: 'button', class: 'sim-more', text: ui.more, onclick: () => { state.showAll = true; render(); } }),
      free || h('button', { type: 'button', class: 'sim-quiet', text: ui.freeOpen, onclick: () => { state.freeOpen = true; render(); root.querySelector('#sim-free')?.focus(); } })];
  };

  function render({ focus = false } = {}) {
    root.replaceChildren(...(state.view === 'home' ? start() : scene()).flat().filter(Boolean));
    document.body.classList.toggle('sim-playing', state.view === 'scene');
    if (!focus) return;
    if (state.view === 'home') { window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); return; }
    top();
    root.querySelector('[data-focus]')?.focus({ preventScroll: true });
  }

  // Direct entry via #situation=<key>.
  const key = decodeURIComponent(location.hash.replace(/^#situation=/, ''));
  const direct = location.hash.startsWith('#situation=') ? data.situations.find((situation) => situation.key === key) : null;
  if (direct) begin({ key: direct.key, text: direct.says, mode: 'line', who: direct.who, image: direct.image, afterImage: direct.afterImage });
  else render();
})();
