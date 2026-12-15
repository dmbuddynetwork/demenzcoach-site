// Functional account access only; never uploads answers or enrolls a newsletter.
let context, anonymousSignIn;
// SEO-Technik PR C (9. Dez 2026): Auf Inhaltsseiten lädt Firebase (~150 KB) nicht mehr sofort beim Öffnen, sondern
// beim ersten Antippen/Tippen oder spätestens 3 Sekunden nach dem Laden. So kommt das Hauptbild schneller.
// Sofort wie bisher: Kasse/Konto/Kauf-Seiten und alle, die Firebase schon einmal geladen haben (Wiederkehrer, Mitglieder).
const IMMEDIATE = /^\/(abo|start|intern|k|whatsapp|hilfe|chat|gutschein)(\/|$)/;
let gate, openGate = () => {};
function firebaseGate() {
  gate ||= new Promise((resolve) => {
    const doc = globalThis.window?.document;
    if (!doc || !window.addEventListener || IMMEDIATE.test(window.location?.pathname || '')) { resolve(); return; }
    let done = false;
    const open = () => {
      if (done) return; done = true; openGate = () => {};
      for (const type of events) window.removeEventListener(type, open, true);
      resolve();
    };
    const events = ['pointerdown', 'keydown', 'touchstart', 'focusin'];
    openGate = open;
    for (const type of events) window.addEventListener(type, open, { capture: true, passive: true });
    const later = () => window.setTimeout(open, 3000);
    if (doc.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
    // Wer Firebase schon einmal geladen hat (angemeldet oder anonym), bekommt es sofort: Mitgliedschaft wird gleich erkannt.
    Promise.resolve(window.indexedDB?.databases?.())
      .then((list) => { if (!Array.isArray(list) || list.some((db) => db?.name === 'firebaseLocalStorageDb')) open(); })
      .catch(open);
  });
  return gate;
}
firebaseGate(); // Hört ab dem Laden dieses Moduls auf das erste Antippen.
// now: true = die Person hat gerade etwas getan (Frage, Ziel, Anmelden) -> Firebase sofort laden.
export async function webAuth({ anonymous = true, now = false } = {}) {
  if (now || anonymous) openGate();
  context ||= (async () => {
    await firebaseGate();
    const config = window.DEMENZ_ABO_CONFIG;
    if (!config?.firebase?.apiKey) throw new Error('account_unavailable');
    const [app, sdk] = await Promise.all([
      import('https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js')
    ]);
    const auth = sdk.getAuth(app.getApps().find((value) => value.options.projectId === config.firebase.projectId) || app.initializeApp(config.firebase));
    await auth.authStateReady();
    // A successful same-account reauthentication changes lastSignInTime too.
    // Ordinary token refreshes must not look like a newly completed sign-in.
    const identity = user => `${user?.uid || ''}:${user?.isAnonymous}:${user?.emailVerified}:${user?.metadata?.lastSignInTime || ''}`;
    let signature = identity(auth.currentUser);
    sdk.onIdTokenChanged(auth, (user) => {
      const next = identity(user);
      if (next !== signature) { signature = next; window.dispatchEvent(new Event('demenz-auth-changed')); }
    });
    return { sdk, auth };
  })().catch((error) => { context = null; throw error; });
  const value = await context;
  if (anonymous && !value.auth.currentUser) {
    anonymousSignIn ||= value.sdk.signInAnonymously(value.auth).finally(() => { anonymousSignIn = null; });
    await anonymousSignIn;
  }
  return value;
}
