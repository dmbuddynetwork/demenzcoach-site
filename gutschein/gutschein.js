// Gutschein einlösen (Daniel, 15. Dez 2026). Gast-Zugang reicht: webAuth meldet ohne Konto anonym an. Der Server
// (POST /gutschein) prüft den Code und gibt Zugang bis zum Enddatum; /entitlement zählt ihn danach wie ein Abo.
import { webAuth } from '/abo/web-auth.js';

const config = window.DEMENZ_ABO_CONFIG;
const $ = (id) => document.getElementById(id);
const form = $('gs-form');
const input = $('gs-code');
const error = $('gs-error');
const button = $('gs-submit');
const clean = (value) => String(value || '').normalize('NFKC').toUpperCase().replace(/[\s_-]+/gu, '');
const waLink = (code) => `https://wa.me/4915204771388?text=${encodeURIComponent(`Gutschein ${code}`.trim())}`;

const messages = {
  unknown: 'Diesen Code kennen wir nicht. Prüf bitte die Schreibweise.',
  expired: 'Dieser Gutschein gilt leider nicht mehr.',
  used_up: 'Dieser Gutschein gilt leider nicht mehr.',
  disabled: 'Gutscheine kann man gerade nicht einlösen. Bitte versuch es später noch einmal.',
  already: 'Diesen Gutschein hast du schon eingelöst. Jeder Gutschein geht nur einmal.',
  paid: 'Du hast schon vollen Zugang über dein Abo. Den Gutschein brauchst du nicht.',
  rate_limited: 'Das waren viele Versuche. Bitte versuch es in einer Stunde noch einmal.',
  empty: 'Bitte gib deinen Gutschein-Code ein.',
  failed: 'Das hat gerade nicht geklappt. Bitte versuch es gleich noch einmal.'
};

function showError(key) {
  error.textContent = messages[key] || messages.failed;
  error.hidden = false;
  input.setAttribute('aria-invalid', 'true');
  input.focus();
}

function showDone({ endsAtText, already, anonymous }) {
  $('gs-done-text').textContent = already
    ? `Diesen Gutschein hast du schon eingelöst. Dein Zugang gilt bis zum ${endsAtText}.`
    : `Bis zum ${endsAtText} kannst du so viele Fragen stellen, wie du willst.`;
  $('gs-keep').hidden = !anonymous;
  $('gs-form-card').hidden = true;
  $('gs-done').hidden = false;
  $('gs-done-title').focus();
  window.scrollTo({ top: 0 });
}

async function redeem(code) {
  const { auth } = await webAuth({ anonymous: true, now: true });
  const user = auth.currentUser;
  if (!user) throw new Error('no_user');
  const response = await fetch(`${config.endpoint}/gutschein`, {
    method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code })
  });
  if (response.status === 429) return { status: 'rate_limited' };
  if (!response.ok) return { status: 'failed' };
  return { ...(await response.json()), anonymous: user.isAnonymous === true };
}

input.addEventListener('input', () => {
  error.hidden = true;
  input.removeAttribute('aria-invalid');
  $('gs-wa').href = waLink(clean(input.value));
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const code = clean(input.value);
  if (!code) { showError('empty'); return; }
  button.disabled = true;
  button.textContent = 'Einen Moment …';
  try {
    const result = await redeem(code);
    if (result.status === 'ok' || (result.status === 'already' && result.endsAtText)) {
      showDone({ endsAtText: result.endsAtText, already: result.status === 'already', anonymous: result.anonymous });
    } else {
      showError(result.status);
    }
  } catch {
    showError('failed');
  } finally {
    button.disabled = false;
    button.textContent = 'Gutschein einlösen';
  }
});

const fromLink = clean(new URLSearchParams(location.search).get('code'));
if (/^[A-Z0-9]{4,24}$/u.test(fromLink)) { input.value = fromLink; $('gs-wa').href = waLink(fromLink); }
