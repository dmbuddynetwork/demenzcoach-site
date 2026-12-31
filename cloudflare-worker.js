import publicGeneratorRoutes from './content/generator-public-routes.json' with { type: 'json' };
import germanRoutes from './german-situation-routes.json' with { type: 'json' };

// This generated registry is emitted only after every selected view passed the compiler.
// The88-route source inventory alone must never enable an unbuilt public app alias.
export const generatorRouteTarget = (request, routes = publicGeneratorRoutes.routes) => {
  if (!['GET','HEAD'].includes(request.method)) return null;
  const url=new URL(request.url);
  const states=routes.flatMap(route=>[{route,path:route.path},...(route.goalPaths?Object.values(route.goalPaths).filter(path=>path!==route.path).map(path=>({route,path})).concat([{route,path:route.selectionPath}]):[])]);
  const state=states.find(item=>item.path===url.pathname);
  const homeLanguage=/^\/(de|en)\/(?:index\.html)?$/.exec(url.pathname)?.[1] || (/^\/de\/demenz-uebersetzer\/(?:index\.html)?$/.test(url.pathname)?'de':/^\/en\/dementia-translator\/(?:index\.html)?$/.test(url.pathname)?'en':null);
  const language=state?.route.language||homeLanguage;
  const linked=language&&routes.find(route=>route.language===language&&route.key===url.searchParams.get('situation'));
  if(linked){const goal=url.searchParams.get('ziel');const path=linked.goalPaths?(['jetzt','verstehen','tipps'].includes(goal)&&Object.hasOwn(linked.goalPaths,goal)?linked.goalPaths[goal]:linked.selectionPath):linked.path;return {redirect:new URL(path,url.origin).href};}
  return state?{assetPath:state.route.path,canonicalPath:state.route.path,selection:Boolean(state.route.selectionPath)&&state.path===state.route.selectionPath}:null;
};

const germanAliases = new Map(germanRoutes.pages.flatMap(page => page.aliases.map(alias => [alias, page.to])));
const germanHubQueries = new Set(['/', '/index.html', '/de/', '/de/index.html',
  '/demenz-uebersetzer', '/demenz-uebersetzer/', '/demenz-uebersetzer/index.html',
  '/de/demenz-uebersetzer/', '/de/demenz-uebersetzer/index.html']);
// Only existing goal/entry/campaign tokens survive these redirects; never free-text fields.
const safeGermanQuery = (input, target) => {
  const choices = germanRoutes.query.enums;
  const tokens = new Set(germanRoutes.query.tokenKeys);
  const tokenPattern = new RegExp(germanRoutes.query.tokenPattern, 'i');
  for (const [key, value] of input.searchParams) {
    const allowed = Object.hasOwn(choices, key) ? choices[key] : null;
    if (allowed?.includes(value) || (tokens.has(key) && tokenPattern.test(value))) {
      if (!target.searchParams.has(key)) target.searchParams.set(key, value);
    }
  }
};
// Bestätigungslink der E-Mail-Liste (Brevo-Formular „Demenz-Übersetzer (DE)“ leitet auf /demenz-uebersetzer/?bestaetigt):
// eigene Danke-Seite mit Eingabefeld statt der allgemeinen Übersetzer-Seite (Daniel, 28. Nov 2026).
export const listConfirmedTarget = request => {
  if (!['GET', 'HEAD'].includes(request.method)) return null;
  const input = new URL(request.url);
  return germanHubQueries.has(input.pathname) && input.searchParams.has('bestaetigt') ? new URL('/de/liste-danke/', input.origin).toString() : null;
};
export const germanSituationTarget = request => {
  if (!['GET', 'HEAD'].includes(request.method)) return null;
  const input = new URL(request.url);
  const key = input.searchParams.get('situation');
  const selected = germanHubQueries.has(input.pathname) && Object.hasOwn(germanRoutes.situations, key)
    ? germanRoutes.situations[key] : null;
  const canonicalIndex = germanRoutes.pages.find(page => page.to.endsWith('/') && '/' + page.target === input.pathname)?.to;
  const destination = selected || germanAliases.get(input.pathname) || canonicalIndex;
  if (!destination) return null;
  const target = new URL(destination, input.origin);
  safeGermanQuery(input, target);
  return target.toString();
};

// Statische Website: die 52 deutschen Inhaltsseiten erhalten /de/ laut explizitem Manifest.
// Alte Adressen leiten direkt zum kanonischen Ziel; andere .html-Adressen bleiben erhalten.
// Dateien liefert Cloudflare direkt aus (ohne diesen Code). Nur wenn keine Datei passt, läuft er:
// /ordner/ → /ordner/index.html, /ordner → 301 auf /ordner/, /seite → /seite.html, sonst 404.html.
// Ausnahme (run_worker_first in wrangler.jsonc): die alten Startseiten-Adressen / , /index.html
// und /index-xx.html leiten dauerhaft auf die Sprach-Adressen /de/ bzw. /xx/ um (Suchanfrage bleibt
// erhalten). Keine Sprachwahl per Accept-Language oder IP: jede alte Adresse hat genau ein Ziel.
// Nur Sprachen, deren alte Datei /index-xx.html wirklich existierte (Deutsch lag auf /index.html).
const LEGACY_HOME_LANGUAGES = new Set([
  'en', 'pl', 'ro', 'bg', 'hr', 'sk', 'hu', 'cs', 'uk', 'bs',
  'sr', 'lt', 'sl', 'lv', 'et', 'ru', 'tr', 'ar', 'fr', 'it', 'es',
  'pt', 'nl', 'el', 'sq', 'fa', 'th', 'da', 'fi', 'ga', 'mt', 'sv'
]);

export const legacyHomeTarget = (pathname) => {
  if (pathname === '/' || pathname === '/index.html') return '/de/';
  const match = /^\/index-([a-z]{2})\.html$/.exec(pathname);
  if (match && LEGACY_HOME_LANGUAGES.has(match[1])) return `/${match[1]}/`;
  return null;
};

// No identifier or cookie is created at the edge. A consented browser can retain
// its fixed arm; without that consent each new entry is randomized again.
export const tellerTarget = (request, random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) => {
  const input = new URL(request.url);
  const cookie = /(?:^|;\s*)dc_teller_v1=(website|funnel)(?:;|$)/.exec(request.headers.get('Cookie') || '');
  const arm = cookie?.[1] || (random() < 0.5 ? 'website' : 'funnel');
  const language = input.searchParams.get('lang');
  const home = language === 'de' || LEGACY_HOME_LANGUAGES.has(language) ? language : 'de';
  const target = new URL(arm === 'website' ? `/${home}/` : '/start/', input.origin);
  // Deliberately do not forward arbitrary queries, ad click IDs or input text.
  target.searchParams.set('teller', arm);
  return target.toString();
};

// Reel-Kurz-Links (Daniel, 28. Nov 2026, Lehre A der Diagnose: „jedes Reel verlinkt die Verkaufs-Startseite mit eigener Quelle“).
// /fb/<reel>, /ig/<reel>, /tt/<reel>, /yt/<reel> leiten sofort (302) auf /de/ mit fester Quelle je Plattform und dem Reel als
// utm_content. Ohne Reel-Namen (/fb, /fb/) gilt „bio“ (Link in der Bio). Neue Reels brauchen keinen neuen Code. Der Name wird
// auf a-z, 0-9 und - gekürzt; sonst wird nichts übernommen (kein Eingabetext, keine Klick-IDs). Kein Cookie, keine Kennung.
const REEL_PLATFORMS = Object.freeze({ fb: 'facebook', ig: 'instagram', tt: 'tiktok', yt: 'youtube' });
export const reelTarget = (request) => {
  if (!['GET', 'HEAD'].includes(request.method)) return null;
  const input = new URL(request.url);
  const match = /^\/(fb|ig|tt|yt)(?:\/([^/]*)\/?)?$/i.exec(input.pathname);
  if (!match) return null;
  const platform = match[1].toLowerCase();
  let name = '';
  try { name = decodeURIComponent(match[2] || ''); } catch { name = ''; }
  const reel = name.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'bio';
  const target = new URL('/de/', input.origin);
  target.searchParams.set('src', `${platform}reel`);
  target.searchParams.set('utm_source', REEL_PLATFORMS[platform]);
  target.searchParams.set('utm_medium', 'reel');
  target.searchParams.set('utm_campaign', 'reels');
  target.searchParams.set('utm_content', reel);
  return target.toString();
};

// iPhone direkt in den App Store (Daniel, 26. Dez 2026, Karte „Ja, Entwürfe für alles“: Reels, Website und Anzeigen auf den
// App Store ausrichten). Ein Link für alle Geräte: iPhone -> App Store, sonst die Verkaufs-Startseite wie bisher.
//   /fb/<reel>, /ig, /tt, /yt : Reels (alte Links gehen automatisch mit)
//   /app, /app/<name>         : Endkarte, Bio, Aushang
//   /ad/<name>                : Anzeigen
// Der Name steht im App Store als Kampagne (ct, höchstens 40 Zeichen). Vorschau-Roboter und Computer bekommen die Website.
// ?weg=web zeigt auch auf dem iPhone die Website. Kein Cookie, keine Kennung.
export const APP_STORE_URL = 'https://apps.apple.com/app/apple-store/id6790763941?pt=120702089&mt=8';
const APP_PREVIEW_BOTS = /bot\b|facebookexternalhit|facebookcatalog|Facebot|meta-externalagent|Slackbot|Embedly|SkypeUriPreview|Applebot|Googlebot/i;
export const appLinkTarget = (request) => {
  if (!['GET', 'HEAD'].includes(request.method)) return null;
  const input = new URL(request.url);
  const match = /^\/(fb|ig|tt|yt|app|ad)(?:\/([^/]*)\/?)?$/i.exec(input.pathname);
  if (!match) return null;
  const way = match[1].toLowerCase();
  let name = '';
  try { name = decodeURIComponent(match[2] || ''); } catch { name = ''; }
  const clean = name.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
  const agent = request.headers.get('User-Agent') || '';
  if (/iPhone|iPod/.test(agent) && !APP_PREVIEW_BOTS.test(agent) && input.searchParams.get('weg') !== 'web') {
    const store = new URL(APP_STORE_URL);
    store.searchParams.set('ct', `${way}-${clean || 'bio'}`.slice(0, 40));
    return store.toString();
  }
  if (way !== 'app' && way !== 'ad') return null; // Reels: weiter mit reelTarget
  const target = new URL('/de/', input.origin);
  target.searchParams.set('src', way === 'ad' ? 'fbads' : 'app');
  target.searchParams.set('utm_source', way === 'ad' ? 'facebook' : 'app');
  target.searchParams.set('utm_medium', way === 'ad' ? 'paid' : 'link');
  target.searchParams.set('utm_campaign', way === 'ad' ? 'anzeigen' : 'app_link');
  target.searchParams.set('utm_content', clean || 'bio');
  // Anzeigen: Angaben von Meta behalten, damit Kampagne und Klick auf der Website zugeordnet bleiben.
  if (way === 'ad') for (const key of ['utm_campaign', 'utm_content', 'utm_term', 'fbclid']) {
    const value = input.searchParams.get(key);
    if (value) target.searchParams.set(key, value.slice(0, 300));
  }
  return target.toString();
};

// Kurz-Adresse aus der Gratis-Liste zum Ausdrucken (Daniel, 3. Dez 2026): letzte PDF-Seite druckt groß „dementiacoachapp.com/liste“.
// /liste und /liste/ leiten sofort (302) auf /de/ mit Quelle „pdf“. Nichts aus der Anfrage wird übernommen.
export const listePdfTarget = (request) => {
  if (!['GET', 'HEAD'].includes(request.method)) return null;
  const input = new URL(request.url);
  if (!/^\/liste\/?$/i.test(input.pathname)) return null;
  const target = new URL('/de/', input.origin);
  target.searchParams.set('src', 'pdf');
  target.searchParams.set('utm_source', 'liste');
  target.searchParams.set('utm_medium', 'print');
  target.searchParams.set('utm_campaign', 'liste_pdf');
  return target.toString();
};

// Kurz-Link für Debbys Kaufseite (Daniel, 7. Dez 2026: kein Preis im Chat, Entscheidung auf der Paywall). /k/<Kauf-Kennung>
// liefert direkt die Kaufseite /whatsapp/kaufen/ aus (keine Umleitung: schneller, und WhatsApp zeigt die Vorschau-Karte der Seite).
// Die Seite liest die Kennung selbst aus der Adresse. /k/<Kennung>/jahr wählt das Jahr vor. Andere /k/-Adressen: 404.
// Seit 8. Dez 2026 schickt Debby /jetzt-freischalten/<Kennung> (Daniel: „der kauflink darf ruhig länger sein … jetzt-freischalten“).
// /k/ bleibt für ältere Links.
// /weiter = Kennung hatte schon ein Abo (der Bot verspricht dann keine Probezeit); die Seite ist dieselbe.
export const isWhatsappBuyPath = (pathname) => /^\/(?:k|jetzt-freischalten)(?:\/[A-Za-z0-9_-]{0,64})?(?:\/(?:quartal|jahr|weiter))?\/?$/.test(pathname);

// Einstiegsseite in den WhatsApp-Chat mit Debby (Daniel, 8. Dez 2026: „nenn die seite whatsapp … in der url“).
// /whatsapp/gruppe (Facebook-Gruppe) und /whatsapp/seite (Facebook-Seite) liefern direkt /whatsapp/index.html aus (keine
// Umleitung: Facebook liest die Vorschau-Karte dieser Adresse). Die Seite liest die Quelle selbst aus der Adresse.
export const isWhatsappEntryPath = (pathname) => /^\/whatsapp\/(?:gruppe|seite)\/?$/i.test(pathname);
// Daniel, 8. Dez 2026: „unser URL nennen und dann direkt WhatsApp öffnen“. Auf dem Handy leiten /whatsapp/gruppe und
// /whatsapp/seite sofort (302) auf wa.me mit „Hallo Debby“ weiter und zählen <weg>_direkt. Vorschau-Roboter (Facebook,
// WhatsApp usw.) und Computer bekommen die Seite (Vorschau-Karte, Hinweis auf WhatsApp Web). ?seite=1 zeigt die Seite immer.
export const WHATSAPP_DIRECT_URL = 'https://wa.me/4915204771388?text=Hallo%20Debby';
const PREVIEW_BOTS = /facebookexternalhit|facebookcatalog|Facebot|meta-externalagent|WhatsApp|Twitterbot|Slackbot|TelegramBot|LinkedInBot|Discordbot|Pinterest|Googlebot|bingbot|Applebot|Embedly|redditbot|SkypeUriPreview/i;
const PHONE = /iPhone|iPod|Android|Mobile|FBAN|FBAV|Instagram/i;
export const whatsappEntryAction = (request) => {
  const url = new URL(request.url);
  const way = /gruppe/i.test(url.pathname) ? 'fbg' : 'fbs';
  const agent = request.headers.get('User-Agent') || '';
  if (url.searchParams.get('seite') === '1' || PREVIEW_BOTS.test(agent) || !PHONE.test(agent) || request.method !== 'GET') return { page: true, way };
  const test = ['src', 'utm_source'].some((key) => String(url.searchParams.get(key) || '').trim().toLowerCase() === 'test');
  return { page: false, way, count: !test };
};
const COUNT_URL = 'https://europe-west1-dementica-df17b.cloudfunctions.net/api/v1/quiz-count';
const countStep = (step) => fetch(COUNT_URL, { method: 'POST', body: JSON.stringify({ step }),
  headers: { 'Content-Type': 'text/plain', Origin: 'https://dementiacoachapp.com' } }).catch(() => {});

// Verwaltung (/intern/…): nur mit Passwort. Das Passwort steht als Secret INTERN_PASSWORD im Cloudflare-Worker, nie im Repo.
// Fehlt das Secret oder ist es zu kurz, bleibt alles gesperrt (503), nie offen. Nur die Geräte-Markierung /intern/ ist frei,
// sie speichert nur ein Merkzeichen im eigenen Browser. Antworten werden nie zwischengespeichert und nie indexiert.
const INTERN_OPEN = new Set(['/intern/', '/intern/index.html']);
// Prüfung auf der bereinigten Adresse (Groß-/Kleinschreibung, doppelte Schrägstriche, %2F), damit keine Schreibweise das Tor umgeht.
const normalizePath = (pathname) => { let p = pathname; try { p = decodeURIComponent(p); } catch { /* unverändert prüfen */ } return p.replace(/\/{2,}/g, '/').toLowerCase(); };
export const isInternPath = (pathname) => { const p = normalizePath(pathname); return p === '/intern' || p.startsWith('/intern/'); };
const sha256 = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const sameBytes = (a, b) => { let diff = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] || 0) ^ (b[i] || 0); return diff === 0; };
export const internGate = async (request, env) => {
  const { pathname } = new URL(request.url);
  if (!isInternPath(pathname) || INTERN_OPEN.has(pathname)) return null;
  const headers = { 'Cache-Control': 'private, no-store, max-age=0', 'CDN-Cache-Control': 'no-store', 'Cloudflare-CDN-Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'Content-Type': 'text/plain;charset=utf-8' };
  const secret = String(env?.INTERN_PASSWORD || '');
  if (secret.length < 16) return new Response('Die Verwaltung ist noch nicht freigeschaltet.', { status: 503, headers });
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
  let user = '', password = '';
  const match = /^Basic ([A-Za-z0-9+/=]+)$/.exec(request.headers.get('Authorization') || '');
  if (match) {
    try {
      const decoded = new TextDecoder().decode(Uint8Array.from(atob(match[1]), (c) => c.charCodeAt(0)));
      const cut = decoded.indexOf(':'); user = decoded.slice(0, cut); password = decoded.slice(cut + 1);
    } catch { /* ungültig: bleibt leer */ }
  }
  const expectedUser = String(env?.INTERN_USER || 'team');
  const okUser = sameBytes(await sha256(user), await sha256(expectedUser));
  const okPassword = sameBytes(await sha256(password), await sha256(secret));
  if (match && okUser && okPassword) return null;
  return new Response('Anmeldung nötig.', { status: 401, headers: { ...headers, 'WWW-Authenticate': 'Basic realm="Demenz Coach intern", charset="UTF-8"' } });
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const blocked = await internGate(request, env);
    if (blocked) return blocked;
    if (isWhatsappBuyPath(url.pathname) && ['GET', 'HEAD'].includes(request.method)) {
      const page = await env.ASSETS.fetch(new URL('/whatsapp/kaufen/index.html', url.origin), request);
      const headers = new Headers(page.headers);
      headers.set('Cache-Control', 'public, max-age=300');
      headers.set('X-Robots-Tag', 'noindex');
      headers.set('Referrer-Policy', 'no-referrer');
      return new Response(page.body, { status: page.status, headers });
    }
    if (isWhatsappEntryPath(url.pathname) && ['GET', 'HEAD'].includes(request.method)) {
      const action = whatsappEntryAction(request);
      if (!action.page) {
        if (action.count) { const done = countStep(`${action.way}_direkt`); if (ctx?.waitUntil) ctx.waitUntil(done); }
        return new Response(null, { status: 302, headers: { Location: WHATSAPP_DIRECT_URL, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', Vary: 'User-Agent' } });
      }
      const page = await env.ASSETS.fetch(new URL('/whatsapp/index.html', url.origin), request);
      const headers = new Headers(page.headers);
      // Gleiche Adresse, je Gerät andere Antwort: nie gemeinsam zwischenspeichern.
      headers.set('Cache-Control', 'private, no-store');
      headers.set('Vary', 'User-Agent');
      headers.set('X-Robots-Tag', 'noindex');
      return new Response(page.body, { status: page.status, headers });
    }
    const reel = appLinkTarget(request) || reelTarget(request) || listePdfTarget(request);
    if (reel) {
      return new Response(null, { status: 302, headers: { Location: reel, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', Vary: 'User-Agent' } });
    }
    if (url.pathname === '/teller/liste.html') {
      return new Response(null, { status: 301, headers: { Location: 'https://dementiacoachapp.com/de/demenz-alltagstipps.html', 'Referrer-Policy': 'no-referrer' } });
    }
    if (['/teller', '/teller/', '/teller/index.html'].includes(url.pathname)) {
      const headers = {
        'Cache-Control': 'private, no-store, max-age=0',
        'CDN-Cache-Control': 'no-store',
        'Cloudflare-CDN-Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex',
        'Referrer-Policy': 'no-referrer'
      };
      if (!['GET', 'HEAD'].includes(request.method)) {
        return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
      }
      // Existing newsletter list links are content links, not ad experiment entries.
      // Match only the two verified template values; never infer from other mail/UTM text.
      const mailQuery = url.searchParams.getAll('q');
      if (mailQuery.length === 1 && ['mail_weiter', 'mail_willkommen'].includes(mailQuery[0])) {
        return new Response(null, { status: 302, headers: { ...headers, Location: 'https://dementiacoachapp.com/de/demenz-alltagstipps.html' } });
      }
      return new Response(null, { status: 302, headers: { ...headers, Location: tellerTarget(request) } });
    }
    const confirmed = listConfirmedTarget(request);
    if (confirmed) return new Response(null, { status: 302, headers: { Location: confirmed, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
    const asset = async (pathname) => {
      // Pfad direkt setzen statt neu auflösen: "//host/…" darf nie als fremde Adresse enden.
      const assetURL = new URL(url);
      assetURL.pathname = pathname;
      const response = await env.ASSETS.fetch(assetURL, request);
      // Auch ein bedingter Browser-Abruf (304) hat die Datei gefunden. Sonst würde ein
      // erneuter Besuch derselben Ordner-Seite fälschlich auf 404 fallen.
      return response.ok || response.status === 304 ? response : null;
    };
    if (request.method === 'GET' || request.method === 'HEAD') {
      const path = url.pathname;
      const generatorTarget=generatorRouteTarget(request);
      if(generatorTarget?.redirect)return new Response(null,{status:301,headers:{Location:generatorTarget.redirect,'Referrer-Policy':'no-referrer'}});
      if(generatorTarget?.assetPath){
        const assetURL=new URL(generatorTarget.assetPath,url.origin);
        const response=await env.ASSETS.fetch(assetURL,request);
        if(response.ok||response.status===304){
          // Goal states (/auswahl/, /verstehen/, /tipps/) serve the sentence page itself. Google picked some of
          // them as their own canonical (Search Console 20 Nov 2026), so they say noindex and only the sentence
          // page is indexed.
          if(url.pathname===generatorTarget.canonicalPath)return response;
          const headers=new Headers(response.headers);
          headers.set('X-Robots-Tag','noindex, follow');
          const served=new Response(response.body,{status:response.status,statusText:response.statusText,headers});
          if(response.status!==200||typeof HTMLRewriter==='undefined')return served;
          // Meta robots sagt dasselbe wie der Header (Search Console 8. Dez 2026: sonst widersprüchlich "index").
          const rewriter=new HTMLRewriter().on('meta[name="robots"]',{element(meta){meta.setAttribute('content','noindex, follow');}});
          // Zielauswahl (/auswahl/) ohne Flackern (Daniel, 26. Nov): die Antwort bleibt verdeckt, bis translator.js die Zielfrage zeigt.
          if(generatorTarget.selection)rewriter.on('body',{element(body){body.setAttribute('data-translator-pending-goal','');}});
          return rewriter.transform(served);
        }
        // A missing app asset fails closed; no language-home or arbitrary-path fallback.
        return new Response('Not found',{status:404,headers:{'Content-Type':'text/plain;charset=utf-8'}});
      }
      const germanTarget = germanSituationTarget(request);
      if (germanTarget) return new Response(null, { status: 301, headers: { Location: germanTarget, 'Referrer-Policy': 'no-referrer' } });
      const homeTarget = legacyHomeTarget(path);
      if (homeTarget) {
        url.pathname = homeTarget;
        return Response.redirect(url.toString(), 301);
      }
      // Worker-first legacy folders also contain unchanged scripts/images and noindex pages.
      const direct = await asset(path);
      if (direct) return direct;
      if (path.endsWith('/')) {
        const index = await asset(`${path}index.html`);
        if (index) return index;
      } else if (!/\.[a-z0-9]+$/i.test(path)) {
        if (await asset(`${path}/index.html`)) {
          url.pathname = `${path}/`;
          return Response.redirect(url.toString(), 301);
        }
        const page = await asset(`${path}.html`);
        if (page) return page;
      }
    }
    const notFound = await env.ASSETS.fetch(new URL('/404.html', url), request);
    return new Response(notFound.body, { status: 404, headers: notFound.headers });
  }
};
