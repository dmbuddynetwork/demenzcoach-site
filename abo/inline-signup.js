import { webAuth } from './web-auth.js';
import { createEmailAccess } from './email-auth.js';
import { createGoogleAccess } from './google-auth.js';
import { createSignupOffer } from './signup-offer-view.js';
export function mountInlineSignup(card, { bonus, en, onBegin, returnTo, purpose = 'intro' }) {
  const config = window.DEMENZ_ABO_CONFIG;
  if (config?.signIn?.emailLink !== true) return;
  if (!document.querySelector('link[data-inline-signup]')) {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/abo/signup-offer-view.css'; css.dataset.inlineSignup = '1'; document.head.append(css);
  }
  const email = createEmailAccess({ webAuth, config });
  const google = createGoogleAccess({ webAuth, config });
  const view = createSignupOffer({ additionalAnswers: bonus, locale: en ? 'en' : 'de', googleAvailable: config.signIn?.google === true, purpose,
    onBegin,
    async onEmail(address) { await email.begin({ email: address, returnTo, intent: 'signin' }); return { sent: true }; },
    async onGoogle() { const result = await google.begin(); window.location.assign(returnTo); return result; },
    onLater() { card.remove(); document.querySelector('#translator-input')?.focus(); }
  });
  card.replaceWith(view);
}
