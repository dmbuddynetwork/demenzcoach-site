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

const accountConsentDisclosed = /^(de|en)(-|$)/iu.test(document.documentElement.lang);
const accountLinkingDisclosure = usesEnglish
  ? 'When signed in, technical usage data from the website and app is also linked to your account. Your input is never included.'
  : 'Wenn du angemeldet bist, werden technische Nutzungsdaten von Website und App auch deinem Konto zugeordnet. Deine Eingaben gehören nie dazu.';
const accountConsentChoice = granted => {
  try { window.localStorage.setItem('demenzcoach.accountAnalyticsConsent.v1', granted && accountConsentDisclosed ? 'granted' : 'denied'); } catch {}
};

const websiteAnalytics = (() => {
  const measurementID = 'G-5NRN1EMJDC';
  const consentKey = 'demenzcoach.analyticsConsent.v1';
  let tagLoaded = false;

  const readConsent = () => {
    try {
      return window.localStorage.getItem(consentKey);
    } catch {
      return null;
    }
  };

  const storeConsent = (value) => {
    try {
      window.localStorage.setItem(consentKey, value);
    } catch {
      // The choice still applies for the current page when storage is unavailable.
    }
  };

  const gtag = function () {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(arguments);
  };

  const loadTag = () => {
    if (tagLoaded) return;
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
      ...pageContext
    });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementID}`;
    document.head.appendChild(script);
  };

  const clearAnalyticsCookies = () => {
    document.cookie.split(';').forEach((cookie) => {
      const name = cookie.split('=')[0].trim();
      if (!name.startsWith('_ga')) return;
      document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.${location.hostname}; SameSite=Lax`;
    });
  };

  const grant = () => {
    accountConsentChoice(true);
    storeConsent('granted');
    loadTag();
    window.dispatchEvent(new Event('demenz-analytics-consent-changed'));
  };

  const deny = () => {
    accountConsentChoice(false);
    storeConsent('denied');
    window.dispatchEvent(new Event('demenz-analytics-consent-changed'));
    if (tagLoaded) {
      gtag('consent', 'update', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied'
      });
    }
    clearAnalyticsCookies();
  };

  const track = (name, parameters = {}) => {
    if (readConsent() !== 'granted') return;
    loadTag();
    if (name === 'translator_ai' && ['answer', 'self_support'].includes(parameters.step)) window.dispatchEvent(new CustomEvent('demenz-account-milestone', { detail: 'success' }));
    gtag('event', name, { ...pageContext, ...parameters });
  };

  return { deny, grant, loadTag, readConsent, track };
})();

const fallbackAnalyticsCopy = usesEnglish
  ? {
      title: 'Your privacy choice',
      text: 'With your permission, Google Analytics records visited pages and technical usage. It does not receive situations you enter, form content or other personal care details.',
      decline: 'Necessary only',
      accept: 'Allow analytics',
      privacy: 'Privacy policy',
      settings: 'Privacy settings'
    }
  : {
      title: 'Deine Datenschutzwahl',
      text: 'Mit deiner Einwilligung erfasst Google Analytics aufgerufene Seiten und technische Nutzung. Eingegebene Situationen, Formularinhalte oder persönliche Pflegedetails werden nicht übertragen.',
      decline: 'Nur notwendige',
      accept: 'Analyse erlauben',
      privacy: 'Datenschutzerklärung',
      settings: 'Datenschutz-Einstellungen'
    };
const analyticsCopy = {
  ...fallbackAnalyticsCopy,
  ...(localizedSiteCopy.analytics ?? {})
};
const privacyURL = localizedSiteCopy.privacyURL
  ?? (usesEnglish ? 'privacy-en.html' : 'datenschutz.html');

const consentBanner = document.createElement('section');
consentBanner.className = 'consent-banner';
consentBanner.hidden = true;
consentBanner.setAttribute('role', 'region');
consentBanner.setAttribute('aria-labelledby', 'consent-title');
consentBanner.innerHTML = `
  <div class="consent-copy">
    <strong id="consent-title">${analyticsCopy.title}</strong>
    <p>${analyticsCopy.text}${accountConsentDisclosed ? ` ${accountLinkingDisclosure}` : ''} <a href="${privacyURL}">${analyticsCopy.privacy}</a></p>
  </div>
  <div class="consent-actions">
    <button class="consent-button consent-decline" type="button">${analyticsCopy.decline}</button>
    <button class="consent-button consent-accept" type="button">${analyticsCopy.accept}</button>
  </div>`;
document.body.appendChild(consentBanner);

const consentSettingsButton = document.createElement('button');
consentSettingsButton.className = 'consent-settings';
consentSettingsButton.type = 'button';
consentSettingsButton.textContent = analyticsCopy.settings;
document.body.appendChild(consentSettingsButton);

const showConsentBanner = () => {
  consentBanner.hidden = false;
  consentSettingsButton.hidden = true;
  consentBanner.querySelector('.consent-decline').focus();
};

const hideConsentBanner = () => {
  consentBanner.hidden = true;
  consentSettingsButton.hidden = false;
  consentSettingsButton.focus();
};

consentBanner.querySelector('.consent-decline').addEventListener('click', () => {
  websiteAnalytics.deny();
  hideConsentBanner();
});

consentBanner.querySelector('.consent-accept').addEventListener('click', () => {
  websiteAnalytics.grant();
  hideConsentBanner();
});

consentSettingsButton.addEventListener('click', showConsentBanner);

if (websiteAnalytics.readConsent() === 'granted') {
  websiteAnalytics.loadTag();
} else if (websiteAnalytics.readConsent() === null) {
  showConsentBanner();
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
