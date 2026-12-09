import { webAuth } from './web-auth.js';
import { createEmailAccess } from './email-auth.js';
import { createGoogleAccess } from './google-auth.js';
import { createSignupOffer, mayOfferSignupSetup } from './signup-offer-view.js';
import { openSignupSheet } from './signup-sheet.js';
import { redirectAfterSignIn, showSignInNotice } from './signin-success.js';
import { leaveForFunnel } from './funnel-after-signup.js';
import { openFunnelLayer, wantsFunnelLayer } from './funnel-layer.js';
let stylesReady;
export function signupStyles() {
  if (stylesReady) return stylesReady;
  stylesReady = new Promise(resolve => {
    let css = document.querySelector('link[data-inline-signup]');
    if (css?.sheet) { resolve(); return; }
    if (!css) { css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/abo/signup-offer-view.css'; css.dataset.inlineSignup = '1'; }
    const ready = () => { clearTimeout(timer); resolve(); };
    const timer = setTimeout(ready, 2500);
    css.addEventListener('load', ready, { once: true }); css.addEventListener('error', ready, { once: true });
    if (!css.isConnected) document.head.append(css);
  });
  return stylesReady;
}
export async function mountInlineSignup(card, { bonus, en, onBegin, returnTo, purpose = 'intro', creditActive = false, signupCopy, sentEmail = '', asSheet = false, canPresent = () => true, onPresented = () => {}, returnFocus = null, stayAfterEmail = false }) {
  const config = window.DEMENZ_ABO_CONFIG;
  if (config?.signIn?.emailLink !== true) return;
  const [{ auth }] = await Promise.all([webAuth({ anonymous: false, now: true }), signupStyles()]);
  if (!card.isConnected) return;
  if (!canPresent({ auth })) { card.remove(); return; }
  // Recheck after lazy resources: stale status never creates a new-credit promise.
  creditActive = creditActive === true && card.dataset.signupCreditOffer === 'true';
  if (purpose === 'invitation' && auth.currentUser?.emailVerified) { card.remove(); return; }
  const entry = { uid: auth.currentUser?.uid || null, anonymous: auth.currentUser?.isAnonymous === true };
  const setupAllowed = access => mayOfferSignupSetup({ purpose, creditActive, entry, user: auth.currentUser, access });
  const email = createEmailAccess({ webAuth, config });
  const google = createGoogleAccess({ webAuth, config });
  const hasSituation = purpose !== 'account' && Boolean(card.closest('.translator-goal-answer, .translator-ai-goals'));
  let dismissed = false, exposureObserver, sheet, retryReturn;
  const dispose = () => { dismissed = true; exposureObserver?.disconnect(); view.disposeSignup?.(); window.removeEventListener('demenz-auth-changed', authChanged); };
  const confirmed = user => user?.uid && user.emailVerified === true && user.isAnonymous !== true && typeof user.email === 'string'
    ? { uid: user.uid, email: user.email, normalizedEmail: user.email.toLowerCase() } : null;
  const matches = (expected, currentAuth) => {
    const current = confirmed(currentAuth.currentUser);
    return Boolean(expected && current && expected.uid === current.uid && expected.normalizedEmail === current.normalizedEmail);
  };
  const finishSuccess = (expected, currentAuth, access) => {
    if (dismissed || !view.isConnected || !matches(expected, currentAuth)) return;
    const offerSetup = setupAllowed(access);
    if (hasSituation) window.DemenzKiFreigabe?.takePending();
    if (purpose === 'account') {
      if (redirectAfterSignIn({ target: returnTo, user: currentAuth.currentUser, offerSetup })) dispose();
      else {
        retryReturn = () => finishInPlace(expected, currentAuth);
        view.showSignupSuccess(expected.email);
        view.querySelector('.signup-state h3').textContent = en ? 'Your draft is preserved' : 'Deine Eingabe bleibt erhalten';
        view.querySelector('.signup-guidance').textContent = en ? 'Safe return is temporarily unavailable. Try returning again; your draft stays in this tab.' : 'Die sichere Rückkehr ist gerade nicht möglich. Versuche es erneut; deine Eingabe bleibt in diesem Tab erhalten.';
        view.querySelector('.signup-state button.primary').textContent = en ? 'Try returning again' : 'Rückkehr erneut versuchen';
      }
    } else {
      sheet?.close('success');
      showSignInNotice({ en, offerSetup });
    }
  };
  const finishInPlace = async (expected, currentAuth) => {
    if (dismissed || !view.isConnected || !matches(expected, currentAuth)) return;
    let access;
    try { access = await window.DemenzKiFreigabe?.refresh(); } catch { /* Actual sign-in is independent of optional status refresh. */ }
    if (dismissed || !view.isConnected || !matches(expected, currentAuth)) return;
    finishSuccess(expected, currentAuth, access);
  };
  const authChanged = async () => {
    const requested = view.requestedEmail?.(); if (!requested || dismissed) return;
    try {
      const latest = await webAuth({ anonymous: false, now: true });
      const expected = confirmed(latest.auth.currentUser);
      if (expected?.normalizedEmail === requested.toLowerCase()) await finishInPlace(expected, latest.auth);
    } catch { /* Keep the pending-email screen; never assert success without verified state. */ }
  };
  const expose = () => {
    exposureObserver?.disconnect();
    if (creditActive === true && purpose === 'intro' && view.isConnected && view.dataset.signupCopy) window.DemenzWebExperiments?.showSignupCopy(signupCopy);
  };
  const later = () => {
    if (purpose === 'account' && !asSheet) { dispose(); window.location.assign(returnTo); return; }
    sheet?.close('dismiss');
  };
  const view = createSignupOffer({ additionalAnswers: bonus, locale: en ? 'en' : 'de', googleAvailable: config.signIn?.google === true, purpose, creditActive,
    signupCopy: window.DemenzWebExperiments?.signupCopyVariant(signupCopy) || 'variant_1', presentation: purpose === 'account' && !asSheet ? 'inline' : 'sheet', returnToSituation: hasSituation,
    getRetryAt: () => (email.attempt()?.createdAt || 0) + 60000,
    onBegin() { expose(); onBegin?.(); },
    // stayAfterEmail (Schloss-Test auf /de/, 3. Dez 2026): Nach der E-Mail bleibt man bei der gesperrten Antwort, kein Sprung in den Fragebogen.
    async onEmail(address) { const begun = await email.begin({ email: address, returnTo, intent: 'signin' }); if (!stayAfterEmail) leaveForFunnel({ target: begun?.target || returnTo }); return { sent: true }; },
    async onGoogle() {
      const result = await google.begin();
      if (result?.signedIn === true) {
        const expected = confirmed(auth.currentUser);
        if (!matches(expected, auth)) return { signedIn: false };
        let access;
        try { access = await window.DemenzKiFreigabe?.refresh(); } catch { /* No new care request on sign-in. */ }
        if (dismissed || !view.isConnected || !matches(expected, auth)) return { signedIn: false };
        if (creditActive === true && purpose === 'intro') window.DemenzWebExperiments?.queueSignupCompletion();
        finishSuccess(expected, auth, access);
        return { ...result, email: expected.email, offerSetup: setupAllowed(access) };
      }
      return result;
    },
    onContinue() { if (purpose === 'account' && !asSheet) void retryReturn?.(); else if (purpose === 'account') void retryReturn?.(); else sheet?.close('continue'); },
    onLater: later
  });
  if (purpose !== 'account') {
    // Messen: welche Variante gezeigt wurde (nur mit Einwilligung, keine Nutzerdaten). Danach zählt der Funnel mit entry=layer bzw. anmeldung.
    try { window.DemenzConsent?.track?.('signup_variant_shown', { experiment_id: 'web-signup-funnel-layer-v1', variation_id: wantsFunnelLayer() ? 1 : 0 }); } catch { /* ohne Einwilligung nichts */ }
  }
  if (purpose === 'account' && !asSheet) card.replaceWith(view);
  else if (purpose !== 'account' && wantsFunnelLayer()) {
    // A/B-Variante: der Web-Funnel selbst kommt als Layer von unten, nicht die Anmeldung.
    const anchor = document.createElement('span'); anchor.hidden = true; card.replaceWith(anchor);
    openFunnelLayer({ returnFocus, onClose: () => { anchor.remove(); dispose(); } });
    return;
  } else {
    const anchor = document.createElement('span'); anchor.hidden = true; anchor.dataset.signupSheetAnchor = '';
    card.replaceWith(anchor); sheet = openSignupSheet(view, { anchor, en, onDismiss: dispose, returnFocus });
  }
  if (sheet) onPresented(sheet);
  if (sentEmail) view.showSignupSent(sentEmail);
  window.addEventListener('demenz-auth-changed', authChanged);
  if (creditActive === true && purpose === 'intro' && view.isConnected) {
    if (typeof IntersectionObserver === 'function') { exposureObserver = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) expose(); }); exposureObserver.observe(view); }
    else { const rect = view.getBoundingClientRect(); if (rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth) expose(); }
  }
}
