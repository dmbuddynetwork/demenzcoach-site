import '../abo/plan-data.js';

const data = window.DEMENZ_PLAN_DATA;
const { key, maxAge } = data.quizProgress;
const choices = { relation: data.relations, situation: data.situations, frequency: data.frequencies,
  dayTime: data.dayTimes, duration: data.durations, living: data.livings,
  goal: data.goals, burden: data.burdens, minutes: data.minutes };
const moments = new Set(data.situations.filter(item => item.say).map(item => item.key));
const images = { mama: 'v-umarmung.webp', papa: 'papa.webp', partner: 'paar.webp', grosseltern: 'grosseltern.webp', andere: 'chat-helferin-fragend-lossless.png' };
function previous() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (!saved) return null;
    const context = JSON.parse(saved.context);
    if (saved.version !== 1 || !Number.isFinite(saved.at) || saved.at > Date.now() || Date.now() - saved.at >= maxAge
      || !Array.isArray(context) || context.length !== 2 || !/^[a-z0-9_-]{1,30}$/u.test(context[0])
      || !(context[1] === '' || moments.has(context[1])) || typeof saved.screen !== 'string'
      || !saved.choices || typeof saved.choices !== 'object' || Array.isArray(saved.choices) || !Array.isArray(saved.tries)) {
      sessionStorage.removeItem(key); return null;
    }
    const fixed = {};
    for (const [name, items] of Object.entries(choices)) if (items.some(item => item.key === saved.choices[name])) fixed[name] = saved.choices[name];
    return { ...saved, context, choices: fixed, tries: data.tries.filter(item => saved.tries.includes(item.key)).map(item => item.key) };
  } catch { return null; }
}
function handoff(relation, { source, contextKey }) {
  if (window.DemenzKiFreigabe?.hasPaidAccess?.()) { location.assign('/abo/mein-plan.html'); return; }
  const old = previous();
  const context = window.DemenzSituationContext?.resolve(contextKey);
  const moment = old ? old.context[1] : moments.has(context?.planKey) ? context.planKey : '';
  const entrySource = old?.context[0] || source;
  const url = new URL('/start/', location.origin);
  url.searchParams.set('src', entrySource);
  if (moment) url.searchParams.set('m', moment);
  const fixed = { ...old?.choices, relation: relation.key };
  if (!fixed.situation && moment) fixed.situation = moment;
  // Existing same-tab checkpoint only: fixed choice keys, no second questionnaire.
  try { sessionStorage.setItem(key, JSON.stringify({ version: 1, at: Date.now(),
    context: JSON.stringify([entrySource, moment]), screen: old && old.screen !== 'relation' ? old.screen : 'name',
    choices: fixed, tries: old?.tries || [] })); } catch { /* The original first question still works without storage. */ }
  location.assign(url.pathname + url.search);
}
export function createInlineEntry({ source = 'result_inline', contextKey = '' } = {}) {
  source = ['result_inline', 'tricks_inline'].includes(source) ? source : 'result_inline';
  if (!document.querySelector('link[data-funnel-entry-style]')) {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/start/inline-entry.css'; css.dataset.funnelEntryStyle = ''; document.head.append(css);
  }
  const section = document.createElement('section'); section.className = 'funnel-entry'; section.setAttribute('aria-label', 'Persönliche Alltagshilfe');
  const intro = document.createElement('p'); intro.className = 'funnel-entry-intro'; intro.textContent = 'Persönliche Alltagshilfe';
  const heading = document.createElement('h2'); heading.textContent = 'Für wen suchst du Hilfe?';
  const list = document.createElement('div'); list.className = 'funnel-entry-choices';
  const selected = previous()?.choices.relation;
  for (const relation of data.relations) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'funnel-entry-choice';
    button.setAttribute('aria-pressed', String(selected === relation.key));
    const image = document.createElement('img'); image.src = '/assets/zeichnungen/' + images[relation.key]; image.alt = ''; image.width = 56; image.height = 48; image.loading = 'lazy';
    const label = document.createElement('span'); label.textContent = relation.label;
    const arrow = document.createElement('span'); arrow.className = 'funnel-entry-arrow'; arrow.setAttribute('aria-hidden', 'true'); arrow.textContent = selected === relation.key ? '✓' : '→';
    button.append(image, label, arrow); button.addEventListener('click', () => handoff(relation, { source, contextKey })); list.append(button);
  }
  const account = document.createElement('a'); account.href = '/abo/mein-plan.html'; account.className = 'funnel-entry-account'; account.textContent = 'Schon Mitglied? Deine Alltagshilfe öffnen';
  section.append(intro, heading, list, account);
  return section;
}
for (const placeholder of document.querySelectorAll('[data-funnel-entry]')) {
  placeholder.replaceWith(createInlineEntry({ source: 'tricks_inline', contextKey: placeholder.dataset.funnelContext || '' }));
}
