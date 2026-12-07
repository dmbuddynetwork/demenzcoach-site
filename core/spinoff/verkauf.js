// Verkaufs-Abschnitte der Spinoff-Startseite (Daniel, 7. Dez 2026: „Die Spinoffs sollten mindestens genauso optimiert sein
// wie die Demenz Coach App“). Gleicher Aufbau, gleiche Klassen und gleiche Bewegung wie de/verkauf.js, also derselbe Look aus
// de/verkauf.css. Die Inhalte kommen aus brand.json (texts.sales), eingebettet als <script type="application/json" id="sp-sales">.
// Unterschiede zu Demenz: keine Kasse (Rauchtest: Knopf zeigt „startet bald“), keine Stimmen (gibt es noch nicht, erfundene
// sind verboten), kein „Wer steht dahinter“ (Daniel: ohne Deborah), keine App.
// Reihenfolge wie Demenz: Schritte, Beispiele, Statt/Lieber, Vergleich, Situationen, Tricks, Aufruf, Preis, Vorteile, Fragen, Schluss.
const root = document.documentElement;
const data = (() => { try { return JSON.parse(document.getElementById('sp-sales')?.textContent || 'null'); } catch { return null; } })();
const brand = window.SITE_BRAND || {};
const utmContent = (() => { try { return new URLSearchParams(location.search).get('utm_content') || ''; } catch { return ''; } })();
const track = (event, key = '') => {
  try {
    const body = JSON.stringify({ key, utm_content: utmContent, path: location.pathname });
    if (!navigator.sendBeacon?.(`/c/${event}`, body)) fetch(`/c/${event}`, { method: 'POST', body, keepalive: true }).catch(() => {});
  } catch { /* Zählen stört nie */ }
};
if (data) mount(data);

function mount(s) {
  const img = name => `/core/spinoff/marken/${brand.id}/${name}.webp`;
  const size = name => s.dims?.[name] || [480, 400];
  const pricing = brand.pricing || {};
  const num = value => Number(String(value || '').replace(',', '.')) || 0;
  const euro = value => `${num(value).toFixed(2).replace('.', ',')} €`;
  const firstYear = num(pricing.yearly?.firstYear || pricing.yearly?.regular), yearly = num(pricing.yearly?.regular), monthly = num(pricing.monthly?.regular);
  const deal = firstYear && firstYear < yearly;
  const trialDays = Number(pricing.trialDays) || 0;
  const saving = monthly ? Math.floor((1 - firstYear / (monthly * 12)) * 100) : 0;
  const perDay = plan => Math.ceil(((plan === 'yearly' ? firstYear : monthly * 12) * 100) / 365);
  const startText = trialDays ? `${trialDays} Tage kostenlos testen` : 'Jetzt starten';
  const shortTerms = `${trialDays ? `${trialDays} Tage kostenlos, dann ` : ''}${deal ? `${euro(firstYear)} im ersten Jahr` : `${euro(yearly)} im Jahr`}. Online kündbar.`;
  const moneyBack = Number(pricing.moneyBackDays) || 30;

  const el = (tag, props = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'text') node.textContent = value;
      else if (key === 'html') node.innerHTML = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    }
    for (const child of [].concat(children)) if (child) node.append(child);
    return node;
  };
  const section = (cls, title, sub, children, id) => el('section', { class: `hs-section ${cls}`, id, 'aria-labelledby': id ? `${id}-title` : undefined }, [
    el('div', { class: 'hs-wrap' }, [title && el('h2', { id: id ? `${id}-title` : undefined, text: title }), sub && el('p', { class: 'hs-sub', text: sub }), ...children])
  ]);
  const ICON = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6z"/><path d="m9 12 2 2 4-4"/></svg>',
    cross: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>'
  };
  const checks = items => el('ul', { class: 'hs-checks' }, items.map(text => el('li', {}, [el('span', { class: 'hs-ico', html: ICON.check }), el('span', { text })])));
  // Rauchtest: Kaufknopf zählt den Tipp und zeigt ehrlich, dass es noch nicht losgeht. Keine Kasse, keine E-Mail.
  const soonText = s.comingSoon || `Danke! ${brand.name?.de || ''} startet in Kürze. Heute kannst du noch nicht kaufen. Die Antworten oben bleiben für dich frei.`;
  const buyButton = (plan, where) => el('button', { type: 'button', class: 'hs-btn', 'data-plan': plan, 'data-where': where, text: startText, onclick: event => {
    track('cta', `${plan}_${where}`.slice(0, 40));
    const host = event.currentTarget.closest('.hs-cta-wrap, .hs-plan, .hs-way, .hs-answer-buy') || event.currentTarget.parentElement;
    let note = host.querySelector(':scope > .sp-soon-note');
    if (!note) { note = el('p', { class: 'sp-soon-note', role: 'status', text: soonText }); host.append(note); }
    note.hidden = false;
  } });
  const yearlyCta = where => [el('div', { class: 'hs-cta-wrap' }, [buyButton('yearly', where)]), el('p', { class: 'hs-note', text: shortTerms })];

  // ---- Demo-Handys: der Ablauf als kleines Schauspiel (wie Demenz, mit den Sätzen der Marke) --------------------------
  const DEMO = s.demo;
  const demoRuns = [];
  const demoPhone = (index, label) => {
    const screen = el('div', { class: 'hs-ph-screen', 'aria-hidden': 'true' });
    const phone = el('div', { class: 'hs-phone', role: 'img', 'aria-label': label }, [
      el('div', { class: 'hs-ph-bar' }, [el('span', { text: '09:41' }), el('span', { class: 'hs-ph-island' }), el('span', { class: 'hs-ph-icons', text: '●●● ▮' })]), screen
    ]);
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const typeInto = async (node, text, speed, run) => {
      node.textContent = '';
      for (const char of text) { if (run.stop) return false; node.textContent += char; await wait(speed); }
      return true;
    };
    const build = [
      () => {
        const field = el('p', { class: 'hs-ph-field' }), caret = el('span', { class: 'hs-ph-caret' });
        const button = el('p', { class: 'hs-ph-btn', text: DEMO.button });
        screen.replaceChildren(el('p', { class: 'hs-ph-title', text: DEMO.question }), el('div', { class: 'hs-ph-input' }, [field, caret]),
          el('p', { class: 'hs-ph-small', text: 'Oder tippe auf einen typischen Moment:' }),
          el('div', { class: 'hs-ph-chips' }, DEMO.chips.map(text => el('span', { text }))), button);
        return { field, button };
      },
      () => {
        const card = el('div', { class: 'hs-ph-card' }), sentence = el('p', { class: 'hs-ph-say' }), after = el('p', { class: 'hs-ph-next' });
        const dots = el('p', { class: 'hs-ph-dots', html: '<span></span><span></span><span></span>' });
        card.append(el('p', { class: 'hs-ph-label', text: DEMO.answerLabel }), sentence, el('p', { class: 'hs-ph-label', text: 'Danach:' }), after);
        screen.replaceChildren(el('p', { class: 'hs-ph-head', text: 'Deine Hilfe' }), el('p', { class: 'hs-ph-label', text: DEMO.heardLabel }),
          el('p', { class: 'hs-ph-heard', text: `„${DEMO.says}“` }), dots, card);
        return { card, sentence, after, dots };
      },
      () => {
        const field = el('p', { class: 'hs-ph-chat-field' }), mine = el('p', { class: 'hs-ph-mine' }), dots = el('p', { class: 'hs-ph-dots', html: '<span></span><span></span><span></span>' });
        const reply = el('div', { class: 'hs-ph-card' }, [el('p', { class: 'hs-ph-label', text: DEMO.replyLabel }), el('p', { class: 'hs-ph-say', text: DEMO.reply })]);
        const practice = el('p', { class: 'hs-ph-btn hs-ph-btn-light', text: DEMO.practice });
        screen.replaceChildren(el('p', { class: 'hs-ph-head', text: 'Deine Hilfe' }),
          el('div', { class: 'hs-ph-card is-old' }, [el('p', { class: 'hs-ph-label', text: DEMO.answerLabel }), el('p', { class: 'hs-ph-say', text: `„${DEMO.answer}“` })]),
          mine, dots, reply, practice, el('div', { class: 'hs-ph-chat' }, [field, el('span', { class: 'hs-ph-send', text: '↑' })]));
        return { field, mine, dots, reply, practice };
      }
    ][index];
    const show = (node, on = true) => node.classList.toggle('is-shown', on);
    const finalState = () => {
      const parts = build();
      if (index === 0) { parts.field.textContent = DEMO.typed; show(parts.button); }
      if (index === 1) { parts.sentence.textContent = `„${DEMO.answer}“`; parts.after.textContent = DEMO.next; show(parts.card); }
      if (index === 2) { parts.mine.textContent = DEMO.ask; show(parts.mine); show(parts.reply); show(parts.practice); }
    };
    const loop = async run => {
      while (!run.stop) {
        const parts = build();
        if (index === 0) {
          await wait(500); if (!(await typeInto(parts.field, DEMO.typed, 55, run))) return;
          await wait(500); show(parts.button); parts.button.classList.add('is-pressed'); await wait(2600);
        } else if (index === 1) {
          await wait(400); show(parts.dots); await wait(1400); show(parts.dots, false); show(parts.card);
          if (!(await typeInto(parts.sentence, `„${DEMO.answer}“`, 38, run))) return;
          await wait(500); if (!(await typeInto(parts.after, DEMO.next, 22, run))) return; await wait(3200);
        } else {
          await wait(600); if (!(await typeInto(parts.field, DEMO.ask, 65, run))) return;
          await wait(400); parts.mine.textContent = DEMO.ask; parts.field.textContent = ''; show(parts.mine);
          await wait(500); show(parts.dots); await wait(1400); show(parts.dots, false); show(parts.reply);
          await wait(900); show(parts.practice); await wait(3200);
        }
      }
    };
    finalState();
    // Höhe an den Inhalt anpassen: sonst steht unter kurzen Schritten viel leerer Platz (Daniel, 7. Dez).
    // Gemessen wird der Endzustand, also der höchste Stand; beim Tippen wächst der Inhalt nie darüber hinaus.
    requestAnimationFrame(() => {
      const top = screen.getBoundingClientRect().top;
      const last = screen.lastElementChild;
      if (!last || !phone.clientWidth) return;
      const used = last.getBoundingClientRect().bottom - top + parseFloat(getComputedStyle(screen).paddingBottom);
      phone.style.aspectRatio = 'auto';
      phone.style.height = 'auto';
      screen.style.height = 'auto';
      screen.style.minHeight = `${Math.round(Math.max(used, phone.clientWidth * 1.25))}px`;
    });
    demoRuns.push({ phone, start: () => { const run = { stop: false }; loop(run); return run; } });
    return phone;
  };

  const focusInput = () => {
    const input = document.getElementById('translator-input');
    if (!input) return;
    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => input.focus({ preventScroll: true }), 450);
  };

  // ---- 1. So funktioniert es ----
  const steps = section('hs-band', 'So einfach geht es', s.stepsSub, [
    el('ol', { class: 'hs-steps' }, s.steps.map(([title, text], index) => el('li', {}, [
      demoPhone(index, title),
      el('div', {}, [el('p', { class: 'hs-step-no', text: `Schritt ${index + 1}` }), el('h3', { text: title }), el('p', { text })])
    ])))
  ], 'so-gehts');

  // ---- 2. So sieht eine Antwort aus (echte Antworten der KI dieser Seite) ----
  const exampleCard = (ex, index) => el('article', { class: 'hs-example', id: `hs-example-${index}`, role: 'tabpanel', 'aria-labelledby': `hs-example-tab-${index}`, hidden: index > 0 }, [
    el('div', { class: 'hs-ex-head' }, [
      el('img', { src: img(ex.img), width: size(ex.img)[0], height: size(ex.img)[1], alt: '', loading: 'lazy', decoding: 'async' }),
      el('div', {}, [el('p', { class: 'hs-ex-label', text: s.heardLabel }), el('p', { class: 'hs-ex-says', text: `„${ex.says}“` })])
    ]),
    el('p', { class: 'hs-ex-label', text: s.sayLabel }),
    el('ul', { class: 'hs-ex-phrases' }, ex.phrases.map(text => el('li', { text }))),
    el('p', { class: 'hs-ex-label', text: s.doLabel }),
    el('p', { class: 'hs-ex-todo', text: ex.todo }),
    el('div', { class: 'hs-ex-trick' }, [
      el('img', { src: img(ex.trick[2]), width: size(ex.trick[2])[0], height: size(ex.trick[2])[1], alt: '', loading: 'lazy', decoding: 'async' }),
      el('div', {}, [el('p', { class: 'hs-ex-label', text: 'Dieser Trick hilft' }), el('h3', { text: ex.trick[0] }), el('p', { text: ex.trick[1] })])
    ])
  ]);
  const exampleTabs = el('div', { class: 'hs-ex-tabs', role: 'tablist', 'aria-label': 'Beispiele' }, s.examples.map((ex, index) => el('button', {
    type: 'button', role: 'tab', id: `hs-example-tab-${index}`, 'aria-controls': `hs-example-${index}`, 'aria-selected': String(index === 0), text: ex.tab,
    onclick: event => {
      for (const tab of exampleTabs.children) tab.setAttribute('aria-selected', String(tab === event.currentTarget));
      for (const [i, panel] of examplePanels.entries()) panel.hidden = i !== index;
    }
  })));
  const examplePanels = s.examples.map(exampleCard);
  const examples = section('', 'So sieht eine Antwort aus', s.examplesSub, [exampleTabs, ...examplePanels,
    el('p', { class: 'hs-ex-try' }, [el('button', { type: 'button', class: 'hs-btn hs-btn-light', text: 'Mit deiner Situation ausprobieren', onclick: focusInput }),
      el('span', { class: 'hs-quiet', text: 'Kostenlos und ohne Anmeldung.' })])], 'beispiele');

  // ---- 3. Statt / Lieber ----
  const swap = section('', 'Ein Satz macht den Unterschied', s.swapSub, [
    el('ul', { class: 'hs-swap' }, s.swap.map(([before, after]) => el('li', {}, [
      el('p', { class: 'hs-before' }, [el('span', { class: 'hs-tag', text: 'Statt' }), el('span', { text: `„${before}“` })]),
      el('p', { class: 'hs-after' }, [el('span', { class: 'hs-tag', text: 'Lieber' }), el('span', { text: `„${after}“` })])
    ])))
  ]);

  // ---- 4. Drei Wege ----
  const ways = section('', s.waysTitle || 'Drei Wege durch einen schweren Moment', s.waysSub, [
    el('div', { class: 'hs-ways' }, s.ways.map(([title, time, items], index) => {
      const ours = index === s.ways.length - 1;
      return el('article', { class: `hs-way${ours ? ' is-ours' : ''}` }, [
        el('h3', { text: title }), el('p', { class: 'hs-way-time', text: time }),
        el('ul', {}, items.map(text => el('li', {}, [el('span', { class: 'hs-ico', html: ours ? ICON.check : ICON.cross }), el('span', { text })]))),
        ours ? buyButton('yearly', 'vergleich') : null
      ]);
    }))
  ]);

  // ---- 5. Situationen: Tippen füllt das Feld oben und fragt die KI (wie die Kacheln) ----
  const askTile = key => document.querySelector(`.e-tile[data-sp-tile="${key}"]`)?.click();
  const situations = section('hs-band', 'Eine Hilfe für viele Situationen', s.situationsSub, [
    el('ul', { class: 'hs-cases', role: 'list' }, s.situations.map(([key, title, text]) => el('li', {}, [el('a', { class: 'hs-case', href: '#top', onclick: event => { event.preventDefault(); askTile(key); } }, [
      el('img', { src: img(key), width: size(key)[0], height: size(key)[1], alt: '', loading: 'lazy', decoding: 'async' }),
      el('span', {}, [el('strong', { text: title }), el('span', { text })])
    ])])))
  ]);

  // ---- 6. Tricks ----
  const tricks = section('', 'Kleine Tricks für den Alltag', s.tricksSub, [
    el('ul', { class: 'hs-tricks', role: 'list' }, s.tricks.map(([name, title, text]) => el('li', {}, [el('div', { class: 'hs-trick' }, [
      el('img', { src: img(name), width: size(name)[0], height: size(name)[1], alt: '', loading: 'lazy', decoding: 'async' }),
      el('span', {}, [el('strong', { text: title }), el('span', { text })])
    ])])))
  ], 'tricks');

  // ---- 7. Zwischen-Aufruf ----
  const band = el('section', { class: 'hs-section hs-cta-band' }, [el('div', { class: 'hs-wrap hs-narrow' }, [
    el('h2', { text: s.band[0] }), el('p', { class: 'hs-sub', text: s.band[1] }), ...yearlyCta('band')
  ])]);
  const miniCta = where => el('div', { class: 'hs-mini-cta' }, [...yearlyCta(where)]);
  for (const [block, where] of [[steps, 'schritte'], [examples, 'beispiele']]) block.querySelector('.hs-wrap').append(miniCta(where));

  // ---- 8. Preis ----
  const planCard = plan => el('article', { class: `hs-plan${plan === 'yearly' ? ' is-best' : ''}`, 'data-plan-card': plan }, [
    plan === 'yearly' ? el('p', { class: 'hs-plan-badge', text: saving >= 10 ? `Bester Preis · Spare ${saving} %` : 'Bester Preis' }) : null,
    el('h3', { text: plan === 'yearly' ? '12-Monats-Plan' : '1-Monats-Plan' }),
    el('p', { class: 'hs-plan-price' }, plan === 'yearly'
      ? [el('strong', { text: euro(Math.round(firstYear / 12 * 100) / 100) }), el('span', { text: ' im Monat' })]
      : [el('strong', { text: euro(monthly) }), el('span', { text: ' im Monat' })]),
    el('p', { class: 'hs-plan-then', text: plan === 'yearly' ? (deal ? `${euro(firstYear)} im ersten Jahr, danach ${euro(yearly)} im Jahr` : `${euro(yearly)} im Jahr`) : 'Monatlich kündbar' }),
    el('p', { class: 'hs-plan-day', text: `Weniger als ${perDay(plan)} Cent am Tag` }),
    plan === 'yearly' ? el('div', { class: 'hs-cta-wrap' }, [buyButton('yearly', 'preis_jahr')]) : buyButton('monthly', 'preis_monat'),
    el('p', { class: 'hs-plan-terms', text: plan === 'yearly' ? shortTerms : `${trialDays ? `${trialDays} Tage kostenlos, dann ` : ''}${euro(monthly)} im Monat. Online kündbar.` }),
    checks(s.features)
  ]);
  const guarantee = el('div', { class: 'hs-guarantee' }, [el('span', { class: 'hs-seal', html: ICON.shield }), el('p', {}, [
    el('strong', { text: `${moneyBack} Tage Geld-zurück-Garantie` }),
    el('span', { text: 'Hilft es dir nicht, bekommst du dein Geld zurück. Ohne Begründung.' })
  ])]);
  const prices = section('', 'Wähle deinen Plan', null, [
    el('div', { class: 'hs-plans' }, [planCard('yearly'), planCard('monthly')]), guarantee,
    el('p', { class: 'hs-legal', text: 'Alle Preise inklusive MwSt.' })
  ], 'preise');

  // ---- 9. Vorteile ----
  const perks = section('hs-band', 'Kein Haken. Kein Fachwissen. Kein Warten.', null, [el('ul', { class: 'hs-perks' },
    s.perks.map(([title, text]) => el('li', {}, [el('span', { class: 'hs-ico', html: ICON.check }), el('div', {}, [el('h3', { text: title }), el('p', { text })])])))]);

  // ---- 10. Fragen ----
  const faq = section('', 'Häufige Fragen', null, [el('div', { class: 'hs-faq' },
    s.faq.map(([question, answer]) => el('details', {}, [el('summary', { text: question }), el('p', { text: answer })])))]);

  // ---- 11. Schluss ----
  const [finalImg, finalAlt, finalTitle, finalSub] = s.final;
  const final = el('section', { class: 'hs-section hs-final' }, [el('div', { class: 'hs-wrap hs-narrow' }, [
    el('img', { src: img(finalImg), width: size(finalImg)[0], height: size(finalImg)[1], alt: finalAlt, loading: 'lazy', decoding: 'async' }),
    el('h2', { text: finalTitle }), el('p', { class: 'hs-sub', text: finalSub }), ...yearlyCta('schluss')
  ])]);

  const anchor = document.querySelector('.home-situations') || document.getElementById('translator-result');
  if (!anchor) return;
  const sales = el('div', { class: 'hs', id: 'verkauf' }, [steps, examples, swap, ways, situations, tricks, band, prices, perks, faq, final]);
  anchor.after(sales);
  [...sales.children].filter(node => node.matches('.hs-section:not(.hs-cta-band):not(.hs-final)')).forEach((node, index) => node.classList.toggle('hs-band', index % 2 === 0));

  // Kauf-Block unter jeder KI-Antwort (wie Demenz), von core/spinoff/sales.js aufgerufen.
  window.SpinoffAnswerBuy = () => el('aside', { class: 'hs-answer-buy', 'aria-label': `${brand.name?.de || ''} freischalten` }, [
    el('p', { class: 'hs-answer-buy-kicker', text: s.answerBuy?.[0] || 'Wenn das morgen wieder passiert:' }),
    el('h3', { text: s.answerBuy?.[1] || 'Dann hast du sofort die passenden Worte' }),
    el('ul', { class: 'hs-answer-buy-list' }, s.features.slice(0, 3).map(text => el('li', {}, [el('span', { class: 'hs-ico', html: ICON.check }), el('span', { text })]))),
    ...yearlyCta('antwort'),
    el('p', { class: 'hs-answer-buy-seal' }, [el('span', { class: 'hs-ico', html: ICON.shield }), el('span', { text: `${moneyBack} Tage Geld‑zurück‑Garantie` })])
  ]);

  // Demo-Handys laufen nur, solange sie zu sehen sind.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!calm && 'IntersectionObserver' in window) {
    const running = new Map();
    const demoWatch = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const demo = demoRuns.find(item => item.phone === entry.target);
        if (!demo) continue;
        if (entry.isIntersecting && !running.has(demo)) running.set(demo, demo.start());
        else if (!entry.isIntersecting && running.has(demo)) { running.get(demo).stop = true; running.delete(demo); }
      }
    }, { threshold: .35 });
    demoRuns.forEach(item => demoWatch.observe(item.phone));

    root.classList.add('hs-anim');
    const groups = [['.hs-steps li', 'side'], ['.hs-example:not([hidden])', 'up'], ['.hs-swap li', 'up'], ['.hs-way', 'up'], ['.hs-cases li', 'pop'],
      ['.hs-tricks li', 'pop'], ['.hs-plan', 'up'], ['.hs-guarantee', 'up'], ['.hs-perks li', 'up'], ['.hs-final img', 'pop']];
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('is-in'); reveal.unobserve(entry.target); }
    }, { rootMargin: '0px 0px -12% 0px', threshold: .12 });
    for (const [selector, kind] of groups) {
      sales.querySelectorAll(selector).forEach((node, index) => { node.dataset.hsReveal = kind; node.style.setProperty('--hs-i', String(index % 3)); reveal.observe(node); });
    }
    const playExample = panel => { panel.classList.remove('is-playing'); void panel.offsetWidth; panel.classList.add('is-playing'); };
    const exampleWatch = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) { playExample(entry.target); exampleWatch.unobserve(entry.target); }
    }, { threshold: .35 });
    examplePanels.forEach(panel => exampleWatch.observe(panel));
    exampleTabs.addEventListener('click', () => { const open = examplePanels.find(panel => !panel.hidden); if (open) { open.classList.add('is-in'); playExample(open); } });
  }
}
