// Im Quiz-Layer läuft nur der Fragebogen (/start/). Landet dort eine andere Seite (z. B. über einen Link),
// öffnet sie sich im ganzen Fenster statt als Seite im Layer (Daniel, 26. Nov 2026).
try {
  if (window.top !== window && window.frameElement?.classList.contains('dc-funnel-layer-frame') && !location.pathname.startsWith('/start/')) {
    window.top.location.replace(location.href);
  }
} catch { /* anderer Ursprung: nichts tun */ }
// A one-time functional hint only; the helper rechecks the actual signed-in user.
try {
  if (sessionStorage.getItem('demenzcoach.signinNotice.v1')) import('/abo/signin-success.js').then(module => module.consumeSignInNotice()).catch(() => {});
} catch { /* Optional notice storage may be blocked. */ }
// Teller experiment: fixed arms only; all durable state and statistics require consent.
const createTellerExperiment = ({ host, statistics, track, entry, now = () => Date.now() }) => {
  const key = 'demenzcoach.teller.v1';
  const cookie = 'dc_teller_v1';
  const lifetime = 30 * 86400000;
  const arms = new Set(['website', 'funnel']);
  const url = new URL(host.location.href);
  let incoming = entry ?? url.searchParams.get('teller');
  if (!arms.has(incoming)) incoming = null;
  if (url.searchParams.has('teller')) {
    url.searchParams.delete('teller');
    host.history.replaceState(host.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }
  let record = null;
  let redirecting = false;
  let measurable = typeof host.navigator?.locks?.request === 'function';
  const valid = (value) => arms.has(value?.arm) && Number.isFinite(value?.expiresAt)
    && value.expiresAt > now() && value.expiresAt <= now() + lifetime
    && value.events && typeof value.events === 'object';
  const clearSaved = () => {
    try { host.localStorage.removeItem(key); } catch { /* storage blocked */ }
    host.document.cookie = `${cookie}=; Max-Age=0; Path=/; SameSite=Lax; Secure`;
  };
  const forget = () => { record = null; incoming = null; clearSaved(); };
  const refresh = () => {
    if (!statistics()) { forget(); return; }
    if (redirecting) return;
    let saved = null;
    try {
      saved = host.localStorage.getItem(key);
      const latest = JSON.parse(saved);
      // Always load the current shared record, even if this tab's old one is valid.
      if (valid(latest)) record = latest;
      else if (saved !== null) { record = null; clearSaved(); }
    } catch { /* keep the current page's record when storage is unavailable */ }
    if (!valid(record)) record = incoming ? { arm: incoming, expiresAt: now() + lifetime, events: {} } : null;
    if (incoming && record && incoming !== record.arm) {
      redirecting = true;
      const target = new URL(record.arm === 'website' ? '/de/' : '/start/', host.location.origin);
      target.searchParams.set('teller', record.arm);
      host.location.replace(target.toString());
    }
  };
  const save = () => {
    if (!statistics() || !valid(record) || redirecting) return;
    try { host.localStorage.setItem(key, JSON.stringify(record)); } catch { return; /* current page only, no durable cookie */ }
    host.document.cookie = `${cookie}=${record.arm}; Max-Age=${Math.max(0, Math.floor((record.expiresAt - now()) / 1000))}; Path=/; SameSite=Lax; Secure`;
  };
  const parameters = () => measurable && statistics() && !redirecting && valid(record)
    ? { experiment: 'teller_v1', experiment_arm: record.arm } : {};
  const emit = (name) => {
    if (!measurable || !statistics() || redirecting || !valid(record) || record.events[name]) return;
    record.events[name] = true;
    save();
    track(`teller_${record.arm}_${name}`, parameters());
  };
  const serialize = (action) => {
    if (!measurable) { action(); return Promise.resolve(); }
    return host.navigator.locks.request(key, action).catch(() => { measurable = false; });
  };
  let ready = Promise.resolve();
  const consentChanged = () => {
    if (!statistics()) { forget(); return Promise.resolve(); }
    ready = serialize(() => { refresh(); save(); emit('assigned'); });
    return ready;
  };
  const stage = (name) => {
    if (!['assigned', 'first_answer', 'complete'].includes(name) || !measurable || !statistics()) return Promise.resolve();
    // A single origin-wide transaction also covers truly concurrent tabs.
    return serialize(() => { refresh(); emit('assigned'); emit(name); });
  };
  // Synchronous routing recovery happens before GA's page_view. All persisted
  // measurement mutations then run under the same lock and re-read shared state.
  if (statistics()) refresh();
  if (statistics()) consentChanged();
  const attribution = () => measurable && statistics() && !redirecting && valid(record)
    ? { source: `teller_${record.arm}`, campaign: 'teller_v1', variant: record.arm === 'website' ? 'a' : 'b' } : {};
  return { consentChanged, parameters, stage, attribution, forget, get ready() { return ready; }, redirecting: () => redirecting };
};
// End Teller experiment factory.

const tellerURL = new URL(location.href);
const tellerEntry = tellerURL.searchParams.get('teller');
if (tellerURL.searchParams.has('teller')) {
  tellerURL.searchParams.delete('teller');
  history.replaceState(history.state, '', `${tellerURL.pathname}${tellerURL.search}${tellerURL.hash}`);
}

const menuButton = document.querySelector('.menu-button');
const navigation = document.querySelector('.site-nav');
const usesEnglish = document.documentElement.lang.startsWith('en');
const localizedSiteCopy = window.demenzCoachSiteLocale ?? {};
const pageContext = {
  page_type: document.body.dataset.pageType ?? 'product',
  page_language: document.body.dataset.pageLanguage ?? document.documentElement.lang,
  page_slug: document.body.dataset.pageSlug ?? 'home'
};
const menuOpenCopy = localizedSiteCopy.menuOpen ?? (usesEnglish ? 'Open menu' : 'Menü öffnen');
const menuCloseCopy = localizedSiteCopy.menuClose ?? (usesEnglish ? 'Close menu' : 'Menü schließen');

menuButton?.addEventListener('click', () => {
  const isOpen = navigation.classList.toggle('open');
  menuButton.setAttribute('aria-expanded', String(isOpen));
  menuButton.querySelector('.sr-only').textContent = isOpen ? menuCloseCopy : menuOpenCopy;
});

navigation?.addEventListener('click', (event) => {
  if (!event.target.closest('a')) return;
  navigation.classList.remove('open');
  menuButton?.setAttribute('aria-expanded', 'false');
  const label = menuButton?.querySelector('.sr-only');
  if (label) label.textContent = menuOpenCopy;
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !navigation?.classList.contains('open')) return;
  navigation.classList.remove('open');
  menuButton?.setAttribute('aria-expanded', 'false');
  const label = menuButton?.querySelector('.sr-only');
  if (label) label.textContent = menuOpenCopy;
  menuButton?.focus();
});

const mobileLayout = window.matchMedia('(max-width: 720px)');

// Eine Einwilligung für die ganze Website (auch /start/ und die Web-Kasse):
// - Statistik: Google Analytics 4, erst nach „Erlauben“.
// - Werbung messen: Meta- und TikTok-Pixel. Nur auf Seiten mit <body data-marketing-pixels>
//   und nur, wenn unten Pixel-IDs eingetragen sind; sonst fragt der Banner nur nach Statistik.
// Ohne Einwilligung lädt nichts davon. Eingetippte Texte gehen nie an diese Dienste.
// Meta-Datensatz „Demenz Coach Web“ (Viral Growth Ventures GmbH, angelegt 20. Nov 2026). Die ID ist öffentlich.
const marketingPixelIDs = { meta: globalThis.SITE_BRAND?.analytics?.metaPixel ?? '1159455413225262', tiktok: globalThis.SITE_BRAND?.analytics?.tiktokPixel ?? '' };

const websiteAnalytics = (() => {
  const measurementID = globalThis.SITE_BRAND?.analytics?.ga4 ?? 'G-5NRN1EMJDC';
  const consentKey = 'demenzcoach.analyticsConsent.v1';
  // v2 seit 31. Dez 2026: Der Text nennt jetzt den Abgleich mit Kontaktdaten. Ein altes Nein gilt weiter, ein altes Ja fragen wir neu.
  const marketingKey = 'demenzcoach.marketingConsent.v2';
  const oldMarketingKey = 'demenzcoach.marketingConsent.v1';
  const marketingOnPage = document.body?.hasAttribute('data-marketing-pixels') === true
    && Boolean(marketingPixelIDs.meta || marketingPixelIDs.tiktok);
  // Daniel, 26. Nov 2026: Die Einwilligung kommt komplett beim Aufruf der Seite, nicht erst im Quiz-Layer.
  // Deutsche Seiten fragen darum gleich beide Bereiche ab; Pixel laden weiter nur Seiten mit data-marketing-pixels.
  const askMarketing = marketingOnPage
    || (Boolean(marketingPixelIDs.meta || marketingPixelIDs.tiktok) && document.documentElement.lang.startsWith('de'));
  let tagLoaded = false;
  let pixelsLoaded = false;

  const read = (key) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  };

  const store = (key, value) => {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // The choice still applies for the current page when storage is unavailable.
    }
  };
  let sessionChoice = {};
  const readConsent = () => read(consentKey) ?? sessionChoice[consentKey] ?? null;
  const readMarketing = () => read(marketingKey) ?? sessionChoice[marketingKey]
    ?? (read(oldMarketingKey) === 'denied' ? 'denied' : null);
  const remember = (key, value) => {
    sessionChoice = { ...sessionChoice, [key]: value };
    store(key, value);
  };

  // Einzige Stelle, die fremde Skripte lädt (die Vorschau schaltet genau diese Zeile ab).
  const addScript = (src) => {
    const script = document.createElement('script');
    script.async = true;
    script.src = src;
    document.head.appendChild(script);
  };

  const gtag = function () {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(arguments);
  };

  // Eigene Zugriffe: /intern/ setzt auf diesem Gerät ein Merkzeichen. Es enthält keine Daten über Personen.
  // Google Analytics bekommt dann traffic_type=internal und kann diese Zugriffe per Datenfilter ausschließen.
  const internalTraffic = (() => { try { return localStorage.getItem('demenzcoach.internal.v1') === '1'; } catch { return false; } })();

  // Reel-Links (28. Nov 2026): Die Startseite merkt sich die UTM-Werte beim Laden (data-home-utm im <head>). Der Übersetzer leert
  // die Adresse schon beim Laden und nach der Antwort, bevor gtag.js sie liest. Darum bekommt GA4 die Kampagne immer von hier,
  // sonst zählt jeder Reel- und Newsletter-Besuch als „direct“.
  const landingCampaign = () => {
    let landing;
    try { landing = new URLSearchParams(document.documentElement.dataset.homeUtm || ''); } catch { return {}; }
    if (!landing.get('utm_source')) return {};
    const fields = { campaign_source: 'utm_source', campaign_medium: 'utm_medium', campaign_name: 'utm_campaign', campaign_content: 'utm_content', campaign_term: 'utm_term' };
    return Object.fromEntries(Object.entries(fields).map(([field, key]) => [field, landing.get(key)]).filter(([, value]) => value));
  };

  const loadTag = () => {
    if (tagLoaded || window.DemenzTeller?.redirecting()) return;
    tagLoaded = true;

    gtag('consent', 'default', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    gtag('set', 'ads_data_redaction', true);
    gtag('consent', 'update', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    gtag('js', new Date());
    gtag('config', measurementID, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      content_group: pageContext.page_type,
      ...pageContext,
      ...landingCampaign(),
      ...(internalTraffic ? { traffic_type: 'internal' } : {})
    });
    addScript(`https://www.googletagmanager.com/gtag/js?id=${measurementID}`);
  };

  const loadPixels = () => {
    if (pixelsLoaded || !marketingOnPage) return;
    pixelsLoaded = true;
    if (marketingPixelIDs.meta && !window.fbq) {
      const fbq = function () {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
        else fbq.queue.push(arguments);
      };
      Object.assign(fbq, { push: fbq, loaded: true, version: '2.0', queue: [] });
      window.fbq = fbq;
      window._fbq = window._fbq || fbq;
      // Keine automatische Erfassung von Knöpfen und Seiteninhalten.
      fbq('set', 'autoConfig', false, marketingPixelIDs.meta);
      fbq('init', marketingPixelIDs.meta);
      fbq('track', 'PageView');
      addScript('https://connect.facebook.net/en_US/fbevents.js');
    }
    if (marketingPixelIDs.tiktok && !window.ttq) {
      const id = marketingPixelIDs.tiktok;
      const ttq = [];
      window.TiktokAnalyticsObject = 'ttq';
      ttq.methods = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie', 'holdConsent', 'revokeConsent', 'grantConsent'];
      ttq.setAndDefer = (target, method) => {
        target[method] = function () {
          target.push([method, ...arguments]);
        };
      };
      ttq.methods.forEach((method) => ttq.setAndDefer(ttq, method));
      ttq.instance = (instanceID) => {
        const instance = ttq._i[instanceID] || [];
        ttq.methods.forEach((method) => ttq.setAndDefer(instance, method));
        return instance;
      };
      const source = 'https://analytics.tiktok.com/i18n/pixel/events.js';
      ttq._i = { [id]: Object.assign([], { _u: source }) };
      ttq._t = { [id]: Date.now() };
      ttq._o = { [id]: {} };
      window.ttq = ttq;
      ttq.page();
      addScript(`${source}?sdkid=${encodeURIComponent(id)}&lib=ttq`);
    }
  };

  const clearCookies = (prefixes) => {
    document.cookie.split(';').forEach((cookie) => {
      const name = cookie.split('=')[0].trim();
      if (!prefixes.some((prefix) => name.startsWith(prefix))) return;
      document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.${location.hostname}; SameSite=Lax`;
    });
  };

  const startStatistics = () => {
    window[`ga-disable-${measurementID}`] = false;
    if (tagLoaded) gtag('consent', 'update', { analytics_storage: 'granted' });
    loadTag();
  };

  const grant = () => { remember(consentKey, 'granted'); startStatistics(); };

  // Also used for another tab's withdrawal/clear without recreating its removed choice.
  const stopStatistics = () => {
    window[`ga-disable-${measurementID}`] = true;
    if (tagLoaded) {
      gtag('consent', 'update', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied'
      });
    }
    clearCookies(['_ga']);
  };

  const deny = () => { remember(consentKey, 'denied'); stopStatistics(); };

  const grantMarketing = () => {
    remember(marketingKey, 'granted');
    loadPixels();
  };

  const denyMarketing = () => {
    remember(marketingKey, 'denied');
    if (pixelsLoaded) {
      window.fbq?.('consent', 'revoke');
      window.ttq?.revokeConsent?.();
    }
    clearCookies(['_fbp', '_fbc', '_ttp', 'ttcsid']);
  };

  const track = (name, parameters = {}) => {
    forwardToAds(name, parameters);
    if (readConsent() !== 'granted' || window.DemenzTeller?.redirecting()) return;
    loadTag();
    gtag('event', name, { ...pageContext, ...parameters, ...window.DemenzTeller?.parameters() });
  };

  // Werbe-Ereignisse (z. B. Lead, InitiateCheckout, Purchase): nur feste Namen und Zahlen, nie Texte.
  const metaStandard = new Set(['PageView', 'ViewContent', 'Lead', 'CompleteRegistration', 'InitiateCheckout', 'AddPaymentInfo', 'Purchase', 'Subscribe', 'StartTrial']);
  // options.eventID: dieselbe ID sendet der Server per Conversions API, Meta zählt das Ereignis dann nur einmal.
  const trackMarketing = (name, parameters = {}, options = {}) => {
    if (!marketingOnPage || readMarketing() !== 'granted') return;
    loadPixels();
    const eventOptions = options.eventID ? { eventID: String(options.eventID) } : undefined;
    if (eventOptions) window.fbq?.(metaStandard.has(name) ? 'track' : 'trackCustom', name, parameters, eventOptions);
    else window.fbq?.(metaStandard.has(name) ? 'track' : 'trackCustom', name, parameters);
    window.ttq?.track?.(name === 'Purchase' ? 'CompletePayment' : name, parameters);
  };

  // Aus unseren Seiten-Schritten werden Werbe-Ereignisse, je Seitenaufruf höchstens einmal. Meta bekommt nur den Namen,
  // nie Frage, Antwort oder Ziel. Notfall-Hinweise und Fehler lösen kein Ereignis aus.
  const adEvents = {
    translator_ai: ({ step }) => (step === 'answer' ? 'ViewContent' : ''),
    translator_result: ({ safety_hint: hint, result_key: key }) => (hint === 'no' && key !== 'none' ? 'ViewContent' : ''),
    chat_answer: ({ kind }) => (kind === 'answer' ? 'ViewContent' : ''),
    kw_answer: ({ kind }) => (kind === 'answer' ? 'ViewContent' : ''),
    web_signup_verified: () => 'CompleteRegistration',
    kauf_block_checkout: () => 'InitiateCheckout',
    app_store_click: () => 'AppStoreClick'
  };
  const sentAdEvents = new Set();
  const forwardToAds = (name, parameters) => {
    try {
      const event = adEvents[name]?.(parameters ?? {});
      if (!event || sentAdEvents.has(event) || !marketingOnPage || readMarketing() !== 'granted') return;
      sentAdEvents.add(event);
      trackMarketing(event);
    } catch { /* Messen stört nie. */ }
  };

  // Für den Server-Abgleich beim Kauf (Meta Conversions API): nur mit Werbe-Einwilligung, nur die Browser-Kennungen
  // von Meta (fbp, fbc). Ohne Einwilligung ist das Ergebnis leer und die Kasse sendet nichts davon.
  const metaContext = () => {
    if (!marketingOnPage || !marketingPixelIDs.meta || readMarketing() !== 'granted') return {};
    const cookie = (name) => {
      const match = document.cookie.split(';').map((item) => item.trim()).find((item) => item.startsWith(`${name}=`));
      return match ? decodeURIComponent(match.slice(name.length + 1)) : '';
    };
    let fbc = cookie('_fbc');
    if (!fbc) {
      const clickID = new URLSearchParams(location.search).get('fbclid');
      if (clickID) fbc = `fb.1.${Date.now()}.${clickID}`;
    }
    const fbp = cookie('_fbp');
    return { meta: { consent: true, ...(fbp ? { fbp } : {}), ...(fbc ? { fbc } : {}) } };
  };

  const clearSessionChoices = () => { sessionChoice = {}; };
  return { clearSessionChoices, startStatistics, stopStatistics, deny, denyMarketing, grant, grantMarketing, askMarketing, loadPixels, loadTag, marketingOnPage, metaContext, readConsent, readMarketing, track, trackMarketing };
})();

// Seit 2. Jan 2027 (Daniel: „behebe das“ zu „Das Fenster sperrt die Seite, und viele gehen weg“): Debby fragt, unten am Rand.
// Alle Pflichtangaben bleiben: Google, Meta, Bestellung, Prüfsumme, USA, Widerruf.
// Früherer Banner-Text (4. Dez 2026, Daniel: „Akzeptieren viel besser sichtbar … Wordings übernehmen“ von Seiten für Angehörige und 60+):
// Aufbau und Wortlaut wie Alzheimer Forschung Initiative, AOK, Deutsche Alzheimer Gesellschaft, Curendo, Pflegehilfe:
// Titel „Ihre Privatsphäre ist uns wichtig“, Zustimmen voll gefärbt mit Haken oben, „Nur Notwendiges“ gleich groß als Rahmen-Knopf
// direkt darunter (Ablehnen bleibt auf der ersten Ebene, gleich groß, klar lesbar). Nichts ist vorausgewählt.
const tiktokActive = Boolean(marketingPixelIDs.tiktok);
const fallbackAnalyticsCopy = usesEnglish
  ? {
      title: 'Will you help me reach more families?',
      marketingTitle: 'Will you help me reach more families?',
      lead: 'Then I can see which pages help caregivers. Your questions never go to Meta or Google Analytics.',
      marketingLead: 'Then I can see what helps caregivers. Your questions never go to Meta or Google Analytics.',
      face: 'Deborah, geriatric nurse',
      text: 'We use Google Analytics for this. Data may be transferred to the USA. You can change your choice at any time under “Privacy settings”.',
      marketingText: `We measure pages and ads with Google Analytics and Meta (Facebook, Instagram)${tiktokActive ? ' and TikTok' : ''}, also with data in the USA. When you order, we report the trial and first payment to Meta. Contact details such as your email go to Meta only as a hash. Change this any time under “Privacy settings”.`,
      decline: 'No, thanks',
      accept: 'Yes, gladly',
      acceptAll: 'Yes, gladly',
      choose: 'Settings',
      statistics: 'Count visits (Google Analytics)',
      marketing: `Measure ads (Meta${tiktokActive ? ', TikTok' : ''})`,
      save: 'Save choice',
      privacy: 'Privacy policy',
      settings: 'Privacy settings'
    }
  : {
      title: 'Hilfst du mir, mehr Familien zu erreichen?',
      marketingTitle: 'Hilfst du mir, mehr Familien zu erreichen?',
      lead: 'Dann sehe ich, was Angehörigen hilft. Deine Fragen gehen nie an Meta oder Google Analytics.',
      marketingLead: 'Dann sehe ich, was Angehörigen hilft. Deine Fragen gehen nie an Meta oder Google Analytics.',
      face: 'Deborah, Altenpflegerin',
      text: 'Dafür nutzen wir Google Analytics. Dabei können Daten in die USA gehen. Du kannst das jederzeit unter „Datenschutz-Einstellungen“ ändern.',
      marketingText: `Wir messen Seiten und Anzeigen mit Google Analytics und Meta (Facebook, Instagram)${tiktokActive ? ' und TikTok' : ''}, auch mit Daten in den USA. Bei einer Bestellung melden wir Meta Probezeit und erste Zahlung. Kontaktdaten wie deine E-Mail gehen nur als Prüfsumme an Meta. Jederzeit änderbar unter „Datenschutz-Einstellungen“.`,
      decline: 'Nein, danke',
      accept: 'Ja, gern',
      acceptAll: 'Ja, gern',
      choose: 'Einstellungen',
      statistics: 'Besuche zählen (Google Analytics)',
      marketing: `Werbung messen (Meta${tiktokActive ? ', TikTok' : ''})`,
      save: 'Auswahl speichern',
      privacy: 'Datenschutzerklärung',
      settings: 'Datenschutz-Einstellungen'
    };
const analyticsCopy = {
  ...fallbackAnalyticsCopy,
  ...(localizedSiteCopy.analytics ?? {})
};
// Andere Sprachen haben einen eigenen Text ohne Anbieternamen: den Anbieter dann anhängen.
const baseConsentText = websiteAnalytics.askMarketing
  ? analyticsCopy.marketingText
  : /Google/.test(analyticsCopy.text) ? analyticsCopy.text : `${analyticsCopy.text} (Google Analytics)`;
const tellerConsentTexts = {
  de: 'Mit deiner Statistik-Einwilligung merken wir den Einstieg Website/Fragebogen 30 Tage lang und ordnen bezahlte Abos zu. Ohne Erlaubnis wird diese Zuordnung nicht gespeichert oder an die Kasse gesendet.',
  en: 'With your statistics consent we remember the website/questionnaire entry for 30 days and attribute paid subscriptions. Without permission, this assignment is not stored or sent to checkout.',
  fr: 'Avec votre accord pour les statistiques, nous mémorisons votre entrée par le site ou le questionnaire pendant 30 jours et y attribuons les abonnements payés. Sans accord, cette attribution n’est ni conservée ni transmise au paiement.',
  pl: 'Za zgodą na statystyki zapamiętujemy wejście przez stronę lub ankietę przez 30 dni i przypisujemy opłacone subskrypcje. Bez zgody przypisanie nie jest zapisywane ani przekazywane do płatności.',
  ro: 'Cu acordul pentru statistici, reținem intrarea prin site sau chestionar timp de 30 de zile și atribuim abonamentele plătite. Fără acord, atribuirea nu este salvată sau trimisă la plată.',
  bg: 'Със съгласието ви за статистика запомняме входа през сайта или въпросника за 30 дни и свързваме платените абонаменти. Без съгласие това разпределение не се съхранява и не се изпраща към плащането.',
  hr: 'Uz pristanak na statistiku pamtimo ulazak preko stranice ili upitnika 30 dana i pripisujemo plaćene pretplate. Bez pristanka dodjela se ne pohranjuje niti šalje na naplatu.',
  sk: 'So súhlasom so štatistikou si pamätáme vstup cez web alebo dotazník 30 dní a priraďujeme zaplatené predplatné. Bez súhlasu sa priradenie neukladá ani neposiela k platbe.',
  hu: 'Statisztikai hozzájárulással 30 napig megjegyezzük, hogy a weboldalon vagy kérdőíven érkeztél, és hozzárendeljük a kifizetett előfizetéseket. Engedély nélkül ezt nem tároljuk és nem küldjük a pénztárnak.',
  cs: 'Se souhlasem se statistikou si pamatujeme vstup přes web nebo dotazník 30 dní a přiřazujeme zaplacená předplatná. Bez souhlasu se přiřazení neukládá ani neposílá k platbě.',
  uk: 'За вашою згодою на статистику ми запам’ятовуємо вхід через сайт або анкету на 30 днів і пов’язуємо з ним оплачені підписки. Без згоди цей розподіл не зберігається та не передається для оплати.',
  bs: 'Uz pristanak na statistiku pamtimo ulazak putem stranice ili upitnika 30 dana i pripisujemo plaćene pretplate. Bez pristanka dodjela se ne čuva niti šalje na naplatu.',
  sr: 'Уз пристанак на статистику памтимо улазак преко сајта или упитника 30 дана и приписујемо плаћене претплате. Без пристанка додела се не чува нити шаље на наплату.',
  lt: 'Gavę sutikimą statistikai, 30 dienų įsimename įėjimą per svetainę ar klausimyną ir priskiriame apmokėtas prenumeratas. Be sutikimo šis priskyrimas nesaugomas ir nesiunčiamas į mokėjimą.',
  sl: 'S soglasjem za statistiko si 30 dni zapomnimo vstop prek strani ali vprašalnika in mu pripišemo plačane naročnine. Brez soglasja se dodelitev ne shrani ali pošlje v plačilo.',
  lv: 'Ar piekrišanu statistikai 30 dienas atceramies ieeju caur vietni vai anketu un piesaistām apmaksātos abonementus. Bez piekrišanas šī piesaiste netiek glabāta vai nosūtīta maksājumam.',
  et: 'Statistika nõusolekul jätame veebilehe või küsimustiku kaudu sisenemise 30 päevaks meelde ja seostame tasutud tellimused. Ilma loata seda jaotust ei salvestata ega saadeta maksmisele.',
  ru: 'С вашего согласия на статистику мы запоминаем вход через сайт или анкету на 30 дней и связываем с ним оплаченные подписки. Без согласия это распределение не сохраняется и не передаётся для оплаты.',
  tr: 'İstatistik izninizle site veya anket girişini 30 gün hatırlar ve ödenmiş aboneliklerle ilişkilendiririz. İzin olmadan bu atama saklanmaz veya ödeme sayfasına gönderilmez.',
  ar: 'بموافقتك على الإحصاءات، نتذكر الدخول عبر الموقع أو الاستبيان لمدة 30 يومًا ونربطه بالاشتراكات المدفوعة. دون موافقتك، لا يُحفظ هذا التخصيص ولا يُرسل إلى صفحة الدفع.',
  it: 'Con il consenso alle statistiche ricordiamo per 30 giorni l’ingresso dal sito o dal questionario e attribuiamo gli abbonamenti pagati. Senza consenso, l’assegnazione non viene salvata né inviata al pagamento.',
  es: 'Con tu consentimiento para estadísticas recordamos la entrada por la web o el cuestionario durante 30 días y atribuimos las suscripciones pagadas. Sin permiso, esta asignación no se guarda ni se envía al pago.',
  pt: 'Com seu consentimento para estatísticas, lembramos a entrada pelo site ou questionário por 30 dias e atribuímos as assinaturas pagas. Sem permissão, essa atribuição não é salva nem enviada ao pagamento.',
  nl: 'Met je toestemming voor statistieken onthouden we de ingang via website of vragenlijst 30 dagen en koppelen we betaalde abonnementen. Zonder toestemming wordt deze indeling niet opgeslagen of naar de kassa verzonden.',
  el: 'Με τη συγκατάθεσή σας για στατιστικά θυμόμαστε την είσοδο μέσω ιστοσελίδας ή ερωτηματολογίου για 30 ημέρες και αντιστοιχίζουμε πληρωμένες συνδρομές. Χωρίς άδεια, η αντιστοίχιση δεν αποθηκεύεται ούτε αποστέλλεται στην πληρωμή.',
  sq: 'Me pëlqimin për statistika, ruajmë hyrjen nga faqja ose pyetësori për 30 ditë dhe lidhim abonimet e paguara. Pa leje, kjo ndarje nuk ruhet dhe nuk dërgohet te pagesa.',
  fa: 'با رضایت شما برای آمار، ورود از وب‌سایت یا پرسش‌نامه را ۳۰ روز به خاطر می‌سپاریم و اشتراک‌های پرداخت‌شده را به آن نسبت می‌دهیم. بدون اجازه، این تخصیص ذخیره یا به صفحه پرداخت ارسال نمی‌شود.',
  th: 'เมื่อคุณยินยอมให้เก็บสถิติ เราจะจดจำการเข้าผ่านเว็บไซต์หรือแบบสอบถามเป็นเวลา 30 วัน และเชื่อมโยงกับการสมัครสมาชิกที่ชำระแล้ว หากไม่อนุญาต เราจะไม่บันทึกหรือส่งข้อมูลการแบ่งกลุ่มนี้ไปยังหน้าชำระเงิน',
  da: 'Med dit samtykke til statistik husker vi indgangen via hjemmesiden eller spørgeskemaet i 30 dage og tilskriver betalte abonnementer. Uden tilladelse gemmes fordelingen ikke og sendes ikke til betaling.',
  fi: 'Tilastosuostumuksellasi muistamme sivuston tai kyselyn kautta saapumisen 30 päivää ja yhdistämme maksetut tilaukset. Ilman lupaa tätä jakoa ei tallenneta eikä lähetetä maksamiseen.',
  ga: 'Le do thoiliú le staitisticí, cuimhnímid ar an mbealach isteach tríd an suíomh nó an ceistneoir ar feadh 30 lá agus ceanglaímid síntiúis íoctha leis. Gan cead, ní stóráiltear an sannadh seo ná ní sheoltar chuig an íocaíocht é.',
  mt: 'Bil-kunsens tiegħek għall-istatistika, niftakru d-dħul mis-sit jew mill-kwestjonarju għal 30 jum u nattribwixxu abbonamenti mħallsa. Mingħajr permess, din l-assenjazzjoni ma tinħażinx u ma tintbagħatx għall-ħlas.',
  sv: 'Med ditt samtycke till statistik minns vi ingången via webbplatsen eller frågeformuläret i 30 dagar och kopplar betalda prenumerationer. Utan tillstånd sparas inte fördelningen eller skickas till betalningen.'
};
let tellerContext = ['website', 'funnel'].includes(tellerEntry);
if (!tellerContext && websiteAnalytics.readConsent() === 'granted') {
  try {
    const saved = JSON.parse(localStorage.getItem('demenzcoach.teller.v1'));
    tellerContext = ['website', 'funnel'].includes(saved?.arm) && saved.expiresAt > Date.now();
  } catch { /* no experiment context */ }
}
const tellerLanguage = document.documentElement.lang.split('-')[0];
const tellerConsentCopy = localizedSiteCopy.analytics?.tellerText ?? tellerConsentTexts[tellerLanguage];
// Nutzen-Zeile nur, wenn die Sprache eine hat (Deutsch, Englisch); übersetzte Seiten zeigen ihren bisherigen Text.
const consentLead = localizedSiteCopy.analytics?.text ? '' : (websiteAnalytics.askMarketing ? analyticsCopy.marketingLead : analyticsCopy.lead);
const consentText = baseConsentText + (tellerContext && tellerConsentCopy ? ` ${tellerConsentCopy}` : '');
// Absolute Adresse, damit der Link auch in Unterordnern wie /start/ oder /ratgeber/ stimmt.
const privacyURL = new URL(localizedSiteCopy.privacyURL ?? (usesEnglish ? 'privacy-en.html' : 'datenschutz.html'), `${location.origin}/`).pathname;

const consentBanner = document.createElement('section');
// 2. Jan 2027: kein Fenster über der Seite mehr, sondern ein Blatt unten. Die Seite bleibt lesbar und bedienbar.
// Der Stil steht hier an einer Stelle, weil die Seiten vier verschiedene Stylesheets nutzen.
const consentStyle = document.createElement('style');
consentStyle.textContent = `
#consent-sheet { box-sizing: border-box; position: fixed; z-index: 950; top: auto; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; align-items: stretch; gap: 4px; width: auto; max-width: none; max-height: 62vh; max-height: 62dvh; margin: 0; padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px)); overflow: hidden; transform: none; background: #fff; color: #1c1b1f; border: 0; border-top: 1px solid #dedce3; border-radius: 18px 18px 0 0; box-shadow: 0 -8px 28px rgba(28, 27, 31, .16); font-size: 16px; }
#consent-sheet[hidden] { display: none; }
#consent-sheet:focus { outline: none; }
#consent-sheet .consent-copy { flex: 1 1 auto; min-width: 0; min-height: 0; max-width: none; overflow: auto; }
#consent-sheet .consent-head { display: flex; align-items: center; gap: 12px; }
#consent-sheet .consent-head img { flex: 0 0 auto; width: 48px; height: 48px; border-radius: 50%; object-fit: cover; }
#consent-sheet .consent-face { margin: 0 0 1px !important; color: #5b5668; font-size: 13px !important; line-height: 1.3; }
#consent-sheet strong { display: block; color: #1c1b1f; font-family: inherit; font-size: 16px !important; font-weight: 700; line-height: 1.25; }
#consent-sheet .consent-copy > p { margin: 6px 0 0; color: #1c1b1f; font-size: 14px !important; line-height: 1.4; }
#consent-sheet .consent-copy > p.consent-fine { display: block; margin-top: 4px; color: #5b5668; font-size: 11px !important; line-height: 1.35; }
#consent-sheet .consent-copy a { color: #47408c; font-size: inherit !important; font-weight: 600; text-decoration: underline; text-underline-offset: 2px; }
#consent-sheet .consent-copy a::after { content: none; }
#consent-sheet .consent-actions { position: static; flex: 0 0 auto; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; min-width: 0; background: none; }
#consent-sheet .consent-button { box-sizing: border-box; width: 100%; min-height: 48px; padding: 6px 10px; border: 2px solid #47408c; border-radius: 12px; font: inherit; font-size: 17px !important; font-weight: 700 !important; line-height: 1.2; cursor: pointer; }
#consent-sheet :is(.consent-accept, .consent-save) { background: #47408c; color: #fff; }
#consent-sheet .consent-decline { background: #fff; color: #47408c; }
#consent-sheet .consent-check { margin-right: 4px; font-weight: 800; }
#consent-sheet .consent-choices { flex: 0 0 auto; display: grid; gap: 4px; }
#consent-sheet .consent-choices[hidden] { display: none; }
#consent-sheet:has(.consent-choices:not([hidden])) { max-height: 94vh; max-height: 94dvh; gap: 10px; }
#consent-sheet .consent-choice { display: flex; align-items: center; gap: 12px; min-height: 44px; color: #1c1b1f; font-size: 15px; cursor: pointer; }
#consent-sheet .consent-choice input { flex: 0 0 auto; width: 24px; height: 24px; accent-color: #47408c; }
#consent-sheet .consent-links { display: flex; flex-wrap: wrap; gap: 0 22px; }
#consent-sheet .consent-links :is(a, button) { display: inline-flex; align-items: center; min-height: 32px; margin: 0; padding: 0; background: none; border: 0; color: #47408c; font: inherit; font-size: 13px !important; font-weight: 600; text-decoration: underline; text-underline-offset: 2px; cursor: pointer; }
#consent-sheet .consent-links .consent-choose[hidden] { display: none; }
#consent-sheet.consent-away { visibility: hidden; }
html:has(#consent-sheet:not([hidden])) { scroll-padding-bottom: calc(var(--consent-space, 0px) + 12px); }
html:has(#consent-sheet:not([hidden], .consent-away)) body { padding-bottom: var(--consent-space, 0px); }
html:has(#consent-sheet:not([hidden], .consent-away)) :is(.start-bar, .sim-bar) { bottom: var(--consent-space, 0px) !important; }
@media (min-width: 720px) {
  #consent-sheet { display: grid; grid-template-columns: minmax(0, 1fr) 320px; grid-template-rows: 1fr auto auto 1fr; gap: 0 36px; padding: 14px max(24px, calc((100vw - 1060px) / 2)) 10px; }
  #consent-sheet .consent-copy { grid-column: 1; grid-row: 1 / -1; }
  #consent-sheet .consent-choices { grid-column: 2; grid-row: 2; margin-bottom: 10px; }
  #consent-sheet .consent-actions { grid-column: 2; grid-row: 3; }
  #consent-sheet .consent-copy > p.consent-fine { font-size: 12px !important; }
}
@media print { #consent-sheet { display: none !important; } }`;
document.head.appendChild(consentStyle);
consentBanner.id = 'consent-sheet';
consentBanner.className = 'consent-banner';
consentBanner.hidden = true;
consentBanner.setAttribute('role', 'region');
consentBanner.setAttribute('aria-labelledby', 'consent-title');
consentBanner.tabIndex = -1;
consentBanner.innerHTML = `
  <div class="consent-copy">
    <div class="consent-head">
      <img src="${consentLead ? '/assets/debby/debby-rund-192.webp' : '/assets/logo-128.webp'}" alt="" width="52" height="52">
      <div>
        <p class="consent-face">${consentLead ? analyticsCopy.face : 'Demenz Coach'}</p>
        <strong id="consent-title">${websiteAnalytics.askMarketing ? analyticsCopy.marketingTitle : analyticsCopy.title}</strong>
      </div>
    </div>
    ${consentLead ? `<p class="consent-lead">${consentLead}</p>` : ''}
    <p${consentLead ? ' class="consent-fine"' : ''}>${consentText} <span class="consent-links"><a href="${privacyURL}">${analyticsCopy.privacy}</a>${websiteAnalytics.askMarketing ? `<button class="consent-choose" type="button" aria-expanded="false">${analyticsCopy.choose}</button>` : ''}</span></p>
  </div>
  <div class="consent-choices" hidden>
    <label class="consent-choice"><input type="checkbox" name="statistics"> <span>${analyticsCopy.statistics}</span></label>
    <label class="consent-choice"><input type="checkbox" name="marketing"> <span>${analyticsCopy.marketing}</span></label>
    <button class="consent-button consent-save" type="button">${analyticsCopy.save}</button>
  </div>
  <div class="consent-actions">
    <button class="consent-button consent-accept" type="button"><span class="consent-check" aria-hidden="true">✓</span> ${websiteAnalytics.askMarketing ? analyticsCopy.acceptAll : analyticsCopy.accept}</button>
    <button class="consent-button consent-decline" type="button">${analyticsCopy.decline}</button>
  </div>`;
document.body.appendChild(consentBanner);
const consentSettingsButton = document.createElement('button');
consentSettingsButton.className = 'consent-settings';
consentSettingsButton.type = 'button';
consentSettingsButton.textContent = analyticsCopy.settings;
document.body.appendChild(consentSettingsButton);

const consentChoices = consentBanner.querySelector('.consent-choices');
const consentChooseButton = consentBanner.querySelector('.consent-choose');

// Die Seite bekommt unten so viel Platz, wie das Blatt hoch ist: So bleibt auch der Seitenfuß erreichbar.
const fitConsentSpace = () => {
  const space = consentBanner.hidden ? 0 : Math.ceil(consentBanner.getBoundingClientRect().height);
  document.documentElement.style.setProperty('--consent-space', `${space}px`);
};
if ('ResizeObserver' in window) new ResizeObserver(fitConsentSpace).observe(consentBanner);
window.addEventListener('resize', fitConsentSpace);

// Beim Tippen, bei der Frage nach dem Ziel, beim Laden der Antwort und bei offenem Menü oder Fenster
// (Kasse, Anmeldung, Fragebogen, Chat im Vollbild) tritt das Blatt zurück. Auf der fertigen Antwort ist es wieder da.
// Es kommt erst nach dem Tippen wieder, damit der Druck auf „Antwort“ nicht auf dem Blatt landet: leeres Feld nach 1 s,
// Feld mit Text nach 20 s (Tastatur zu, Knopf suchen).
const consentLayers = 'dialog[open], [aria-modal="true"], .kasse, .sheet-back, .dc-signup-sheet, :is(.e-menu, .site-menu, .dc-navigation-menu)[open], body[data-translator-state="goal"] main, .translator-ai-wait';
let consentTypingUntil = 0;
let consentTypedField = null;
const typingField = (node) => node?.matches?.('textarea, select, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])') === true;
const layerOpen = () => document.documentElement.classList.contains('cb-full')
  || [...document.querySelectorAll(consentLayers)].some((node) => !node.hidden && node.getClientRects().length > 0);
const tuckConsentBanner = () => {
  if (consentBanner.hidden) return;
  const typing = typingField(document.activeElement) && !consentBanner.contains(document.activeElement);
  if (typing) { consentTypedField = document.activeElement; consentTypingUntil = Date.now() + 20000; }
  else if (!String(consentTypedField?.value ?? '').trim()) consentTypingUntil = Math.min(consentTypingUntil, Date.now() + 900);
  consentBanner.classList.toggle('consent-away', typing || Date.now() < consentTypingUntil || layerOpen());
};
let consentWatch = 0;
const watchConsentLayers = (on) => {
  window.clearInterval(consentWatch);
  if (on) consentWatch = window.setInterval(tuckConsentBanner, 300);
};
document.addEventListener('focusin', tuckConsentBanner);
document.addEventListener('toggle', tuckConsentBanner, true);

const showConsentBanner = ({ byUser = false } = {}) => {
  consentBanner.hidden = false;
  consentSettingsButton.hidden = true;
  consentTypingUntil = 0;
  fitConsentSpace();
  tuckConsentBanner();
  watchConsentLayers(true);
  // Nur wer das Blatt selbst öffnet, bekommt den Fokus dorthin. Sonst bleibt er auf der Seite, auch beim Tippen.
  // Fokus auf das Blatt, nicht auf einen Knopf: ein Fokusring würde eine Wahl hervorheben.
  if (byUser) consentBanner.focus({ preventScroll: true });
};

const hideConsentBanner = () => {
  const hadFocus = consentBanner.contains(document.activeElement);
  consentBanner.hidden = true;
  watchConsentLayers(false);
  fitConsentSpace();
  consentChoices.hidden = true;
  consentChooseButton?.setAttribute('aria-expanded', 'false');
  if (consentChooseButton) consentChooseButton.hidden = false;
  consentSettingsButton.hidden = false;
  if (!hadFocus) return;
  const focusMenu = document.querySelector('.dc-navigation-menu > summary') || menuButton;
  if (mobileLayout.matches && focusMenu) focusMenu.focus({ preventScroll: true });
  else consentSettingsButton.focus({ preventScroll: true });
};

// Zustimmungsrate ohne Einwilligung messen (Daniel, 3. Dez 2026: „wir wollen ja sofort tracken“): wie abo/zaehler.js nur
// Summen je Tag und Schritt (consent_shown, consent_yes, consent_no, consent_custom). Keine Kennung, nichts im Browser gespeichert.
// Nur der automatisch gezeigte Banner zählt, nicht das erneute Öffnen über „Datenschutz-Einstellungen“.
// Seit 2. Jan 2027 zählt consent_shown Besuche statt Seitenaufrufe: nur auf der ersten Seite eines Besuchs (kein Klick von
// einer eigenen Seite, kein Neuladen), nur wenn das Blatt zu sehen ist, und ohne erkennbare Bots. Auch dafür wird nichts gespeichert.
let consentAutoShown = false;
const automatedVisit = navigator.webdriver === true || /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit/i.test(navigator.userAgent);
const visitStart = (() => {
  const type = window.performance?.getEntriesByType?.('navigation')?.[0]?.type;
  if (type && type !== 'navigate' && type !== 'prerender') return false;
  try { return !document.referrer || new URL(document.referrer).host !== location.host; } catch { return true; }
})();
let consentShownPending = false;
const countConsentShown = () => {
  if (!consentShownPending || consentBanner.hidden) return;
  consentShownPending = false;
  countConsent('consent_shown');
};
const waitForConsentView = () => {
  if (!consentShownPending) return;
  if (document.visibilityState === 'visible' && !consentBanner.classList.contains('consent-away')) countConsentShown();
  else window.setTimeout(waitForConsentView, 1000);
};
const countConsent = (step) => {
  if (automatedVisit || (!consentAutoShown && step !== 'consent_shown')) return;
  try {
    if (window.DemenzZaehler) { if (!window.DemenzZaehler.test) window.DemenzZaehler.count(step); return; }
    const params = new URLSearchParams(location.search);
    if ([params.get('src'), params.get('utm_source')].some(value => String(value || '').trim().toLowerCase() === 'test')) return;
    try { if (localStorage.getItem('demenzcoach.internal.v1') === '1') return; } catch { /* privater Modus */ }
    if (!/^https:$/.test(location.protocol) || !/dementiacoachapp\.com$/.test(location.hostname)) return;
    fetch(`${globalThis.SITE_BRAND?.backend?.apiBase || 'https://europe-west1-dementica-df17b.cloudfunctions.net/api'}/v1/quiz-count`, { method: 'POST', body: JSON.stringify({ step }),
      keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
  } catch { /* Zählen darf die Seite nie stören */ }
};

const applyConsent = (statistics, marketing, step) => {
  countConsentShown();
  countConsent(step);
  consentAutoShown = false;
  if (statistics) websiteAnalytics.grant();
  else websiteAnalytics.deny();
  if (websiteAnalytics.askMarketing) {
    if (marketing) websiteAnalytics.grantMarketing();
    else websiteAnalytics.denyMarketing();
  }
  window.DemenzTeller?.consentChanged();
  window.DemenzWebExperiments?.consentChanged();
  hideConsentBanner();
};

consentBanner.querySelector('.consent-decline').addEventListener('click', () => applyConsent(false, false, 'consent_no'));
consentBanner.querySelector('.consent-accept').addEventListener('click', () => applyConsent(true, true, 'consent_yes'));
consentChooseButton?.addEventListener('click', () => {
  consentChoices.querySelector('[name="statistics"]').checked = websiteAnalytics.readConsent() === 'granted';
  consentChoices.querySelector('[name="marketing"]').checked = websiteAnalytics.readMarketing() === 'granted';
  consentChoices.hidden = false;
  consentChooseButton.setAttribute('aria-expanded', 'true');
  consentChooseButton.hidden = true;
  consentChoices.querySelector('input').focus();
});
consentBanner.querySelector('.consent-save').addEventListener('click', () => applyConsent(
  consentChoices.querySelector('[name="statistics"]').checked,
  consentChoices.querySelector('[name="marketing"]').checked,
  'consent_custom'
));

consentSettingsButton.addEventListener('click', () => showConsentBanner({ byUser: true }));

// Für eigene Seiten wie /start/ und die Web-Kasse: dieselbe Einwilligung, nie eigene Banner.
window.DemenzConsent = {
  statistics: () => websiteAnalytics.readConsent() === 'granted',
  marketing: () => websiteAnalytics.marketingOnPage && websiteAnalytics.readMarketing() === 'granted',
  open: () => showConsentBanner({ byUser: true }),
  track: websiteAnalytics.track,
  trackMarketing: websiteAnalytics.trackMarketing,
  metaContext: websiteAnalytics.metaContext
};

window.DemenzTeller = createTellerExperiment({
  host: window,
  entry: tellerEntry,
  statistics: () => websiteAnalytics.readConsent() === 'granted',
  track: websiteAnalytics.track
});
if (websiteAnalytics.readConsent() === 'denied') window.DemenzTeller.forget();
window.addEventListener('storage', (event) => {
  if (event.key === 'demenzcoach.analyticsConsent.v1' || event.key === null) {
    websiteAnalytics.clearSessionChoices();
    if (websiteAnalytics.readConsent() !== 'granted') {
      websiteAnalytics.stopStatistics();
      window.DemenzTeller.forget();
    }
    else {
      websiteAnalytics.startStatistics();
      window.DemenzTeller.consentChanged();
    }
  }
});

if (websiteAnalytics.readConsent() === 'granted') websiteAnalytics.loadTag();
if (websiteAnalytics.marketingOnPage && websiteAnalytics.readMarketing() === 'granted') websiteAnalytics.loadPixels();
// Im Quiz-Layer (/start/?embed=1 im Rahmen) fragt die Seite dahinter; der Rahmen zeigt keinen zweiten Banner.
const embeddedInLayer = (() => { try { return window.parent !== window && new URLSearchParams(location.search).get('embed') === '1'; } catch { return false; } })();
if (!embeddedInLayer && (websiteAnalytics.readConsent() === null
  || (websiteAnalytics.askMarketing && websiteAnalytics.readMarketing() === null))) {
  showConsentBanner();
  consentAutoShown = true;
  consentShownPending = visitStart;
  window.setTimeout(waitForConsentView, 1000);
}

// Messung: Karte „Persönliche Hilfe“ gesehen (einmal je Seite, zu mindestens 30 % im Bild).
// Zusammen mit dem Klick (related_guide_click, target_guide=plan_*) ergibt das die Klickrate der Karte.
const planCard = document.querySelector('.e-plan');
if (planCard && 'IntersectionObserver' in window) {
  const planObserver = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    planObserver.disconnect();
    websiteAnalytics.track('plan_card_view', { source_guide: pageContext.page_slug });
  }, { threshold: 0.3 });
  planObserver.observe(planCard);
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link) return;

  if (link.dataset.storeLink) {
    let campaignToken = '';
    try {
      const token = new URL(link.href, window.location.href).searchParams.get('ct') ?? '';
      if (/^[a-zA-Z0-9_-]{1,30}$/.test(token)) campaignToken = token;
    } catch {
      // The stable link source still makes the click measurable if URL parsing is unavailable.
    }
    websiteAnalytics.track('app_store_click', {
      link_source: link.dataset.storeLink,
      campaign_token: campaignToken,
      destination: 'app_store'
    });
  } else if (link.dataset.relatedLink) {
    websiteAnalytics.track('related_guide_click', {
      source_guide: pageContext.page_slug,
      target_guide: link.dataset.relatedLink
    });
  } else if (link.dataset.contentLink) {
    websiteAnalytics.track('select_content', {
      content_type: 'caregiver_guide',
      item_id: link.dataset.contentLink
    });
  } else if (link.getAttribute('href') === '#app-einblicke') {
    websiteAnalytics.track('select_content', { content_type: 'app_preview', item_id: 'website_app_gallery' });
  } else if (link.getAttribute('href') === '#download') {
    websiteAnalytics.track('select_content', { content_type: 'download', item_id: 'website_download_section' });
  } else if (link.matches('a[href^="mailto:"]')) {
    websiteAnalytics.track('support_contact_click');
  }
});

if (pageContext.page_type === 'seo-guide') {
  const reportedDepths = new Set();
  const reportReadDepth = () => {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    if (scrollable <= 0) return;
    const depth = Math.round((window.scrollY / scrollable) * 100);
    [50, 90].forEach((milestone) => {
      if (depth < milestone || reportedDepths.has(milestone)) return;
      reportedDepths.add(milestone);
      websiteAnalytics.track('guide_read_depth', { percent_scrolled: milestone });
    });
    if (reportedDepths.size === 2) window.removeEventListener('scroll', reportReadDepth);
  };
  window.addEventListener('scroll', reportReadDepth, { passive: true });
}

// Preserve the existing support form behavior: prepare an email, never send it.
document.querySelectorAll('[data-contact-form]').forEach((form) => {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const recipient = form.dataset.recipient ?? 'demenzcoachapp@gmail.com';
    const name = String(data.get('name') ?? '').trim();
    const subject = String(data.get('subject') ?? '').trim();
    const message = String(data.get('message') ?? '').trim();
    const nameLine = name ? `Name: ${name}\n\n` : '';
    const body = `${nameLine}${message}`;
    websiteAnalytics.track('support_contact_click', { contact_method: 'prepared_email' });
    window.location.href = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });
});

const observedSections = [
  'app-einblicke',
  'so-funktionierts',
  'vorteile',
  'sicherheit',
  'fragen',
  'how-it-works',
  'safety',
  'questions'
];
const sectionObserver = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries, observer) => {
      entries.filter((entry) => entry.isIntersecting).forEach((entry) => {
        websiteAnalytics.track('section_view', { section_name: entry.target.id });
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.35 })
  : null;

observedSections.forEach((id) => {
  const section = document.getElementById(id);
  if (section) sectionObserver?.observe(section);
});

// Reuse the existing optional German entry cards without rewriting every article.
// If the helper cannot load, their original links still open the normal questionnaire.
(() => {
  if (document.documentElement.lang !== 'de' || window.DemenzSituationContext) return;
  if (location.pathname !== '/de/' && !document.querySelector('.translator-plan-cta a[href], .guide-plan-cta a[href]')) return;
  const script = document.createElement('script');
  script.src = '/start/situation-context.js';
  script.async = true;
  document.head.append(script);
})();

// Shared optional invitation for genuinely read public content; never starts a care request.
import('/abo/content-scroll-signup.js').then(module => {
  module.bootContentScrollSignup();
  if (/^de(?:-|$)/i.test(document.documentElement.lang) && module.publicContentPage(location.pathname, document.body?.dataset.pageType)) {
    return import('/start/content-funnel-promotions.js').then(funnel => funnel.bootContentFunnelPromotions());
  }
}).catch(() => {});

// Existing and newly rendered tip cross-promotions open their own detail page.
import('/alltagstricks/detail-links.js').catch(() => {});

// Shared functional account/language navigation and optional static-tip membership invitation.
import('/shared-navigation.js').catch(() => {});
import('/abo/tip-membership.js').catch(() => {});

// Kopfleiste (Daniel, 26. Nov): beim Runterscrollen verschwindet sie, beim Hochscrollen ist sie sofort wieder da.
(function () {
  var header = document.querySelector('.e-header');
  if (!header || !window.requestAnimationFrame) return;
  var last = Math.max(0, window.scrollY), ticking = false;
  var keep = function () { return window.scrollY < 80 || header.contains(document.activeElement) || !!header.querySelector('details[open]'); };
  var update = function () {
    ticking = false;
    var y = Math.max(0, window.scrollY), delta = y - last;
    header.classList.toggle('is-scrolled', y > 4);
    if (keep()) { header.classList.remove('is-hidden'); last = y; return; }
    if (delta > 8) { header.classList.add('is-hidden'); last = y; }
    else if (delta < -8) { header.classList.remove('is-hidden'); last = y; }
  };
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  header.addEventListener('focusin', function () { header.classList.remove('is-hidden'); });
  update();
})();
