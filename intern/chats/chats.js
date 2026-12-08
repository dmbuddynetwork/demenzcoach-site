// Mitlese-Seite für Debbys WhatsApp-Chats. Daten kommen nur vom Server (/v1/whatsapp-inbox), mit der Anmeldung als Ausweis.
// Alle Texte aus den Chats gehen als textContent in die Seite, nie als HTML.
const config = window.DEMENZ_ABO_CONFIG || {};
const API = (window.WHATSAPP_INBOX_API || `${(config.signInMail?.endpoint || 'https://europe-west1-dementica-df17b.cloudfunctions.net/api/v1/web-auth/sign-in-email').replace(/\/v1\/.*$/u, '')}/v1/whatsapp-inbox`);
const MAIL_KEY = 'demenzcoach.inboxEmail.v1';
const POLL_MS = 10000;
const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; };

let auth, sdk, timer;
let chats = [];
let openID = '';
let openData = null;
let me = '';

const time = (msValue) => new Date(msValue).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const dayLabel = (msValue) => {
  const date = new Date(msValue); const today = new Date(); const yesterday = new Date(Date.now() - 86400000);
  if (date.toDateString() === today.toDateString()) return 'Heute';
  if (date.toDateString() === yesterday.toDateString()) return 'Gestern';
  return date.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' });
};
const when = (msValue) => new Date(msValue).toDateString() === new Date().toDateString() ? time(msValue) : `${dayLabel(msValue)}, ${time(msValue)}`;
const shortWhen = (msValue) => new Date(msValue).toDateString() === new Date().toDateString() ? time(msValue)
  : new Date(msValue).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
const chatName = (chat) => chat.name || `Person ${String(chat.id || '').slice(0, 4).toUpperCase()} (Name unbekannt)`;

function status(text) { const node = $('status'); node.hidden = !text; node.textContent = text || ''; }

async function loadAuth() {
  if (auth) return;
  if (!config.firebase?.apiKey) throw new Error('config');
  const [app, mod] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js')
  ]);
  sdk = mod;
  auth = sdk.getAuth(app.getApps().find((item) => item.options.projectId === config.firebase.projectId) || app.initializeApp(config.firebase));
  auth.languageCode = 'de';
  await auth.authStateReady();
}

function showLogin(note = '') {
  clearInterval(timer);
  $('inbox').hidden = true; $('who').hidden = true; $('logout').hidden = !auth?.currentUser || auth.currentUser.isAnonymous;
  $('login').hidden = false; status('');
  $('loginnote').textContent = note;
}

async function api(path, options = {}) {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) throw Object.assign(new Error('login'), { status: 401 });
  const response = await fetch(`${API}${path}`, {
    ...options, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
    headers: { Authorization: `Bearer ${await user.getIdToken()}`, ...(options.body ? { 'Content-Type': 'application/json' } : {}) }
  });
  let body = null; try { body = await response.json(); } catch { /* leer */ }
  if (!response.ok) throw Object.assign(new Error(body?.code || 'error'), { status: response.status, code: body?.code });
  return body;
}

function handleError(error) {
  if (error.status === 401) return showLogin('Bitte melde dich an.');
  if (error.status === 403 && error.code === 'not_allowed') return showLogin(`Die E-Mail ${auth.currentUser?.email || ''} hat keinen Zugang. Melde dich mit einer freigeschalteten E-Mail an.`);
  if (error.status === 503) return showLogin('Die Seite ist auf dem Server noch nicht freigeschaltet (Liste der E-Mails fehlt).');
  status('Keine Verbindung zum Server. Ich versuche es gleich noch einmal.');
}

// WhatsApp-Formatierung (*fett*, _kursiv_) wie im Chat, als Textknoten (nie HTML).
function formatted(text) {
  const nodes = [];
  const pattern = /(\*[^*\n]+\*|_[^_\n]+_)/gu;
  let last = 0;
  for (const match of String(text).matchAll(pattern)) {
    if (match.index > last) nodes.push(document.createTextNode(text.slice(last, match.index)));
    nodes.push(el(match[0][0] === '*' ? 'strong' : 'em', '', match[0].slice(1, -1)));
    last = match.index + match[0].length;
  }
  if (last < String(text).length) nodes.push(document.createTextNode(String(text).slice(last)));
  return nodes;
}

// ---------- Liste ----------

function renderList() {
  const list = $('chats'); list.replaceChildren();
  $('listhint').textContent = chats.length ? `${chats.length} Chats der letzten 30 Tage. Neue Nachrichten erscheinen von selbst.` : 'Noch keine Chats. Neue Nachrichten erscheinen hier von selbst.';
  chats.forEach((chat, index) => {
    const li = el('li');
    const button = el('button', 'item'); button.type = 'button';
    if (chat.id === openID) button.setAttribute('aria-current', 'true');
    const row = el('span', 'row');
    row.append(el('span', 'name', chatName(chat, index)), el('span', 'time', shortWhen(chat.lastAt)));
    button.append(row);
    const sub = [chat.relation, chat.living].filter(Boolean).join(' · ');
    if (sub) button.append(el('span', 'sub', sub));
    const prefix = chat.lastBy === 'debby' ? 'Debby: ' : chat.lastBy === 'human' ? 'Ihr: ' : '';
    button.append(el('span', 'last', prefix + chat.lastText));
    const badges = el('span');
    if (chat.paid) badges.append(el('span', 'badge paid', 'bezahlt'));
    else if (chat.freeUsed) badges.append(el('span', 'badge', `${chat.freeUsed} Gratis-Antworten diese Woche`));
    if (chat.pausedUntil) badges.append(el('span', 'badge pause', 'Debby pausiert'));
    if (chat.crisis) badges.append(el('span', 'badge crisis', 'Notfall-Thema'));
    if (badges.childNodes.length) button.append(badges);
    button.addEventListener('click', () => openChat(chat.id));
    li.append(button); list.append(li);
  });
}

async function refreshList() {
  const data = await api('/chats');
  me = data.me; chats = data.chats || [];
  $('who').textContent = `Angemeldet als ${me}`; $('who').hidden = false; $('logout').hidden = false;
  $('login').hidden = true; status(''); $('inbox').hidden = false;
  renderList();
  if (!openID && chats.length && window.matchMedia('(min-width: 900px)').matches) await openChat(chats[0].id, { quiet: true });
}

// ---------- Ein Chat ----------

function renderChat() {
  const chat = chats.find((item) => item.id === openID) || {};
  const index = chats.indexOf(chat);
  $('chatname').textContent = index >= 0 ? chatName(chat, index) : 'Chat';
  $('chatmeta').textContent = [chat.relation, chat.living, chat.paid ? 'bezahlt' : ''].filter(Boolean).join(' · ');
  const list = $('messages');
  const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  list.replaceChildren();
  let lastDay = '';
  for (const message of openData.messages) {
    const day = new Date(message.at).toDateString();
    if (day !== lastDay) { list.append(el('li', 'day', dayLabel(message.at))); lastDay = day; }
    const kind = message.dir === 'in' ? 'in' : message.by === 'human' ? 'human' : 'out';
    const item = el('li', `msg ${kind}`);
    item.append(...formatted(message.text));
    const who = message.dir === 'in' ? '' : message.by === 'human' ? `Mensch · gesendet von ${message.author || 'Team'} · ` : 'Debby (KI) · ';
    item.append(el('span', 'meta', who + time(message.at)));
    list.append(item);
  }
  const fresh = list.dataset.chat !== openID;
  if (nearBottom || fresh) list.scrollTop = list.scrollHeight;
  // Handy: der ganze Chat steht in der Seite, also die Seite nach unten (zur neuesten Nachricht und zum Antwortfeld).
  if (fresh && window.matchMedia('(max-width: 899px)').matches) requestAnimationFrame(() => $('chatpane').scrollIntoView({ block: 'end' }));
  list.dataset.chat = openID;

  const now = openData.now || Date.now();
  const paused = openData.pausedUntil > now;
  $('pause').textContent = paused ? 'Debby wieder antworten lassen' : 'Debby pausieren';
  $('pausebar').hidden = !paused;
  $('pausebar').textContent = paused ? `Debby pausiert bis ${when(openData.pausedUntil)}${openData.pausedBy ? ` (von ${openData.pausedBy})` : ''}. Neue Nachrichten beantwortet nur ihr.` : '';
  const open = openData.replyUntil > now;
  $('text').disabled = !open; $('send').disabled = !open;
  $('composenote').textContent = open
    ? `Antworten geht bis ${when(openData.replyUntil)}. Deine Nachricht beginnt mit „Deborah (persönlich):“. Danach pausiert Debby 6 Stunden in diesem Chat.`
    : 'Antworten geht nur bis 24 Stunden nach der letzten Nachricht der Person (Regel von WhatsApp). Schreibt sie wieder, geht es wieder.';
}

async function loadChat() {
  if (!openID) return;
  try { openData = await api(`/chats/${openID}`); renderChat(); }
  catch (error) {
    if (error.status === 404) { openID = ''; openData = null; $('chatpane').hidden = true; $('inbox').classList.remove('open'); renderList(); return; }
    throw error;
  }
}

async function openChat(id, { quiet = false } = {}) {
  if (openID !== id) { $('text').value = ''; hideConfirm(); $('senderror').textContent = ''; }
  openID = id; $('chatpane').hidden = false; $('inbox').classList.add('open');
  renderList();
  try { await loadChat(); } catch (error) { if (!quiet) handleError(error); }
}

// ---------- Senden und Pause ----------

function hideConfirm() { $('confirm').hidden = true; $('send').hidden = false; }

$('composer').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = $('text').value.trim();
  $('senderror').textContent = '';
  if (!text) { $('senderror').textContent = 'Bitte schreib zuerst eine Nachricht.'; return; }
  const index = chats.findIndex((item) => item.id === openID);
  $('confirmtext').textContent = `An ${index >= 0 ? chatName(chats[index], index) : 'diese Person'} senden? Sie sieht die Nachricht sofort in WhatsApp.`;
  $('confirm').hidden = false; $('send').hidden = true; $('confirmyes').focus();
});
$('confirmno').addEventListener('click', () => { hideConfirm(); $('text').focus(); });
$('confirmyes').addEventListener('click', async () => {
  const text = $('text').value.trim();
  $('confirmyes').disabled = true;
  try {
    await api(`/chats/${openID}/send`, { method: 'POST', body: JSON.stringify({ text }) });
    $('text').value = ''; hideConfirm();
    await loadChat(); await refreshList();
  } catch (error) {
    hideConfirm();
    const messages = { window_closed: 'Nicht gesendet: Das 24-Stunden-Fenster ist zu.', too_long: 'Nicht gesendet: höchstens 1.500 Zeichen.', empty: 'Bitte schreib zuerst eine Nachricht.', send_failed: 'Nicht gesendet: WhatsApp hat die Nachricht abgelehnt. Bitte später noch einmal.' };
    if (error.status === 401 || error.status === 403) handleError(error);
    else $('senderror').textContent = messages[error.code] || 'Nicht gesendet: keine Verbindung. Dein Text bleibt stehen.';
  } finally { $('confirmyes').disabled = false; }
});
$('pause').addEventListener('click', async () => {
  const on = !(openData?.pausedUntil > (openData?.now || Date.now()));
  $('pause').disabled = true;
  try { await api(`/chats/${openID}/pause`, { method: 'POST', body: JSON.stringify({ on }) }); await loadChat(); await refreshList(); }
  catch (error) { handleError(error); }
  finally { $('pause').disabled = false; }
});
$('back').addEventListener('click', () => { openID = ''; openData = null; $('chatpane').hidden = true; $('inbox').classList.remove('open'); renderList(); });

// ---------- Anmelden ----------

$('google').addEventListener('click', async () => {
  $('loginnote').textContent = '';
  try { await loadAuth(); await sdk.signInWithPopup(auth, new sdk.GoogleAuthProvider()); await start(); }
  catch (error) { $('loginnote').textContent = error?.code === 'auth/popup-closed-by-user' ? 'Anmeldung abgebrochen.' : 'Anmeldung mit Google ging nicht. Versuch den Link per E-Mail.'; }
});
$('mailform').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('mail').value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) { $('loginnote').textContent = 'Bitte gib eine gültige E-Mail ein.'; return; }
  $('mailbutton').disabled = true;
  try {
    await loadAuth();
    await sdk.sendSignInLinkToEmail(auth, email, { url: `${location.origin}/intern/chats/`, handleCodeInApp: true });
    try { localStorage.setItem(MAIL_KEY, email); } catch { /* dann fragt die Seite nach der E-Mail */ }
    $('loginnote').textContent = 'Link ist unterwegs. Öffne ihn in diesem Browser.';
  } catch { $('loginnote').textContent = 'Der Link konnte nicht verschickt werden. Bitte gleich noch einmal.'; }
  finally { $('mailbutton').disabled = false; }
});
$('logout').addEventListener('click', async () => { try { await sdk.signOut(auth); } catch { /* egal */ } openID = ''; chats = []; showLogin('Abgemeldet.'); });

async function finishEmailLink() {
  if (!sdk.isSignInWithEmailLink(auth, location.href)) return;
  let email = ''; try { email = localStorage.getItem(MAIL_KEY) || ''; } catch { /* leer */ }
  if (!email) { showLogin('Bitte gib deine E-Mail noch einmal ein und fordere einen neuen Link an (anderer Browser).'); history.replaceState(null, '', '/intern/chats/'); return; }
  try { await sdk.signInWithEmailLink(auth, email, location.href); try { localStorage.removeItem(MAIL_KEY); } catch { /* egal */ } }
  catch { $('loginnote').textContent = 'Der Link ist abgelaufen oder schon benutzt. Bitte einen neuen anfordern.'; }
  history.replaceState(null, '', '/intern/chats/');
}

async function tick() {
  if (document.hidden) return;
  try { await refreshList(); if (openID) await loadChat(); } catch (error) { handleError(error); }
}

async function start() {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) return showLogin();
  status('Lade Chats …');
  try { await refreshList(); } catch (error) { return handleError(error); }
  clearInterval(timer); timer = setInterval(tick, POLL_MS);
}

document.addEventListener('visibilitychange', () => { if (!document.hidden && auth?.currentUser && !auth.currentUser.isAnonymous) tick(); });

(async () => {
  try { await loadAuth(); await finishEmailLink(); await start(); }
  catch { status('Die Anmeldung konnte nicht geladen werden. Bitte Seite neu laden.'); }
})();
