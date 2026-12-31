// Verkaufs-Startseite (Daniel, 27. Nov 2026: „eine optimierte Sales-Startseite … relativ lang … typisch aufgebaut wie
// Sales-Seiten, wie zB bei Propstage“). Seit 28. Nov für alle Besucher (Daniel: „stelle die neue 100% online“); ?home=a zeigt die alte Seite, sie bleibt
// unverändert. Die Zuteilung passiert schon im <head> von /de/ (Klasse html.home-b), damit nichts flackert.
// Aufbau wie Propstage: Ausprobieren oben (unser Eingabefeld), Vertrauen, drei Schritte, Vorher/Nachher, Stimmen, Vergleich,
// viele Situationen, Preis mit Garantie, Vorteile, Fragen, Schluss. Jeder Kaufknopf öffnet sofort die Kasse (abo/kasse.js).
// Keine erfundenen Bewertungen, Zahlen oder Uhren. Stimmen aus start/stimmen.js (Vornamen mit Zustimmung).
import { commonFaq } from '/de/faq-allgemein.js?v=20261128a';

const root = document.documentElement;
const arm = root.dataset.homeArm || 'a';
const track = (name, extra = {}) => { try { window.DemenzConsent?.track?.(name, { home_arm: arm, ...extra }); } catch { /* ohne Einwilligung nichts */ } };
track('home_arm_view');
if (arm === 'b') mount();

function mount() {
  const params = new URLSearchParams(location.search);
  const config = window.DEMENZ_ABO_CONFIG || {};
  const clean = (value, max = 30) => String(value || '').toLowerCase().replace(/[^a-z0-9_-]/gu, '').slice(0, max);
  // Quelle „home_<kanal>“: Käufe über diese Seite sind in Kasse und Stripe vom Rest getrennt.
  // /chat/ (Debby-Chat, 7. Dez 2026) nutzt dieselbe Verkaufsseite: Quelle „chat_<kanal>“ und Zähler-Weg „chat“.
  const page = root.dataset.homePage === 'chat' ? 'chat' : 'home';
  const source = `${page}_${clean(root.dataset.homeSrc || params.get('src') || params.get('utm_source')) || 'direkt'}`.slice(0, 30);
  const campaign = clean(root.dataset.homeCampaign || params.get('utm_campaign') || params.get('k'), 60);
  const load = src => new Promise(resolve => { const s = document.createElement('script'); s.src = src; s.onload = s.onerror = resolve; document.head.append(s); });
  // Zähler ohne Einwilligung (abo/zaehler.js, nur Summen je Tag und Schritt, keine Quelle und kein Reel-Name): Weg „reel“ für
  // Besucher über die Reel-Kurz-Links (src=fbreel, igreel …), sonst „home“ (Daniel, 28. Nov 2026, Thread „Reels direkt auf die Startseite“).
  const way = page === 'chat' ? 'chat' : /reel$/.test(clean(root.dataset.homeSrc || params.get('src'))) ? 'reel' : 'home';
  const tallyReady = load('/abo/zaehler.js');
  const tally = stage => { tallyReady.then(() => window.DemenzZaehler?.once(`${way}_${stage}`)); };
  const tallyCheckout = name => {
    if (name === 'checkout_sheet_ready') tally('kasse');
    else if (name === 'apple_pay_quick_tap') tally('applepay');
    else if (name === 'apple_pay_quick_confirm') tally('applepay_ok');
  };
  tally('view');
  // Kacheln (Daniel, 29. Nov 2026): Zielfrage und Antwort bleiben auf /de/. Gezählt wird der Tipp („home_tile“) und die
  // Antwort danach („home_tile_answer“), je Seitenaufruf einmal. Eine getippte Frage beendet den Kachel-Weg.
  let tileAnswer = false;
  document.addEventListener('submit', event => {
    const input = document.getElementById('translator-input');
    if (event.target?.id === 'translator-form' && input?.value.trim()) { tileAnswer = false; tally('ask'); }
  }, true);
  document.addEventListener('demenz:home-tile', event => {
    // Direktlink aus einer Anzeige (?moment=, 1. Dez 2026): nicht als Kachel-Tipp zählen, damit die Kachel-Auswertung
    // sauber bleibt. Die Anzeige misst Stripe (Quelle home_<src>, Anzeige utm_content).
    if (event.detail?.via === 'link') { track('home_moment', { tile: String(event.detail?.key || '').slice(0, 30) }); return; }
    tileAnswer = true;
    tally('tile');
    track('home_tile', { tile: String(event.detail?.key || '').slice(0, 30) });
  });

  // ---- Preise: feste Werte, dann die Werte des Servers (wie /hilfe/ und /start/) ------------------------------------
  let offer = { yearly: 6999, monthly: 1299, trialDays: 7 };
  let offersOn = true;
  // Bis der Server den Willkommenspreis bestätigt (oder absagt), zeigen wir den erwarteten Preis (Kaufweg-Test, 1. Dez 2026:
  // vorher sprang die Seite 1 bis 2,5 Sekunden lang von 69,99 € auf 49,99 €). Kasse und Apple Pay warten auf die Antwort.
  let introPending = true;
  let provisional = { firstYear: 4999 };
  const deal = () => (offersOn ? window.DemenzAngebot?.current?.() || (introPending ? provisional : null) : null);
  const firstYear = () => deal()?.firstYear ?? offer.yearly;
  const euro = cents => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(cents / 100);
  const saving = () => Math.floor((1 - firstYear() / (offer.monthly * 12)) * 100);
  const trial = () => offer.trialDays > 0;
  // Preis pro Tag nur als Zusatz (Daniel, 28. Nov). Der Gesamtpreis bleibt groß und klar (Preisangabenverordnung).
  const perDay = plan => Math.ceil((plan === 'yearly' ? firstYear() : offer.monthly * 12) / 365);
  const perDayText = plan => `Weniger als ${perDay(plan)} Cent am Tag`;
  const startText = () => (trial() ? `${offer.trialDays} Tage kostenlos testen` : 'Jetzt starten');
  const shortTerms = plan => `${trial() ? `${offer.trialDays} Tage kostenlos, dann ` : ''}${plan === 'yearly'
    ? (deal() ? `${euro(firstYear())} im ersten Jahr` : `${euro(offer.yearly)} im Jahr`) : `${euro(offer.monthly)} im Monat`}. Online kündbar.`;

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
  const buyButton = (plan, where, label) => el('button', { type: 'button', class: 'hs-btn', 'data-hs-buy': where, 'data-plan': plan, text: label || startText() });
  // Apple Pay sofort auf jedem Jahres-Knopf (Daniel 28 Nov): Stripes unsichtbarer Express-Knopf liegt über unserem Knopf.
  // Nur auf Geräten mit Apple Pay. Alle Knöpfe teilen eine Stripe-Sitzung (kasse.js merkt sie sich je Konto und Plan).
  const canApplePay = (() => { try { if (window.ApplePaySession?.canMakePayments?.() === true) return true; } catch { /* Apple-Gerät prüfen */ } return /Macintosh|Mac OS X|iPhone|iPad|iPod/.test(navigator.userAgent || ''); })();
  let apObserver = null;
  // Beobachtet wird die Hülle: Der Platz für Apple Pay ist bis zum Einbau versteckt und hätte keine Fläche.
  const apWatch = wrap => {
    if (!canApplePay || !('IntersectionObserver' in window)) return;
    apObserver ||= new IntersectionObserver(entries => { for (const entry of entries) if (entry.isIntersecting) { apObserver.unobserve(entry.target); mountSlot(entry.target.querySelector('.hs-ap-slot')); } }, { rootMargin: '400px 0px' });
    apObserver.observe(wrap);
  };
  // iPhone: Die Kaufknöpfe unter Antwort, Schritten, Beispielen, Stimmen und Schluss führen in den App Store (Daniel, 26. Dez
  // 2026). Die App verkauft, die Web-Kasse nicht. Die Pläne unter „Wähle deinen Plan“ bleiben für den Kauf im Browser.
  const appFirst = page === 'home' && root.dataset.weg === 'app';
  const storeURL = place => `${globalThis.SITE_BRAND?.app?.appStoreURL || 'https://apps.apple.com/app/apple-store/id6790763941'}?pt=${globalThis.SITE_BRAND?.app?.appStoreProviderToken || '120702089'}&ct=web_iphone_${place}&mt=8`;
  const storeCta = where => [
    el('a', { class: 'hs-btn hs-store-btn', href: storeURL(where), 'data-store-link': `iphone-${where}`, onclick: () => { tally('app'); track('home_sales_app', { place: `iphone_${where}` }); }, text: 'Im App Store laden' }),
    el('p', { class: 'hs-store-note', text: 'Laden ist kostenlos. Für die Antworten brauchst du ein Abo.' }),
    el('a', { class: 'hs-link hs-store-web', href: '#preise', text: 'Lieber im Browser nutzen' })
  ];
  const yearlyCta = where => {
    if (appFirst) return storeCta(where);
    const wrap = el('div', { class: 'hs-cta-wrap' }, [buyButton('yearly', where), el('div', { class: 'hs-ap-slot', hidden: true, 'data-ap': where })]);
    apWatch(wrap);
    // Reihenfolge: Knopf, Preis direkt darunter, dann der Link zu anderen Zahlarten.
    return [wrap, el('p', { class: 'hs-note' }),
      el('button', { type: 'button', class: 'hs-link hs-ap-alt', 'data-hs-buy': `${where}_andere`, 'data-plan': 'yearly', hidden: true, text: 'Mit Karte oder anderer Zahlart bezahlen' })];
  };
  const ICON = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 4.4 3 8.3 7 9.5 4-1.2 7-5.1 7-9.5V6z"/><path d="m9 12 2 2 4-4"/></svg>',
    cross: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>'
  };
  const checks = items => el('ul', { class: 'hs-checks' }, items.map(text => el('li', {}, [el('span', { class: 'hs-ico', html: ICON.check }), el('span', { text })])));

  // ---- 0. Erster Bildschirm (Daniel, 28. Nov): nur Überschrift, Eingabe mit beschriftetem Knopf und die Situationen.
  // Kein Kaufknopf, kein Preis, keine Zusatz-Häkchen („zu viel text, zu unruhig“).

  // ---- Demo-Handys (Daniel, 28. Nov: „du sollst ja zeigen wie man sachen eingibt, welche antworten erscheinen, das als demo“)
  // Drei kleine Handys spielen den Ablauf vor: Text wird getippt, die Antwort erscheint, dann eine Nachfrage. Sie laufen nur,
  // solange sie zu sehen sind, und wiederholen sich. Mit „weniger Bewegung“ zeigen sie gleich das fertige Bild.
  const DEMO = {
    typed: 'Mama packt jeden Abend ihre Tasche, weil sie angeblich zur Arbeit muss.',
    says: 'Ich muss zur Arbeit!',
    answer: 'Du warst immer so fleißig. Erzähl mir, was heute ansteht.',
    next: 'Gib ihr danach eine kleine Aufgabe, zum Beispiel Handtücher falten.',
    ask: 'Sie wird trotzdem unruhig.',
    reply: 'Setz dich zu ihr und sag: „Ich bleibe bei dir. Wir machen das zusammen.“'
  };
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
        const button = el('p', { class: 'hs-ph-btn', text: 'Hilfe finden →' });
        screen.replaceChildren(el('p', { class: 'hs-ph-title', text: 'Was ist gerade mit Mama los?' }), el('div', { class: 'hs-ph-input' }, [field, caret]),
          el('p', { class: 'hs-ph-small', text: 'Oder tippe auf einen typischen Moment:' }),
          el('div', { class: 'hs-ph-chips' }, ['Will nach Hause', 'Will nichts essen', 'Sucht etwas', 'Unruhig am Abend'].map(text => el('span', { text }))), button);
        return { field, button };
      },
      () => {
        const card = el('div', { class: 'hs-ph-card' }), sentence = el('p', { class: 'hs-ph-say' }), after = el('p', { class: 'hs-ph-next' });
        const dots = el('p', { class: 'hs-ph-dots', html: '<span></span><span></span><span></span>' });
        card.append(el('p', { class: 'hs-ph-label', text: 'Sag ruhig:' }), sentence, el('p', { class: 'hs-ph-label', text: 'Danach:' }), after);
        screen.replaceChildren(el('p', { class: 'hs-ph-head', text: 'Deine Hilfe' }), el('p', { class: 'hs-ph-label', text: 'Mama sagt:' }),
          el('p', { class: 'hs-ph-heard', text: `„${DEMO.says}“` }), dots, card);
        return { card, sentence, after, dots };
      },
      () => {
        const field = el('p', { class: 'hs-ph-chat-field' }), mine = el('p', { class: 'hs-ph-mine' }), dots = el('p', { class: 'hs-ph-dots', html: '<span></span><span></span><span></span>' });
        const reply = el('div', { class: 'hs-ph-card' }, [el('p', { class: 'hs-ph-label', text: 'Versuch es so:' }), el('p', { class: 'hs-ph-say', text: DEMO.reply })]);
        const practice = el('p', { class: 'hs-ph-btn hs-ph-btn-light', text: 'Gespräch üben' });
        screen.replaceChildren(el('p', { class: 'hs-ph-head', text: 'Deine Hilfe' }),
          el('div', { class: 'hs-ph-card is-old' }, [el('p', { class: 'hs-ph-label', text: 'Sag ruhig:' }), el('p', { class: 'hs-ph-say', text: `„${DEMO.answer}“` })]),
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
    demoRuns.push({ phone, start: () => { const run = { stop: false }; loop(run); return run; } });
    return phone;
  };

  // ---- 1. So funktioniert es --------------------------------------------------------------------------------------
  const steps = section('hs-band', 'So einfach geht es', 'Drei Schritte. Ohne Vorwissen.', [
    el('ol', { class: 'hs-steps' }, [
      ['app-schreiben.webp', 'Beschreibe den Moment', 'Tippe oder sprich. Zum Beispiel: „Mama packt jeden Abend ihre Tasche.“', 'Startseite der App mit der Frage: Was ist gerade mit Mama los?'],
      ['app-antwort.webp', 'Lies, was du sagen kannst', 'Ein ruhiger Satz für den Moment. Dazu eine kleine Idee für danach.', 'Antwort der App mit einem ruhigen Satz zum Sagen.'],
      ['app-antwort-persoenlich.webp', 'Frag nach oder übe', 'Passt der Satz nicht? Frag weiter. Oder übe das Gespräch vorher in Ruhe.', 'Persönliche Antwort der App mit Knöpfen zum Nachfragen.']
    ].map(([img, title, text, alt], index) => el('li', {}, [
      demoPhone(index, alt),
      el('div', {}, [el('p', { class: 'hs-step-no', text: `Schritt ${index + 1}` }), el('h3', { text: title }), el('p', { text })])
    ])))
  ], 'so-gehts');

  // ---- 1b. So sieht eine Antwort aus (echte Antworten der Seite, mit Zeichnungen; Daniel, 28. Nov) --------------------
  const EXAMPLES = [
    { tab: 'Will nach Hause', img: 'nach-hause.webp', w: 480, h: 664, says: 'Ich will nach Hause.', href: '/de/ratgeber/demenz-nach-hause-was-sagen.html',
      phrases: ['Du möchtest nach Hause. Erzähl mir, wie es da ist.', 'Du fühlst dich hier gerade nicht wohl. Ich bin bei dir.', 'Wollen wir zusammen eine kleine Runde gehen?'],
      todo: 'Geht zusammen ein paar Schritte, zum Beispiel ans Fenster oder in den Garten. Danach gibt es etwas zu trinken.',
      trick: ['Fotoalbum', 'Schaut zusammen ein Album mit alten Fotos an. Bilder von früher geben Gesprächsstoff.', 'illu-trick-fotoalbum'] },
    { tab: 'Wirft Diebstahl vor', img: 's-money.webp', w: 480, h: 396, says: 'Du hast mein Geld gestohlen!', href: '/de/demenz-uebersetzer/du-hast-mein-geld-gestohlen.html',
      phrases: ['Das ist schlimm, wenn das Geld weg ist. Ich helfe dir beim Suchen.', 'Du möchtest, dass deine Sachen sicher sind. Das verstehe ich.', 'Lass uns gemeinsam schauen, wo es sein könnte.'],
      todo: 'Merke dir Lieblingsverstecke. Oft tauchen Dinge an denselben Orten wieder auf.',
      trick: ['Eigenes Portemonnaie', 'Gib der Person ein Portemonnaie mit etwas Kleingeld, das sie behalten darf.', 'illu-trick-portemonnaie'] },
    { tab: 'Will nicht duschen', img: 'tuch-mama.webp', w: 480, h: 505, says: 'Ich will nicht duschen.', href: '/de/demenz-uebersetzer/ich-will-nicht-duschen.html',
      phrases: ['Möchtest du lieber jetzt oder nach dem Kaffee?', 'Das Bad ist schön warm. Ich lege dir das Handtuch bereit.', 'Du machst das Gesicht, ich helfe dir beim Rücken.'],
      todo: 'Wärme das Bad vor und lege ein Handtuch um die Schultern, damit weniger Haut unbedeckt ist.',
      trick: ['Bad vorwärmen', 'Wärme das Bad vor und lege ein großes Handtuch um die Schultern. Decke beim Waschen ab, was gerade nicht dran ist.', 'illu-tuch-towel'] }
  ];
  const exampleCard = (ex, index) => el('article', { class: 'hs-example', id: `hs-example-${index}`, role: 'tabpanel', 'aria-labelledby': `hs-example-tab-${index}`, hidden: index > 0 }, [
    el('div', { class: 'hs-ex-head' }, [
      el('img', { src: `/assets/zeichnungen/${ex.img}`, width: ex.w, height: ex.h, alt: '', loading: 'lazy', decoding: 'async' }),
      el('div', {}, [el('p', { class: 'hs-ex-label', text: 'Du hörst' }), el('p', { class: 'hs-ex-says', text: `„${ex.says}“` })])
    ]),
    el('p', { class: 'hs-ex-label', text: 'Das kannst du sagen' }),
    el('ul', { class: 'hs-ex-phrases' }, ex.phrases.map(text => el('li', { text }))),
    el('p', { class: 'hs-ex-label', text: 'Das kannst du tun' }),
    el('p', { class: 'hs-ex-todo', text: ex.todo }),
    el('div', { class: 'hs-ex-trick' }, [
      el('img', { src: `/alltagstricks/img/${ex.trick[2]}.webp`, width: 600, height: 472, alt: '', loading: 'lazy', decoding: 'async' }),
      el('div', {}, [el('p', { class: 'hs-ex-label', text: 'Dieser Trick hilft' }), el('h3', { text: ex.trick[0] }), el('p', { text: ex.trick[1] })])
    ]),
    el('a', { class: 'hs-link', href: ex.href, onclick: () => track('home_sales_example_open', { example: index }), text: 'Ganze Antwort ansehen' })
  ]);
  const exampleTabs = el('div', { class: 'hs-ex-tabs', role: 'tablist', 'aria-label': 'Beispiele' }, EXAMPLES.map((ex, index) => el('button', {
    type: 'button', role: 'tab', id: `hs-example-tab-${index}`, 'aria-controls': `hs-example-${index}`, 'aria-selected': String(index === 0), text: ex.tab,
    onclick: event => {
      for (const tab of exampleTabs.children) tab.setAttribute('aria-selected', String(tab === event.currentTarget));
      for (const [i, panel] of examplePanels.entries()) panel.hidden = i !== index;
      track('home_sales_example', { example: index });
    }
  })));
  const examplePanels = EXAMPLES.map(exampleCard);
  const tryOwn = el('button', { type: 'button', class: 'hs-btn hs-btn-light', text: 'Mit deiner Situation ausprobieren', onclick: () => {
    track('home_sales_try');
    if (window.DemenzChat) { window.DemenzChat.focus(); return; }
    const input = document.getElementById('translator-input');
    if (!input) return;
    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => input.focus({ preventScroll: true }), 450);
  } });
  const examples = section('', 'So sieht eine Antwort aus', 'Drei echte Beispiele. Tippe auf eine Situation.', [exampleTabs, ...examplePanels,
    el('p', { class: 'hs-ex-try' }, [tryOwn, el('span', { class: 'hs-quiet', text: 'Kostenlos und ohne Anmeldung.' })])], 'beispiele');

  // ---- 5b. Alltagstricks mit Zeichnungen (aus /alltagstricks/) -------------------------------------------------------
  const TRICKS = [
    ['roter-teller', 'illu-plate-red', 'Roter Teller', 'Auf einem roten Teller hebt sich das Essen deutlich ab.'],
    ['antwort-zettel', 'illu-trick-zettel', 'Antwort auf den Zettel', 'Schreib die Antwort groß auf. Bei der nächsten Frage zeigst du den Zettel.'],
    ['abends-vorhaenge-zu', 'illu-trick-abends-vorhaenge-zu', 'Abends Vorhänge zu', 'Vor der Dämmerung Vorhänge zu und drinnen helles Licht an.'],
    ['waesche-falten', 'illu-trick-waesche', 'Wäsche falten', 'Eine bekannte Handarbeit gibt das Gefühl, gebraucht zu werden.'],
    ['erst-riechen', 'illu-trick-riechen', 'Erst riechen lassen', 'Biete das Essen zuerst zum Riechen an. Der Duft macht Appetit.'],
    ['armband', 'illu-trick-armband', 'Armband mit Telefonnummer', 'Name und deine Nummer am Handgelenk helfen, wenn sie sich verläuft.']
  ];
  const tricks = section('', 'Kleine Tricks für den Alltag', 'Zu vielen Antworten gibt es einen Trick, der den nächsten Tag leichter macht.', [
    el('ul', { class: 'hs-tricks', role: 'list' }, TRICKS.map(([id, img, title, text]) => el('li', {}, [el('a', { class: 'hs-trick', href: `/alltagstricks/${id}.html`, onclick: () => track('home_sales_trick', { trick: id }) }, [
      el('img', { src: `/alltagstricks/img/${img}.webp`, width: 600, height: 472, alt: '', loading: 'lazy', decoding: 'async' }),
      el('span', {}, [el('strong', { text: title }), el('span', { text })])
    ])]))),
    el('p', { class: 'hs-center' }, [el('a', { class: 'hs-link', href: '/alltagstricks/', onclick: () => track('home_sales_tricks_all'), text: 'Alle Alltagstricks ansehen' })])
  ], 'tricks');

  // ---- 2. Vorher / nachher ----------------------------------------------------------------------------------------
  const swap = section('', 'Ein Satz macht den Unterschied', 'Erklären und Korrigieren endet oft im Streit. Ein Satz, der das Gefühl aufgreift, macht den Moment oft ruhiger.', [
    el('ul', { class: 'hs-swap' }, [
      ['Du bist seit 20 Jahren in Rente!', 'Du warst immer sehr zuverlässig. Erzähl mir, was heute ansteht.'],
      ['Deine Mutter lebt doch schon lange nicht mehr.', 'Du denkst gerade an deine Mutter. Erzähl mir von ihr.'],
      ['Das hab ich dir doch schon dreimal gesagt!', 'Schau, hier auf dem Zettel steht es: Um drei Uhr fahren wir los.']
    ].map(([before, after]) => el('li', {}, [
      el('p', { class: 'hs-before' }, [el('span', { class: 'hs-tag', text: 'Statt' }), el('span', { text: `„${before}“` })]),
      el('p', { class: 'hs-after' }, [el('span', { class: 'hs-tag', text: 'Lieber' }), el('span', { text: `„${after}“` })])
    ])))
  ]);

  // ---- 3. Stimmen (echt, per Skript) ------------------------------------------------------------------------------
  const voices = section('hs-band', 'Das sagen Angehörige', null, [el('div', { class: 'hs-voices', role: 'list' }),
    el('p', { class: 'hs-quiet', text: 'Stimmen von Angehörigen, die Demenz Coach ausprobiert haben. Vornamen mit Zustimmung. Die Zeichnungen zeigen die Geschichte, nicht die Personen. Einzelne Erfahrungen, kein Versprechen für dein Ergebnis.' })], 'stimmen');
  voices.hidden = true;

  // ---- 3b. Wer steht dahinter (Daniel, 28. Nov 2026: Debby als echtes Gesicht, nur ein Foto) -------------------------
  // Baustein aus /assets/debby/debby.js. Fehlt er, bleibt die Seite wie vorher.
  const debby = window.DemenzDebby ? section('', 'Wer steht dahinter', null, [window.DemenzDebby.full()], 'debby') : null;

  // ---- 4. Drei Wege im Vergleich -----------------------------------------------------------------------------------
  const ways = section('', 'Drei Wege durch einen schweren Moment', 'Was dich jeder Weg kostet, bevor du weißt, was du sagen kannst.', [
    el('div', { class: 'hs-ways' }, [
      ['Im Internet suchen', 'Lange', ['Viele Seiten, wenig zu deiner Lage', 'Allgemeine Tipps statt eines Satzes', 'Im Moment selbst keine Zeit dafür'], false],
      ['Ratgeber oder Kurs', 'Tage', ['Gutes Wissen, aber viel zu lesen', 'Der passende Satz fehlt oft genau dann', 'Fragen kannst du nicht stellen'], false],
      ['Demenz Coach', 'Sekunden', ['Ein Satz für genau deinen Moment', 'Nachfragen, bis es passt', 'Üben, bevor es ernst wird'], true]
    ].map(([title, time, items, ours]) => el('article', { class: `hs-way${ours ? ' is-ours' : ''}` }, [
      el('h3', { text: title }), el('p', { class: 'hs-way-time', text: time }),
      el('ul', {}, items.map(text => el('li', {}, [el('span', { class: 'hs-ico', html: ours ? ICON.check : ICON.cross }), el('span', { text })]))),
      ours ? buyButton('yearly', 'vergleich') : null
    ])))
  ]);

  // ---- 5. Viele Situationen ----------------------------------------------------------------------------------------
  const situations = section('hs-band', 'Eine Hilfe für viele Situationen', 'Für die Momente, die im Alltag am schwersten sind. Tippe eine an.', [
    el('ul', { class: 'hs-cases', role: 'list' }, [
      ['nach-hause.webp', 'Will nach Hause', 'Auch wenn sie schon zu Hause ist.', '/de/ratgeber/demenz-nach-hause-was-sagen.html'],
      ['s-money.webp', 'Wirft Diebstahl vor', 'Wenn Geld oder Brille „gestohlen“ sind.', '/de/demenz-uebersetzer/du-hast-mein-geld-gestohlen.html'],
      ['tuch-mama.webp', 'Will nicht duschen', 'Ohne Streit ins Bad kommen.', '/de/demenz-uebersetzer/ich-will-nicht-duschen.html'],
      ['s-recognize.webp', 'Erkennt mich nicht', 'Wenn die Frage „Wer sind Sie?“ wehtut.', '/de/demenz-uebersetzer/wer-sind-sie.html'],
      ['sunset.webp', 'Unruhig am Abend', 'Wenn es dunkel wird und sie los will.', '/de/demenz-uebersetzer/es-wird-dunkel-ich-muss-los.html'],
      ['s-meds.webp', 'Will keine Tabletten', 'Ruhig bleiben statt überreden.', '/de/demenz-uebersetzer/ich-nehme-keine-tabletten.html']
    ].map(([img, title, text, href]) => el('li', {}, [el('a', { class: 'hs-case', href, onclick: () => track('home_sales_case', { case: href }) }, [
      el('img', { src: `/assets/zeichnungen/${img}`, width: 480, height: 400, alt: '', loading: 'lazy', decoding: 'async' }),
      el('span', {}, [el('strong', { text: title }), el('span', { text })])
    ])])))
  ]);

  // ---- 6. Zwischen-Aufruf -----------------------------------------------------------------------------------------
  const band = el('section', { class: 'hs-section hs-cta-band' }, [el('div', { class: 'hs-wrap hs-narrow' }, [
    el('h2', { text: 'Beim nächsten Mal hast du einen Satz' }),
    el('p', { class: 'hs-sub', text: 'Du musst nicht auf alles eine Antwort haben. Aber du kannst einen Anfang haben.' }),
    ...yearlyCta('band')
  ])]);

  // ---- Mehr Kaufstellen (Daniel, 28. Nov: „Bau mehr Kaufmöglichkeiten ein“). Nie im ersten Bildschirm.
  const miniCta = where => el('div', { class: 'hs-mini-cta' }, [...yearlyCta(where)]);
  for (const [block, where] of [[steps, 'schritte'], [examples, 'beispiele'], [voices, 'stimmen']]) block.querySelector('.hs-wrap').append(miniCta(where));

  // Kauf-Block unter jeder Antwort: Überschrift, Nutzen, sofort der Knopf, Preis klein darunter (Daniel 28 Nov: Preis nicht über dem Knopf). Nicht für Kunden mit Abo, nicht bei Sicherheitshinweisen.
  const answerVoice = () => {
    const voice = (Array.isArray(window.DemenzStimmen) ? window.DemenzStimmen : []).find(entry => entry.name === 'Timo');
    if (!voice) return null;
    return el('figure', { class: 'hs-answer-buy-voice' }, [el('img', { src: '/assets/stimmen/stimme-timo.webp', width: 492, height: 560, alt: '', loading: 'lazy', decoding: 'async' }), el('div', {}, [el('blockquote', { text: `„${voice.text}“` }), el('figcaption', { text: `${voice.name}, ${voice.rolle}` })])]);
  };
  // Kauf-Block nennt die Situation (Daniel, 7. Dez 2026: „setze die Empfehlungen um“). 7 Tage nach dem Kachel-Start
  // stellten 54 von 216 Besuchern eine erste Frage, aber niemand tippte auf den allgemeinen Block. Der Satz kommt aus der
  // Sprechblase über der geprüften Antwort; er zählt nur, wenn er im Katalog steht (nie Entlastung oder Notfall).
  let catalog = null;
  const situationSays = () => {
    const strip = text => String(text || '').trim().replace(/^[„“"]+|[“”"]+$/g, '').trim().replace(/[.!?…]+$/, '');
    const said = strip(document.querySelector('#translator-result .translator-said-bubble')?.textContent);
    if (!said) return '';
    try { catalog ||= JSON.parse(document.getElementById('translator-data')?.textContent || '{}').entries || []; } catch { catalog = []; }
    const entry = catalog.find(item => strip(item.says) === said);
    return entry && !entry.safetyOnly && !entry.selfCare && !entry.feeling ? said : '';
  };
  const answerBuy = (says = situationSays()) => el('aside', { class: 'hs-answer-buy', 'aria-label': 'Demenz Coach freischalten' }, [
    el('p', { class: 'hs-answer-buy-kicker', text: says ? `Wenn du morgen wieder hörst: „${says}“` : 'Wenn das morgen wieder passiert:' }),
    el('h3', { text: appFirst ? 'Dann hast du die Worte auf dem iPhone dabei' : 'Dann hast du sofort die passenden Worte' }),
    appFirst ? el('div', { class: 'hs-store-head' }, [
      el('img', { src: '/assets/lovable-logo.jpg', width: 64, height: 64, alt: '', decoding: 'async' }),
      el('span', {}, [el('strong', { text: 'Demenz Coach' }), appStars('5,0 im App Store', '5,0 von 5 Sternen im App Store')])
    ]) : null,
    el('ul', { class: 'hs-answer-buy-list' }, [el('li', {}, [el('span', { class: 'hs-ico', html: ICON.check }), el('span', { text: 'Passende Worte für jede Situation' })]), el('li', {}, [el('span', { class: 'hs-ico', html: ICON.check }), el('span', { text: appFirst ? 'Tippen oder einfach sprechen' : 'Nachfragen und Gespräche üben' })]), el('li', {}, [el('span', { class: 'hs-ico', html: ICON.check }), el('span', { text: 'Tag und Nacht sofort da' })])]),
    ...yearlyCta('antwort'),
    appFirst ? null : el('p', { class: 'hs-answer-buy-seal' }, [el('span', { class: 'hs-ico', html: ICON.shield }), el('span', { text: '30 Tage Geld\u2011zurück\u2011Garantie' })]),
    answerVoice()
  ].filter(Boolean));
  const placeAnswerBuy = () => {
    if (window.DemenzKiFreigabe?.isPaid?.()) { document.querySelectorAll('.hs-answer-buy').forEach(node => node.remove()); return; }
    let added = false;
    // Geprüfte Antwort (aus einer Kachel oder ein Treffer im Katalog): Block direkt unter der Antwort-Karte, wie unter
    // KI-Antworten (Daniel, 29. Nov 2026: „auf Kauf optimiert“). Nie bei Sicherheitshinweisen.
    const card = document.querySelector('#translator-result > .translator-answer');
    if (card && !card.nextElementSibling?.classList.contains('hs-answer-buy') && !document.querySelector('#translator-result > .safety-note:not(.safety-quiet)')) {
      card.after(answerBuy()); added = true; track('home_sales_answer_buy_view', { from: tileAnswer ? 'tile' : 'catalog' });
      if (tileAnswer) tally('tile_answer');
    }
    for (const answer of document.querySelectorAll('#translator-result .translator-goal-answer .translator-ai-answer')) {
      const box = answer.closest('.translator-goal-answer > *');
      if (!box || box.classList.contains('hs-answer-buy') || box.parentElement.querySelector(':scope > .hs-answer-buy') || box.querySelector('.safety-note')) continue;
      box.after(answerBuy('')); added = true; track('home_sales_answer_buy_view');
    }
    if (added) refresh();
    document.querySelectorAll('.hs-answer-buy:not([data-seen-watch])').forEach(watchSeen);
  };
  // Zähler „Kauf-Block gesehen“ ohne Einwilligung (Daniel, 7. Dez 2026): home_offer, wenn ein Block unter einer Antwort
  // 1 Sekunde lang zur Hälfte im Bild ist. Einmal je Seitenaufruf, nur die Summe je Tag (abo/zaehler.js). Die Stufe
  // „offer“ steht schon in der Server-Liste (backend/quiz-counter.mjs) und war auf /de/ bisher ungenutzt.
  let seenObserver = null;
  const watchSeen = node => {
    node.dataset.seenWatch = '1';
    if (!('IntersectionObserver' in window)) return;
    seenObserver ||= new IntersectionObserver(entries => entries.forEach(entry => {
      clearTimeout(entry.target._seenTimer);
      if (!entry.isIntersecting) return;
      entry.target._seenTimer = setTimeout(() => { tally('offer'); track('home_sales_answer_buy_seen'); seenObserver.unobserve(entry.target); }, 1000);
    }), { threshold: 0.5 });
    seenObserver.observe(node);
  };
  const resultRoot = document.getElementById('translator-result');
  if (resultRoot) new MutationObserver(() => placeAnswerBuy()).observe(resultRoot, { childList: true, subtree: true });

  // „Schloss auf der Antwort“ (Daniel, 3. Dez 2026; seit 16. Dez 2026 für alle): de/schloss.js. Nicht auf der alten Seite (?home=a).
  if (page !== 'chat') import('/de/schloss.js?v=20261226a').then(({ mountLockTest }) => mountLockTest({ answerBuy, track, counterReady: tallyReady, appFirst })).catch(() => { /* ohne Test bleibt alles wie heute */ });

  // Einwilligungs-Fenster: seit 3. Dez 2026 ein Banner für alle Seiten (Daniel: „wieso zeigst du mir zwei verschiedene an?“).
  // Die frühere Kurzfassung mit „Ganzen Text lesen“ entfällt; die kleine Schrift hält den Banner flach.

  // ---- 7. Preis ---------------------------------------------------------------------------------------------------
  const features = ['Sätze für jeden schweren Moment', 'Nachfragen, bis es passt', 'Gespräche in Ruhe üben', 'Meine Sätze speichern und drucken', 'Im Web und in der iPhone-App'];
  const planCard = plan => el('article', { class: `hs-plan${plan === 'yearly' ? ' is-best' : ''}`, 'data-plan-card': plan }, [
    plan === 'yearly' ? el('p', { class: 'hs-plan-badge', 'data-badge': '' }) : null,
    el('h3', { text: plan === 'yearly' ? '12-Monats-Plan' : '1-Monats-Plan' }),
    el('p', { class: 'hs-plan-price', 'data-price': '' }),
    el('p', { class: 'hs-plan-then', 'data-then': '' }),
    el('p', { class: 'hs-plan-day', 'data-per-day': plan }),
    plan === 'yearly' ? el('div', { class: 'hs-cta-wrap' }, [buyButton('yearly', 'preis_jahr'), el('div', { class: 'hs-ap-slot', id: 'hs-ap-yearly', hidden: true, 'data-ap': 'preis_jahr' })]) : buyButton('monthly', 'preis_monat'),
    plan === 'yearly' ? el('button', { type: 'button', class: 'hs-link hs-ap-alt', 'data-hs-buy': 'preis_jahr_andere', 'data-plan': 'yearly', hidden: true, text: 'Mit Karte oder anderer Zahlart bezahlen' }) : null,
    el('p', { class: 'hs-plan-terms', 'data-terms': '' }),
    checks(features)
  ]);
  const guarantee = el('div', { class: 'hs-guarantee' }, [el('span', { class: 'hs-seal', html: ICON.shield }), el('p', {}, [
    el('strong', { text: '30 Tage Geld-zurück-Garantie' }),
    el('span', { text: 'Hilft es dir nicht, bekommst du dein Geld zurück. Ohne Begründung. ' }),
    el('a', { href: '/abo/garantie.html', onclick: () => track('home_sales_garantie'), text: 'Bedingungen' })
  ])]);
  // Hinweis auf die iPhone-App (Daniel, 28. Nov). Nur weiter unten, nie im ersten Bildschirm. Nicht auf Android.
  // App-Bewertung (Daniel, 28. Nov: „zeige hier den namen der app und 5 sterne rating“). Echter Wert aus dem App Store
  // (iTunes-Lookup id6790763941, country=de, 28. Nov 2026: 5,0 bei 1 Bewertung). Kein Abruf beim Besucher (keine Daten an Apple).
  // Wert prüfen, wenn sich die Bewertung ändert: curl -s 'https://itunes.apple.com/lookup?id=6790763941&country=de'
  const appStars = (text, label) => el('span', { class: 'hs-app-stars', role: 'img', 'aria-label': label }, [
    el('span', { class: 'hs-app-star-row', 'aria-hidden': 'true', html: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z" fill="currentColor"/></svg>'.repeat(5) }), el('span', { 'aria-hidden': 'true', text })
  ]);
  const appHint = place => /Android/i.test(navigator.userAgent) ? el('span', { hidden: true }) : el('a', {
    class: 'hs-app', href: `${globalThis.SITE_BRAND?.app?.appStoreURL || 'https://apps.apple.com/app/apple-store/id6790763941'}?pt=${globalThis.SITE_BRAND?.app?.appStoreProviderToken || '120702089'}&ct=web_de_home_${place}&mt=8`,
    'data-store-link': `home-${place}`, onclick: () => track('home_sales_app', { place })
  }, [
    el('span', { class: 'hs-app-head' }, [
      el('img', { src: '/assets/lovable-logo.jpg', width: 56, height: 56, alt: '', loading: 'lazy', decoding: 'async' }),
      el('span', { class: 'hs-app-name' }, [el('strong', { text: 'Demenz Coach' }), appStars('5,0 · App Store', '5,0 von 5 Sternen im App Store')])
    ]),
    el('span', { class: 'hs-app-text' }, [el('strong', { text: 'Auch als iPhone-App' }), el('span', { text: 'Gleiches Konto. Alles freigeschaltet.' })]),
    el('span', { class: 'hs-app-btn', text: 'Im App Store laden' })
  ]);
  const priceVoice = el('figure', { class: 'hs-voice-mini', hidden: true });
  const legal = el('p', { class: 'hs-legal' });
  const prices = section('', 'Wähle deinen Plan', null, [
    el('div', { class: 'hs-plans' }, [planCard('yearly'), planCard('monthly')]), guarantee, priceVoice, legal, appHint('preise')
  ], 'preise');

  // ---- 8. Vorteile ------------------------------------------------------------------------------------------------
  const perks = section('hs-band', 'Kein Haken. Kein Fachwissen. Kein Warten.', null, [el('ul', { class: 'hs-perks' }, [
    ['Online kündbar', 'Ohne Anmeldung, in wenigen Schritten. Kein Anruf nötig.'],
    ['Geld-zurück-Garantie', '30 Tage. Hilft es dir nicht, bekommst du dein Geld zurück.'],
    ['Deine Situation', 'Jede Antwort geht von deinen Worten aus, nicht von einem Lehrbuch.'],
    ['Überall dabei', 'Im Browser auf Handy, Tablet und Computer. Und als iPhone-App.']
  ].map(([title, text]) => el('li', {}, [el('span', { class: 'hs-ico', html: ICON.check }), el('div', {}, [el('h3', { text: title }), el('p', { text })])])))]);

  // ---- 9. Fragen --------------------------------------------------------------------------------------------------
  const faqYearly = el('span'), faqMonthly = el('span');
  // Die ersten vier Fragen sind dieselben wie auf den Situations-Seiten (de/faq-allgemein.js, Daniel 28. Nov 2026).
  const faqMonthlyText = el('span', {}, [faqMonthly, ' im Monat']);
  const faq = section('', 'Häufige Fragen', null, [el('div', { class: 'hs-faq' }, [
    ...commonFaq({ yearly: faqYearly, monthly: faqMonthlyText }, offer.trialDays),
    ['Für wen ist Demenz Coach?', ['Für Angehörige und Pflegende, die einen Menschen mit Demenz im Alltag begleiten. Besonders, wenn im Gespräch die Worte fehlen.']],
    ['Brauche ich ein iPhone?', ['Nein. Demenz Coach läuft im Browser auf jedem Handy, Tablet und Computer. Auf dem iPhone kannst du zusätzlich die App nutzen.']],
    ['Muss ich meine Frage genau formulieren?', ['Nein. Beschreibe den Moment in deinen Worten. Du kannst tippen oder sprechen.']],
    ['Wie kündige ich?', ['Online über „Verträge hier kündigen“ unten auf jeder Seite, ohne Anmeldung. Kündigst du in der Probezeit, zahlst du nichts.']],
    ['Gilt das auch in der App?', ['Ja. Du meldest dich in der iPhone-App mit demselben Konto an. Dann ist alles freigeschaltet.']]
  ].map(([question, answer]) => el('details', { ontoggle: event => { if (event.target.open) track('home_sales_faq', { q: question.slice(0, 40) }); } }, [el('summary', { text: question }), el('p', {}, answer)])))]);

  // ---- 10. Schluss ------------------------------------------------------------------------------------------------
  const final = el('section', { class: 'hs-section hs-final' }, [el('div', { class: 'hs-wrap hs-narrow' }, [
    el('img', { src: '/assets/zeichnungen/v-umarmung.webp', width: 480, height: 489, alt: 'Eine Tochter umarmt ihre lachende Mutter', loading: 'lazy', decoding: 'async' }),
    el('h2', { text: 'Fang heute an. In Ruhe.' }),
    el('p', { class: 'hs-sub', text: 'Probiere Demenz Coach 7 Tage aus. Passt es nicht, kündigst du online.' }),
    ...yearlyCta('schluss'), appFirst ? null : appHint('schluss')
  ])]);
  const more = el('h2', { class: 'hs-more-title', text: 'Noch mehr Situationen und Alltagstricks' });

  // ---- Einhängen: nach den Beispielsituationen, vor den Tipps --------------------------------------------------------
  const situationsBlock = document.querySelector('.home-situations');
  const anchor = situationsBlock || document.getElementById('translator-result');
  if (!anchor) return;
  const sales = el('div', { class: 'hs', id: 'verkauf' }, [steps, examples, swap, voices, debby, ways, situations, tricks, band, prices, perks, faq, final, more].filter(Boolean));
  anchor.after(sales);
  // Link „Debbys Geschichte lesen“ (/de/#debby) von Situationsseiten und /start/: Abschnitt entsteht erst jetzt.
  if (location.hash === '#debby') requestAnimationFrame(() => document.getElementById('debby')?.scrollIntoView({ block: 'start' }));
  // Abwechselnd heller und getönter Hintergrund, egal wie viele Abschnitte es gibt.
  [...sales.children].filter(node => node.matches('.hs-section:not(.hs-cta-band):not(.hs-final)')).forEach((node, index) => node.classList.toggle('hs-band', index % 2 === 0));

  // Demo-Handys laufen nur, solange sie zu sehen sind.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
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
  }

  // ---- Bewegung (Daniel, 28. Nov: „kannst du die Sachen animiert machen, also die Bilder?“) ----------------------------
  // Beim Scrollen gleiten Bilder und Karten sanft herein. Handy-Bilder schweben leicht. In den Beispielen erscheinen die
  // Sätze nacheinander wie Nachrichten. Ohne IntersectionObserver oder mit „weniger Bewegung“ steht alles sofort da.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!calm && 'IntersectionObserver' in window) {
    root.classList.add('hs-anim');
    const groups = [
      ['.hs-steps li', 'side'], ['.hs-example:not([hidden])', 'up'], ['.hs-swap li', 'up'], ['.hs-voice', 'pop'], ['.hs-way', 'up'],
      ['.hs-cases li', 'pop'], ['.hs-tricks li', 'pop'], ['.hs-plan', 'up'], ['.hs-guarantee', 'up'], ['.hs-perks li', 'up'], ['.debby-pair img', 'pop'], ['.hs-final img', 'pop']
    ];
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('is-in'); reveal.unobserve(entry.target); }
    }, { rootMargin: '0px 0px -12% 0px', threshold: .12 });
    for (const [selector, kind] of groups) {
      sales.querySelectorAll(selector).forEach((node, index) => { node.dataset.hsReveal = kind; node.style.setProperty('--hs-i', String(index % 3)); reveal.observe(node); });
    }
    // Beispiel: Sätze nacheinander, auch nach jedem Wechsel der Situation.
    const playExample = panel => { panel.classList.remove('is-playing'); void panel.offsetWidth; panel.classList.add('is-playing'); };
    const exampleWatch = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) { playExample(entry.target); exampleWatch.unobserve(entry.target); }
    }, { threshold: .35 });
    examplePanels.forEach(panel => exampleWatch.observe(panel));
    exampleTabs.addEventListener('click', () => { const open = examplePanels.find(panel => !panel.hidden); if (open) { open.classList.add('is-in'); playExample(open); } });
  }

  // ---- Inhalte füllen ---------------------------------------------------------------------------------------------
  const refresh = () => {
    for (const note of document.querySelectorAll('.hs-note')) note.textContent = shortTerms('yearly');
    for (const node of document.querySelectorAll('[data-per-day]')) node.textContent = perDayText(node.dataset.perDay);
    for (const button of document.querySelectorAll('[data-hs-buy]:not(.hs-link)')) button.textContent = startText();
    for (const node of document.querySelectorAll('[data-answer-price]')) node.replaceChildren(el('strong', { text: `${euro(Math.round(firstYear() / 12))} im Monat` }), el('span', { text: deal() ? `${euro(firstYear())} im ersten Jahr` : `${euro(offer.yearly)} im Jahr` }));
    const yearly = prices.querySelector('[data-plan-card="yearly"]'), monthly = prices.querySelector('[data-plan-card="monthly"]');
    yearly.querySelector('[data-price]').replaceChildren(el('strong', { text: euro(Math.round(firstYear() / 12)) }), el('span', { text: ' im Monat' }));
    yearly.querySelector('[data-then]').textContent = deal() ? `${euro(firstYear())} im ersten Jahr, danach ${euro(offer.yearly)} im Jahr` : `${euro(offer.yearly)} im Jahr`;
    yearly.querySelector('[data-badge]').textContent = saving() >= 10 ? `Bester Preis · Spare ${saving()} %` : 'Bester Preis';
    yearly.querySelector('[data-terms]').textContent = `${trial() ? `${offer.trialDays} Tage kostenlos. ` : ''}Laufzeit 1 Jahr, danach mit 1 Monat Frist kündbar.`;
    monthly.querySelector('[data-price]').replaceChildren(el('strong', { text: euro(offer.monthly) }), el('span', { text: ' im Monat' }));
    monthly.querySelector('[data-then]').textContent = 'Monatlich kündbar';
    monthly.querySelector('[data-terms]').textContent = `${trial() ? `${offer.trialDays} Tage kostenlos. ` : ''}Jederzeit zum Monatsende kündbar.`;
    faqYearly.textContent = deal() ? `${euro(firstYear())} im ersten Jahr, danach ${euro(offer.yearly)} im Jahr` : `${euro(offer.yearly)} im Jahr`;
    faqMonthly.textContent = euro(offer.monthly);
    legal.replaceChildren(`${trial() ? `Nach ${offer.trialDays} Tagen beginnt das Abo und läuft` : 'Das Abo beginnt sofort und läuft'} zum gewählten Preis weiter, bis du kündigst. Der Jahresplan hat eine Laufzeit von einem Jahr und ist danach mit einer Frist von einem Monat kündbar, der Monatsplan jederzeit zum Monatsende.${deal() ? ' Der Sonderpreis gilt für das erste Jahr des Jahresplans.' : ''} Alle Preise inklusive gesetzlicher Umsatzsteuer. Kündigen geht online ohne Anmeldung. Es gelten die `,
      el('a', { href: '/nutzungsbedingungen.html', text: 'Nutzungsbedingungen' }), ' und die ', el('a', { href: '/abo/widerruf.html', text: 'Widerrufsbelehrung' }),
      '. Allgemeine Kommunikations- und Alltagshilfe, kein Medizinprodukt.');
  };
  refresh();

  // ---- Stimmen ----------------------------------------------------------------------------------------------------
  const mountVoices = () => {
    const all = Array.isArray(window.DemenzStimmen) ? window.DemenzStimmen : [];
    if (!all.length) return;
    // Zeichnung zur Geschichte der Stimme (Daniel, 28. Nov: Bilder zu den Stimmen). Keine Fotos, keine echten Gesichter.
    const DRAWN = { Monika: [560, 411], Gesa: [560, 553], Kemal: [560, 505], Doreen: [554, 560], Rike: [560, 422], Lisa: [560, 406], Timo: [492, 560] };
    const drawing = voice => (DRAWN[voice.name] ? el('img', { class: 'hs-voice-img', src: `/assets/stimmen/stimme-${voice.name.toLowerCase()}.webp`, width: DRAWN[voice.name][0], height: DRAWN[voice.name][1], alt: '', loading: 'lazy', decoding: 'async' }) : null);
    const card = voice => el('figure', { class: 'hs-voice', role: 'listitem' }, [drawing(voice), el('blockquote', { text: `„${voice.text}“` }), el('figcaption', { text: `${voice.name}, ${voice.rolle}` })]);
    voices.querySelector('.hs-voices').replaceChildren(...[0, 2, 3, 5, 10, 8].map(index => all[index]).filter(Boolean).map(card));
    voices.hidden = false;
    const mini = all.find(entry => entry.name === 'Timo') || all[1];
    if (mini) { priceVoice.replaceChildren(...[drawing(mini)].filter(Boolean), el('blockquote', { text: `„${mini.text}“` }), el('figcaption', { text: `${mini.name}, ${mini.rolle} · Vorname mit Zustimmung` })); priceVoice.hidden = false; }
  };
  load('/start/stimmen.js').then(mountVoices);

  // ---- Kasse ------------------------------------------------------------------------------------------------------
  const checkoutOffer = plan => (plan === 'yearly' && offersOn ? window.DemenzAngebot?.forCheckout?.() || null : null);
  const offerSettled = () => (introPending && offersOn ? new Promise(resolve => { const t = setTimeout(() => { if (introPending) { introPending = false; refresh(); } resolve(); }, 6000); settleWaiters.push(() => { clearTimeout(t); resolve(); }); }) : Promise.resolve());
  const settleWaiters = [];
  let kasseReady = null;
  const kasse = () => (kasseReady ||= import('/abo/kasse.js').then(() => window.DemenzKasse).catch(() => null));
  let prepared = '';
  const prepare = plan => kasse().then(async api => {
    if (plan === 'yearly') await offerSettled();
    const key = `${plan}|${plan === 'yearly' ? deal()?.token || '' : ''}`;
    if (!api?.prepare || prepared === key) return;
    prepared = key; api.prepare({ plan, source, campaign, offer: checkoutOffer(plan) });
  });
  const buy = async (plan, where) => {
    track('home_sales_checkout', { where, plan });
    tally('cta');
    try { window.DemenzConsent?.trackMarketing?.('InitiateCheckout'); } catch { /* */ }
    const api = await kasse();
    await offerSettled();
    if (!api || !config.firebase?.apiKey) { location.href = `/abo/?plan=${plan}&src=${source}${campaign ? `&c=${campaign}` : ''}&weiter=1`; return; }
    history.pushState({ sheet: true }, '', location.href);
    api.open({ plan, source, campaign, offer: checkoutOffer(plan), stripePage: where.endsWith('_andere'), track: name => { tallyCheckout(name); track(name, { where }); },
      onClose: () => { if (history.state?.sheet) history.back(); },
      onOfferExpired: () => { const gone = window.DemenzAngebot?.current?.(); if (gone) window.DemenzAngebot.drop(gone.kind); refresh(); remountApplePay(); } });
  };
  addEventListener('popstate', () => { if (window.DemenzKasse?.isOpen?.()) window.DemenzKasse.close(); });
  document.addEventListener('click', event => {
    const target = event.target.closest('[data-hs-buy]');
    if (!target) return;
    event.preventDefault();
    buy(target.dataset.plan === 'monthly' ? 'monthly' : 'yearly', target.dataset.hsBuy);
  });
  document.addEventListener('pointerdown', event => { const target = event.target.closest('[data-hs-buy]'); if (target) prepare(target.dataset.plan === 'monthly' ? 'monthly' : 'yearly'); }, { passive: true });

  // Apple Pay auf dem Jahresplan (wie /hilfe/ und /start/): Stripes unsichtbarer Express-Knopf liegt über unserem Knopf.
  // Apple Pay erst vorbereiten, wenn der Preis feststeht; ändert sich das Angebot (kommt spät, fällt weg), neu vorbereiten.
  // Sonst berechnet Apple Pay 69,99 €, während die Seite 49,99 € zeigt (Kaufweg-Test, 1. Dez 2026).
  const mountSlot = slot => kasse().then(async api => {
    if (!slot || !api?.mountApplePay || !config.firebase?.apiKey || slot.dataset.mounted) return;
    slot.dataset.mounted = '1';
    await offerSettled();
    if (!document.body.contains(slot)) return;
    slot.dataset.offerKind = checkoutOffer('yearly')?.kind || '';
    const where = slot.dataset.ap || 'preis_jahr';
    const wrap = slot.closest('.hs-cta-wrap');
    const alt = wrap?.parentElement?.querySelector(':scope > .hs-ap-alt') || null;
    api.mountApplePay(slot, { plan: 'yearly', offer: checkoutOffer('yearly'), source, campaign, track: name => { tallyCheckout(name); track(name, { where }); },
      onError: message => { const note = wrap?.parentElement?.querySelector('[data-terms], .hs-note'); if (note) note.textContent = message; } })
      .then(shown => { if (shown) { slot.hidden = false; if (alt) alt.hidden = false; } else delete slot.dataset.mounted; });
  });
  const remountApplePay = () => {
    const kind = checkoutOffer('yearly')?.kind || '';
    for (const slot of document.querySelectorAll('.hs-ap-slot[data-mounted]')) {
      if (slot.dataset.offerKind === undefined || slot.dataset.offerKind === kind) continue;
      slot.replaceChildren(); slot.hidden = true; delete slot.dataset.mounted; delete slot.dataset.offerKind;
      const alt = slot.closest('.hs-cta-wrap')?.parentElement?.querySelector(':scope > .hs-ap-alt'); if (alt) alt.hidden = true;
      mountSlot(slot);
    }
  };
  const mountApplePay = () => mountSlot(document.getElementById('hs-ap-yearly'));

  // ---- Server-Preise und Willkommenspreis ----------------------------------------------------------------------------
  if (config.endpoint) {
    fetch(`${config.endpoint}/config`).then(response => (response.ok ? response.json() : null)).then(data => {
      if (!data?.plans?.yearly?.amount || !data?.plans?.monthly?.amount) return;
      offer = { yearly: data.plans.yearly.amount, monthly: data.plans.monthly.amount, trialDays: data.trialDays ?? 7 };
      offersOn = Boolean(data.offers?.intro || data.offers?.exit);
      if (Number.isInteger(data.offers?.intro?.firstYear)) provisional = { firstYear: data.offers.intro.firstYear };
      refresh();
    }).catch(() => { /* feste Preise bleiben */ });
  }
  const settle = () => { introPending = false; settleWaiters.splice(0).forEach(done => done()); refresh(); remountApplePay(); };
  load('/abo/angebot.js?v=20261201a').then(() => {
    const angebot = window.DemenzAngebot;
    if (!angebot || angebot.ended('intro')) return settle();
    // Ohne E-Mail: Preis bleibt, solange die Seite offen ist (keepFresh erneuert das Fenster still, keine Uhr).
    angebot.start('intro').catch(() => null).then(() => { settle(); angebot.keepFresh(() => { refresh(); remountApplePay(); }); });
  }, settle);

  // ---- Beobachter: Preis sichtbar → Kasse vorbereiten und Apple Pay prüfen; Lesetiefe -----------------------------------
  if ('IntersectionObserver' in window) {
    let timer = null;
    const warm = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { clearTimeout(timer); timer = setTimeout(() => { track('home_sales_price_seen'); tally('price'); prepare('yearly'); mountApplePay(); warm.disconnect(); }, 1500); }
      else clearTimeout(timer);
    // Mittleres Band des Bildschirms statt Anteil: Der Preisblock ist auf dem Handy höher als drei Bildschirme.
    }, { rootMargin: '-30% 0px -30% 0px', threshold: 0 });
    warm.observe(prices);
    const depth = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) { track('home_sales_section', { section: entry.target.id || entry.target.className.split(' ').pop() }); depth.unobserve(entry.target); }
    }, { threshold: .4 });
    for (const node of sales.querySelectorAll(':scope > section')) depth.observe(node);
  }
}
