// Optional metadata only. No URLs, emails, care input, answers or billing authority.
const controllers = new WeakMap();
const epochKey = 'demenzcoach.accountInsightsConsentEpoch.v1';
export function sourceCategory(location, referrer = '') {
  try {
    const query = new URL(location.href).searchParams;
    const medium = (query.get('utm_medium') || '').toLowerCase();
    const src = (query.get('src') || '').toLowerCase();
    if (['cpc', 'ppc', 'paid', 'paid_social'].includes(medium)) return 'paid';
    if (medium === 'email' || ['mail_willkommen', 'mail_weiter'].includes(src)) return 'newsletter';
    if (medium === 'social') return 'social';
    if (!referrer) return 'direct';
    const ref = new URL(referrer);
    if (ref.origin === location.origin) return 'unknown';
    if (/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com)$/u.test(ref.hostname)) return 'search';
    if (/(^|\.)(facebook\.com|instagram\.com|tiktok\.com|linkedin\.com)$/u.test(ref.hostname)) return 'social';
    return 'referral';
  } catch { return 'unknown'; }
}

export function startAccountInsights({ host, auth, sdk, endpoint }) {
  if (!/^https:\/\/europe-west1-dementica-df17b\.cloudfunctions\.net\/accountInsights$/u.test(endpoint || '')) return;
  if (controllers.has(auth)) return controllers.get(auth);
  const environment = ['dementiacoachapp.com', 'www.dementiacoachapp.com', 'dmbuddynetwork.github.io'].includes(host.location.hostname) ? 'production' : 'debug';
  let epoch = 0, enabled = false;
  const sent = new Map(), inFlight = new Set();
  const read = key => { try { return host.localStorage.getItem(key); } catch { return null; } };
  const consent = () => (host.DemenzConsent?.statistics?.() ?? read('demenzcoach.analyticsConsent.v1') === 'granted')
    && read('demenzcoach.accountAnalyticsConsent.v1') === 'granted';
  let source = sourceCategory(host.location, host.document?.referrer);
  const sourceKey = 'demenzcoach.accountInsightsSource.v1';
  const sourceValues = ['direct', 'search', 'newsletter', 'social', 'paid', 'referral', 'unknown'];
  async function send(event, capturedEpoch = epoch) {
    const user = auth.currentUser;
    if (!user || user.isAnonymous || !capturedEpoch || (event && !consent())) return;
    const key = `${user.uid}:${event || 'withdraw'}:${capturedEpoch}`;
    if (inFlight.has(key) || (event && Date.now() - (sent.get(key) || 0) < 300000)) return;
    inFlight.add(key);
    try {
      const token = await user.getIdToken();
      if (auth.currentUser?.uid !== user.uid || (event && (!consent() || epoch !== capturedEpoch))) return;
      const response = await host.fetch(endpoint, { method: event ? 'POST' : 'DELETE', credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ platform: 'web', environment, consentEpoch: capturedEpoch, ...(event ? { event, source, consent: true } : {}) }) });
      if (response.status === 204 && event) sent.set(key, Date.now());
    } catch { /* Analytics must never break authentication or answers. */ }
    finally { inFlight.delete(key); }
  }
  function sync() {
    const granted = consent();
    if (granted && !enabled) {
      epoch = Math.max(Date.now(), Number(read(epochKey)) + 1 || 1);
      try { host.localStorage.setItem(epochKey, String(epoch)); } catch {}
      try {
        const saved = host.sessionStorage?.getItem(sourceKey);
        if (sourceValues.includes(saved)) source = saved;
        else host.sessionStorage?.setItem(sourceKey, source);
      } catch {}
      sent.clear();
    } else if (!granted && enabled) {
      void send(null, epoch);
      try { host.sessionStorage?.removeItem(sourceKey); } catch {}
      sent.clear();
    }
    enabled = granted;
    if (enabled) {
      void send('seen');
      if (['/abo/', '/abo/index.html'].includes(host.location.pathname)) void send('paywall');
    }
  }
  host.addEventListener('demenz-analytics-consent-changed', sync);
  host.addEventListener('storage', event => { if (!event.key || event.key === 'demenzcoach.analyticsConsent.v1') sync(); });
  host.addEventListener('demenz-account-registered', () => { if (consent()) void send('registered'); });
  host.addEventListener('demenz-account-milestone', event => {
    if (['success', 'paywall'].includes(event.detail) && consent()) void send(event.detail);
  });
  sdk.onIdTokenChanged(auth, sync);
  sync();
  const controller = { sync };
  controllers.set(auth, controller);
  return controller;
}
