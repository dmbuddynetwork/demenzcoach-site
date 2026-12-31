// Tests für cloudflare-worker.js: alte Startseiten-Adressen → 301 auf /de/ bzw. /xx/,
// Ordner-Startseiten, echte 404 und Suchanfragen-Erhalt. Ausführen: node --test scripts/test-worker-routing.mjs
// Hinweis: In Produktion liefert Cloudflare vorhandene Dateien direkt aus; der Worker läuft nur für
// Adressen ohne passende Datei sowie für die run_worker_first-Adressen aus wrangler.jsonc.
import test from "node:test";
import assert from "node:assert/strict";
import worker, { legacyHomeTarget } from "../cloudflare-worker.js";

// Dateien, die es im Repo wirklich gibt (Ausschnitt), als Attrappe für env.ASSETS.
const assetPaths = new Set([
  "/de/index.html",
  "/de/app/index.html",
  "/en/index.html",
  "/fr/index.html",
  "/sv/index.html",
  "/index.html",
  "/index-en.html",
  "/datenschutz.html",
  "/abo/kuendigen.html",
  "/demenz-uebersetzer/index.html",
  "/intern/index.html",
  "/intern/kampagnen/index.html",
  "/intern/kampagnen/kampagnen.json",
  "/404.html",
  "/whatsapp/kaufen/index.html",
  "/whatsapp/index.html"
]);

const env = {
  ASSETS: {
    fetch: async (url) => {
      const { pathname } = new URL(url);
      return assetPaths.has(pathname)
        ? new Response(`asset:${pathname}`, { status: 200 })
        : new Response("not found", { status: 404 });
    }
  }
};

const request = (path, method = "GET") =>
  worker.fetch(new Request(`https://dementiacoachapp.com${path}`, { method }), env);

const assertRedirect = async (path, target, method = "GET") => {
  const response = await request(path, method);
  assert.equal(response.status, 301, `${method} ${path} should be 301`);
  assert.equal(response.headers.get("location"), `https://dementiacoachapp.com${target}`, `${method} ${path} → ${target}`);
};

test("root redirects permanently to the German home", async () => {
  await assertRedirect("/", "/de/");
  await assertRedirect("/index.html", "/de/");
});

test("legacy localized homes redirect to their language URL", async () => {
  await assertRedirect("/index-en.html", "/en/");
  await assertRedirect("/index-fr.html", "/fr/");
  await assertRedirect("/index-sv.html", "/sv/");
});

test("redirects preserve the query string", async () => {
  await assertRedirect("/?utm_source=x", "/de/?utm_source=x");
  await assertRedirect("/index-en.html?a=1&b=2", "/en/?a=1&b=2");
});

test("HEAD requests redirect like GET", async () => {
  await assertRedirect("/", "/de/", "HEAD");
  await assertRedirect("/index-en.html", "/en/", "HEAD");
});

test("unknown legacy home language is a real 404", async () => {
  assert.equal(legacyHomeTarget("/index-zz.html"), null);
  const response = await request("/index-zz.html");
  assert.equal(response.status, 404);
});

test("language homes serve their directory index without redirect loops", async () => {
  for (const path of ["/de/", "/en/", "/fr/", "/de/app/"]) {
    const response = await request(path);
    assert.equal(response.status, 200, `${path} should serve content`);
    assert.equal(await response.text(), `asset:${path}index.html`);
  }
});

test("directory URLs without slash still get the canonical slash redirect", async () => {
  await assertRedirect("/de", "/de/");
  await assertRedirect("/en", "/en/");
});

test("conditional directory requests retain the asset's 304 instead of becoming 404", async () => {
  const cachedEnv = { ASSETS: { fetch: async () => new Response(null, {
    status: 304, headers: { etag: '"cached-page"' }
  }) } };
  const response = await worker.fetch(new Request('https://dementiacoachapp.com/fr/', {
    headers: { 'if-none-match': '"cached-page"' }
  }), cachedEnv);
  assert.equal(response.status, 304);
  assert.equal(response.headers.get('etag'), '"cached-page"');
});

test("worker 404 keeps real status and does not invent redirects", async () => {
  for (const path of ["/zz/", "/nicht-da", "//evil.com/", "/index-de.html"]) {
    const response = await request(path);
    assert.equal(response.status, 404, `${path} should be 404`);
  }
});

test("non-GET methods are not redirected", async () => {
  const response = await request("/", "POST");
  assert.equal(response.status, 404);
});

test("redirect targets are fixed internal paths only", () => {
  assert.equal(legacyHomeTarget("/index-en.html"), "/en/");
  assert.equal(legacyHomeTarget("/index-EN.html"), null);
  assert.equal(legacyHomeTarget("/index-abc.html"), null);
  assert.equal(legacyHomeTarget("//evil.com/"), null);
  assert.equal(legacyHomeTarget("/de/"), null);
  assert.equal(legacyHomeTarget("/de/index.html"), null);
});

// Migration contracts use the explicit original-content digest, not a copy of rewritten output.
const { default: germanRoutes } = await import('../german-situation-routes.json', { with: { type: 'json' } });
const { germanSituationTarget } = await import('../cloudflare-worker.js');
const fs = await import('node:fs');
const { createHash } = await import('node:crypto');
const siteRoot = new URL('../', import.meta.url);
const siteRead = file => fs.readFileSync(new URL(file, siteRoot), 'utf8');
const compiledRoutes=JSON.parse(siteRead('content/generator-public-routes.json')).routes;
const sourceRoutes=JSON.parse(siteRead('content/generator-route-manifest.json')).routes;
const compiledRoute=pathname=>compiledRoutes.find(route=>route.path===pathname);
function assertSharedHome(html,language){
  const home=siteRead(language+'/index.html');
  const data=value=>JSON.parse(value.match(/<script type="application\/json" id="translator-data">([\s\S]*?)<\/script>/)[1]);
  for(const field of ['entries','feelings','safetySignals','generatorRoutes']){const normalized=structuredClone(data(html)[field]);if(field==='entries')for(const entry of normalized){const reference=data(home).entries.find(item=>item.key===entry.key);for(const key of ['href','trainer']){if(Object.hasOwn(reference,key))entry[key]=reference[key];else delete entry[key];}}assert.deepEqual(normalized,data(home)[field]);}assert.equal(data(html).generatorRoutes.length,44);
  assert.equal((html.match(/id="translator-form"/g)||[]).length,1);
  for(const script of ['translator.js','web-experiments.js'])assert.ok(html.includes(script));
}
function assertMigratedView(html,route){
  const original=sourceRoutes.find(item=>item.language===route.language&&item.key===route.key);
  assert.ok(original?.legacySourceSHA256,'mapped legacy route retains its source fingerprint');
  const entry=JSON.parse(siteRead(`content/ready-situations.${route.language}.json`)).find(item=>item.key===route.key);
  assert.equal(entry.page.legacySourceSHA256,original.legacySourceSHA256);
  assert.equal(entry.page.path,route.path);assert.equal(entry.page.alternatePath,route.alternatePath);
  let inertView=entry.view.html.replace(/<form class="translator-signup-form" novalidate="">[\s\S]*?<\/form>/g,form=>form.replace('<form ','<form inert ').replace(/<(input|button|select|textarea)\b([^>]*)>/g,(_m,tag,attrs)=>`<${tag}${attrs} disabled>`));
  inertView=inertView.replace(/\b(href|src|action)="([^"#][^"]*)"/g,(m,key,value)=>{if(/^(?:\/|[a-z]+:)/i.test(value))return m;const url=new URL(value,'https://dementiacoachapp.com/'+route.language+'/');return `${key}="${url.pathname+url.search+url.hash}"`;});
  assert.ok(html.includes(inertView),'mapped asset contains the exact actual-app view with only required inert signup controls');
  assert.equal((html.match(/id="translator-form"/g)||[]).length,1);
  assert.ok(html.includes(`data-translator-initial-situation="${route.key}"`));
}

const visibleText = html => html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)[1]
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const physical = pathname => pathname.endsWith('/') ? pathname.slice(1) + 'index.html' : pathname.slice(1);
const diskEnv = { ASSETS: { fetch: async (input, request) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input);
  const file = physical(decodeURIComponent(url.pathname));
  if (file.includes('..') || !fs.existsSync(new URL(file, siteRoot)) || !fs.statSync(new URL(file, siteRoot)).isFile()) return new Response('', { status: 404 });
  return new Response(request?.method === 'HEAD' ? null : siteRead(file), { headers: { 'Content-Type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/plain' } });
} } };
const diskRequest = (pathname, method = 'GET') => worker.fetch(new Request('https://dementiacoachapp.com' + pathname, { method }), diskEnv);

test('52 German pages retain unmapped source copy or exact migrated app view and one indexable canonical', async () => {
  assert.equal(germanRoutes.pages.length, 52);
  assert.equal(new Set(germanRoutes.pages.map(p => p.to)).size, 52);
  const sitemap = siteRead('sitemap.xml');
  for (const page of germanRoutes.pages) {
    const html = siteRead(page.target);
    const route=compiledRoute(page.to);
    if(route)assertMigratedView(html,route);
    else if(page.target==='de/demenz-uebersetzer/index.html')assertSharedHome(html,'de');
    else assert.equal(createHash('sha256').update(visibleText(html)).digest('hex'), page.visibleTextSha256, page.target + ': original visible text');
    assert.match(html, /<html lang="de"/);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, page.target);
    assert.ok(html.includes('<link rel="canonical" href="https://dementiacoachapp.com' + page.to + '">'), page.target);
    assert.ok(!/<meta name="robots" content="[^"]*noindex/.test(html), page.target);
    assert.equal((sitemap.match(new RegExp('<loc>https://dementiacoachapp\\.com' + page.to.replaceAll('.', '\\.') + '</loc>', 'g')) || []).length, 1);
    assert.ok(!sitemap.includes('<loc>https://dementiacoachapp.com' + page.from + '</loc>'));
    assert.equal((await diskRequest(page.to)).status, 200, page.to);
  }
});

test('all legacy German aliases redirect once to a real page for GET and HEAD', async () => {
  const wrangler = siteRead('wrangler.jsonc');
  const patterns = [...wrangler.matchAll(/"([^"]+)"/g)].map(m => m[1]);
  for (const page of germanRoutes.pages) for (const alias of page.aliases) {
    assert.ok(patterns.some(p => p.endsWith('*') ? alias.startsWith(p.slice(0, -1)) : alias === p), 'Worker-first covers ' + alias);
    for (const method of ['GET', 'HEAD']) {
      const response = await diskRequest(alias, method);
      assert.equal(response.status, 301, alias);
      assert.equal(response.headers.get('location'), 'https://dementiacoachapp.com' + page.to, alias);
      assert.equal((await diskRequest(page.to, method)).status, 200, 'no redirect chain: ' + alias);
    }
  }
});

test('all 45 old situation queries use the existing fachlich chosen link and discard text fields', async () => {
  assert.equal(Object.keys(germanRoutes.situations).length, 45);
  assert.equal(germanRoutes.situations.nachhause, '/de/ratgeber/demenz-nach-hause-was-sagen.html');
  assert.equal(germanRoutes.situations.umziehen, '/de/demenz-uebersetzer/ich-ziehe-mich-nicht-um.html');
  for (const [key, target] of Object.entries(germanRoutes.situations)) {
    const response = await diskRequest('/de/?situation=' + key + '&ziel=jetzt&teller=website&utm_source=test&text=PRIVATE&prompt=PRIVATE&__proto__=bad');
    const location = new URL(response.headers.get('location'));
    assert.equal(response.status, 301);
    assert.equal(location.pathname, target.split('#')[0]);
    assert.equal(location.search, compiledRoute(location.pathname)?'':'?ziel=jetzt&teller=website&utm_source=test');
    assert.ok(!location.href.includes('PRIVATE'));
    assert.equal((await diskRequest(location.pathname + location.search)).status, 200, key);
  }
  assert.equal(germanSituationTarget(new Request('https://dementiacoachapp.com/de/?situation=unknown')), null);
  assert.equal(germanSituationTarget(new Request('https://dementiacoachapp.com/en/?situation=umziehen')), null);
  assert.equal(germanSituationTarget(new Request('https://dementiacoachapp.com/de/?situation=umziehen', { method: 'POST' })), null);
});

test('moved pages resolve their local resources and retain the existing privacy fragment', async () => {
  let assets = 0;
  for (const page of germanRoutes.pages) {
    const html = siteRead(page.target);
    for (const tag of html.matchAll(/<(?:script|img|link)\b[^>]*>/gi)) {
      for (const attr of tag[0].matchAll(/\b(?:src|href)=["']([^"']+)["']/g)) {
        const url = new URL(attr[1].replaceAll('&amp;', '&'), 'https://dementiacoachapp.com' + page.to);
        if (url.origin !== 'https://dementiacoachapp.com') continue;
        const file = physical(url.pathname);
        assert.ok(fs.existsSync(new URL(file, siteRoot)), page.to + ': ' + attr[1]);
        assets++;
      }
    }
  }
  assert.ok(assets > 300);
  assert.ok(siteRead('datenschutz.html').includes('id="ki-uebersetzer"'));
});

test('reciprocal language metadata uses direct canonicals; unmapped English bytes and mapped actual views are preserved', () => {
  assert.equal(germanRoutes.hreflangSources.length, 46);
  for (const item of germanRoutes.hreflangSources) {
    const html = siteRead(item.file);
    const normalized = html.replace(/<link\b[^>]*rel="alternate"[^>]*>/g, tag =>
      /hreflang="(?:de|x-default)"/.test(tag) ? tag.replace(/href="[^"]+"/, 'href="__GERMAN_CANONICAL__"') : tag);
    const route=compiledRoute('/'+item.file);
    if(route)assertMigratedView(html,route);
    else if(item.file==='en/dementia-translator/index.html')assertSharedHome(html,'en');
    else if(item.file==='guides/dementia-wants-to-go-home.html')assert.equal(createHash('sha256').update(html).digest('hex'),'23c49fa601105cdc9acd6ff4b065e125dea1db3e1e9950120a9e4ac4e35f520d');
    else assert.equal(createHash('sha256').update(normalized).digest('hex'), item.unchangedExceptAlternateHrefsSha256, item.file + ': no other byte changed');
    for (const tag of html.matchAll(/<link\b[^>]*rel="alternate"[^>]*>/g)) {
      if (!/hreflang="(?:de|x-default)"/.test(tag[0])) continue;
      const target = /href="([^"]+)"/.exec(tag[0])[1];
      const url = new URL(target);
      if(item.file==='guides/dementia-wants-to-go-home.html'){assert.equal(url.pathname,'/guides/dementia-wants-to-go-home.html');assert.ok(!html.includes('hreflang="de"'));continue;}
      assert.ok(url.pathname.startsWith('/de/'), item.file);
      const germanHTML = siteRead(physical(url.pathname));
      assert.ok(germanHTML.includes('<link rel="canonical" href="' + target + '">'), 'direct canonical target');
    }
  }
});

// Verwaltung (/intern/…) nur mit Passwort; ohne Secret immer gesperrt; Geräte-Markierung /intern/ frei.
const gated = (path, { secret, auth, method = "GET" } = {}) => worker.fetch(
  new Request(`https://dementiacoachapp.com${path}`, { method, headers: auth ? { Authorization: auth } : {} }),
  { ...env, ...(secret ? { INTERN_PASSWORD: secret } : {}) });
const basic = (user, password) => "Basic " + Buffer.from(`${user}:${password}`).toString("base64");
const SECRET = "ein-langes-geheimes-passwort";
test("Verwaltung ohne Secret: gesperrt (503), nie offen", async () => {
  for (const p of ["/intern/kampagnen/", "/intern/kampagnen/kampagnen.json", "/intern/kampagnen/index.html"]) {
    const r = await gated(p); assert.equal(r.status, 503, p); assert.match(r.headers.get("Cache-Control"), /no-store/); assert.match(r.headers.get("X-Robots-Tag"), /noindex/);
    assert.ok(!(await r.text()).includes("asset:"));
  }
  assert.equal((await gated("/intern/kampagnen/", { secret: "zu-kurz", auth: basic("team", "zu-kurz") })).status, 503, "zu kurzes Secret zählt als nicht gesetzt");
});
test("Verwaltung mit Secret: ohne oder mit falschen Zugangsdaten 401", async () => {
  for (const auth of [undefined, "Basic", "Bearer abc", basic("team", "falsch"), basic("admin", SECRET), basic("", ""), basic("team", SECRET + "x"), "Basic %%%"]) {
    const r = await gated("/intern/kampagnen/kampagnen.json", { secret: SECRET, auth }); assert.equal(r.status, 401, String(auth));
    assert.match(r.headers.get("WWW-Authenticate"), /^Basic realm=/); assert.ok(!(await r.text()).includes("asset:"));
  }
});
test("Verwaltung mit richtigen Zugangsdaten: Datei wird ausgeliefert, auch mit Umlaut-Passwort", async () => {
  const r = await gated("/intern/kampagnen/", { secret: SECRET, auth: basic("team", SECRET) }); assert.equal(r.status, 200); assert.equal(await r.text(), "asset:/intern/kampagnen/index.html");
  const j = await gated("/intern/kampagnen/kampagnen.json", { secret: SECRET, auth: basic("team", SECRET) }); assert.equal(j.status, 200);
  const umlaut = "geheimes-Passwort-Ünicode-123"; assert.equal((await gated("/intern/kampagnen/", { secret: umlaut, auth: basic("team", umlaut) })).status, 200);
});
test("Verwaltung: Schreibweisen umgehen das Tor nicht", async () => {
  for (const p of ["/intern", "//intern/kampagnen/", "/INTERN/kampagnen/", "/intern%2Fkampagnen/", "/intern/kampagnen/kampagnen.json?x=1", "/Intern/Kampagnen/"]) assert.equal((await gated(p, { secret: SECRET })).status, 401, p);
  assert.equal((await gated("/intern/kampagnen/", { secret: SECRET, auth: basic("team", SECRET), method: "POST" })).status, 405);
});
test("Geräte-Markierung /intern/ bleibt frei, ohne Passwort", async () => {
  for (const p of ["/intern/", "/intern/index.html"]) { const r = await gated(p); assert.equal(r.status, 200, p); }
});

// Reel-Kurz-Links (28. Nov 2026): /fb/<reel> usw. leiten sofort auf die Verkaufs-Startseite mit fester Quelle.
test("Reel-Kurz-Links leiten mit Quelle und Reel-Namen auf /de/", async () => {
  for (const [path, platform, source, reel] of [
    ["/fb/mama-nach-hause", "fbreel", "facebook", "mama-nach-hause"],
    ["/ig/Teller_Trick", "igreel", "instagram", "tellertrick"],
    ["/tt/", "ttreel", "tiktok", "bio"],
    ["/yt", "ytreel", "youtube", "bio"],
    ["/FB/r12/?fbclid=abc", "fbreel", "facebook", "r12"]
  ]) {
    const response = await request(path);
    assert.equal(response.status, 302, path);
    const target = new URL(response.headers.get("Location"));
    assert.equal(target.origin + target.pathname, "https://dementiacoachapp.com/de/", path);
    assert.deepEqual(Object.fromEntries(target.searchParams), { src: platform, utm_source: source, utm_medium: "reel", utm_campaign: "reels", utm_content: reel }, path);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
  }
  for (const path of ["/fb/a/b", "/fbx/a", "/facebook/a"]) assert.notEqual((await request(path)).status, 302, path);
  assert.equal((await request("/fb/a", "POST")).status === 302, false);
});

// iPhone direkt in den App Store (26. Dez 2026): ein Link für alle Geräte.
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
const IPHONE_FB = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/540.0.0.0;FBDV/iPhone15,2]";
const ANDROID = "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const visit = (path, agent, method = "GET") => worker.fetch(new Request(`https://dementiacoachapp.com${path}`, { method, headers: agent ? { "User-Agent": agent } : {} }), env);
test("App-Link: iPhone geht in den App Store, mit Weg und Name als Kampagne", async () => {
  for (const [path, ct] of [
    ["/fb/mama-nach-hause", "fb-mama-nach-hause"], ["/IG/Teller_Trick/", "ig-tellertrick"], ["/tt", "tt-bio"], ["/yt/r12?fbclid=abc", "yt-r12"],
    ["/app", "app-bio"], ["/app/endkarte", "app-endkarte"], ["/ad/video-1?utm_source=fb", "ad-video-1"], ["/app/%E0%A4%A", "app-bio"], [`/ad/${"x".repeat(80)}`, `ad-${"x".repeat(37)}`]
  ]) for (const agent of [IPHONE, IPHONE_FB]) {
    const response = await visit(path, agent);
    assert.equal(response.status, 302, path);
    const target = new URL(response.headers.get("Location"));
    assert.equal(target.origin + target.pathname, "https://apps.apple.com/app/apple-store/id6790763941", path);
    assert.deepEqual(Object.fromEntries(target.searchParams), { pt: "120702089", mt: "8", ct }, path);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(response.headers.get("Vary"), "User-Agent");
  }
});
test("App-Link: Android, Computer, Vorschau-Roboter und ?weg=web bekommen die Website", async () => {
  for (const [path, agent, src] of [
    ["/fb/r12", ANDROID, "fbreel"], ["/app/endkarte", ANDROID, "app"], ["/app", DESKTOP, "app"], ["/ad/video-1", ANDROID, "fbads"], ["/ad/video-1", undefined, "fbads"],
    ["/app", "facebookexternalhit/1.1 (iPhone)", "app"], ["/ad/video-1", `${IPHONE} (compatible; Googlebot/2.1)`, "fbads"], ["/fb/r12?weg=web", IPHONE, "fbreel"], ["/app?weg=web", IPHONE, "app"]
  ]) {
    const response = await visit(path, agent);
    assert.equal(response.status, 302, path);
    const target = new URL(response.headers.get("Location"));
    assert.equal(target.origin + target.pathname, "https://dementiacoachapp.com/de/", path);
    assert.equal(target.searchParams.get("src"), src, path);
  }
  const ad = new URL((await visit("/ad/video-1?utm_campaign=120&fbclid=abc&next=https://x.de", ANDROID)).headers.get("Location"));
  assert.deepEqual(Object.fromEntries(ad.searchParams), { src: "fbads", utm_source: "facebook", utm_medium: "paid", utm_campaign: "120", utm_content: "video-1", fbclid: "abc" });
  for (const path of ["/apps", "/app/a/b", "/address", "/ads"]) assert.notEqual((await visit(path, IPHONE)).headers.get("Location")?.includes("apps.apple.com"), true, path);
  assert.notEqual((await visit("/app", IPHONE, "POST")).status, 302);
});

test('list confirmation link opens the thank-you page', async () => {
  const { listConfirmedTarget } = await import('../cloudflare-worker.js');
  for (const path of ['/demenz-uebersetzer/?bestaetigt', '/demenz-uebersetzer/?bestaetigt=1', '/de/?bestaetigt', '/de/demenz-uebersetzer/?bestaetigt']) {
    assert.equal(listConfirmedTarget(new Request(`https://dementiacoachapp.com${path}`)), 'https://dementiacoachapp.com/de/liste-danke/', path);
  }
  assert.equal(listConfirmedTarget(new Request('https://dementiacoachapp.com/demenz-uebersetzer/')), null);
  assert.equal(listConfirmedTarget(new Request('https://dementiacoachapp.com/de/demenz-uebersetzer/wo-bin-ich.html?bestaetigt')), null);
  assert.equal(listConfirmedTarget(new Request('https://dementiacoachapp.com/demenz-uebersetzer/?bestaetigt', { method: 'POST' })), null);
});

// Kurz-Adresse der Gratis-Liste (3. Dez 2026): /liste leitet mit Quelle pdf auf /de/.
test("Kurz-Adresse /liste leitet mit Quelle pdf auf /de/", async () => {
  for (const path of ["/liste", "/liste/", "/Liste?x=1"]) {
    const response = await request(path);
    assert.equal(response.status, 302, path);
    const target = new URL(response.headers.get("Location"));
    assert.equal(target.origin + target.pathname, "https://dementiacoachapp.com/de/", path);
    assert.deepEqual(Object.fromEntries(target.searchParams), { src: "pdf", utm_source: "liste", utm_medium: "print", utm_campaign: "liste_pdf" }, path);
  }
  const other = await request("/liste-danke/");
  assert.notEqual(other.headers.get("Location")?.includes("src=pdf"), true);
});

// Kurz-Link für Debbys Kaufseite (7. Dez 2026): /k/<Kauf-Kennung> liefert die Kaufseite direkt aus (keine Umleitung).
test("Kauflink: Vorschaukarte ohne Preis und ohne „7 Tage gratis“, …/weiter liefert dieselbe Seite", async () => {
  const { isWhatsappBuyPath } = await import("../cloudflare-worker.js");
  const fs = await import("node:fs");
  const html = fs.readFileSync(new URL("../whatsapp/kaufen/index.html", import.meta.url), "utf8");
  const og = html.match(/<meta property="og:[^>]+>/g).join(" ");
  assert.match(og, /og:image" content="https:\/\/dementiacoachapp\.com\/whatsapp\/kaufen\/debby-link-v2\.jpg"/);
  assert.match(og, /og:image:height" content="1200"/, "square photo: WhatsApp shows a small square thumbnail (Daniel 11 Dec 2026)");
  assert.doesNotMatch(og, /7 Tage|gratis|kostenlos|€/);
  assert.ok(isWhatsappBuyPath("/jetzt-freischalten/AbCdEfGhIjKlMnOpQrStUv/weiter"));
  assert.ok(fs.existsSync(new URL("../whatsapp/kaufen/debby-link-v2.jpg", import.meta.url)));
});

test("WhatsApp-Kurz-Link /k/<Kennung> liefert die Kaufseite", async () => {
  const ref = "AbCdEfGhIjKlMnOpQrStUv";
  for (const p of [`/k/${ref}`, `/k/${ref}/`, `/k/${ref}/jahr`, `/k/${ref}/quartal`, "/k", "/k/", "/k/kurz",
    `/jetzt-freischalten/${ref}`, `/jetzt-freischalten/${ref}/jahr`, "/jetzt-freischalten/"]) {
    const res = await request(p);
    assert.equal(res.status, 200, p);
    assert.equal(await res.text(), "asset:/whatsapp/kaufen/index.html", p);
    assert.equal(res.headers.get("x-robots-tag"), "noindex", p);
  }
  for (const p of ["/k/%3Cscript%3E", `/k/${ref}/x/y`, `/jetzt-freischalten/${ref}/x`, "/jetzt-freischaltenx/" + ref, `/k/${ref}/monat`, "/kontakt.html", "/k/" + "a".repeat(65)]) {
    const res = await request(p);
    assert.notEqual(await res.clone().text(), "asset:/whatsapp/kaufen/index.html", p);
  }
  assert.equal((await request(`/k/${ref}`, "POST")).status === 200 && (await (await request(`/k/${ref}`, "POST")).text()) === "asset:/whatsapp/kaufen/index.html", false);
});

// Einstiegsseite in den WhatsApp-Chat (8. Dez 2026): /whatsapp/gruppe und /whatsapp/seite liefern /whatsapp/index.html.
test("WhatsApp-Einstieg: /whatsapp/gruppe und /whatsapp/seite liefern die Seite, /whatsapp/ ist die Ordner-Seite", async () => {
  for (const p of ["/whatsapp/gruppe", "/whatsapp/gruppe/", "/whatsapp/seite", "/whatsapp/Seite/"]) {
    const res = await request(p);
    assert.equal(res.status, 200, p);
    assert.equal(await res.text(), "asset:/whatsapp/index.html", p);
    assert.equal(res.headers.get("x-robots-tag"), "noindex", p);
  }
  const home = await request("/whatsapp/");
  assert.equal(home.status, 200);
  assert.equal(await home.text(), "asset:/whatsapp/index.html");
  for (const p of ["/whatsapp/gruppex", "/whatsapp/gruppe/x", "/whatsapp/kaufen/gruppe"]) {
    const res = await request(p);
    assert.notEqual(await res.clone().text(), "asset:/whatsapp/index.html", p);
  }
  const fs = await import("node:fs");
  const html = fs.readFileSync(new URL("../whatsapp/index.html", import.meta.url), "utf8");
  const og = html.match(/<meta property="og:[^>]+>/g).join(" ");
  assert.match(og, /og:image" content="https:\/\/dementiacoachapp\.com\/whatsapp\/whatsapp-vorschau\.jpg"/);
  const visible = html.replace(/<!--[\s\S]*?-->/g, "");
  assert.doesNotMatch(visible, /€|gratis|kostenlos|Preis/);
  // Ohne og:url/canonical: Facebook soll die geteilte Adresse (/whatsapp/gruppe) als Ziel behalten.
  assert.doesNotMatch(visible, /og:url|rel="canonical"/);
  assert.match(html, /Debby ist eine KI, kein Mensch/);
  for (const href of html.match(/href="https:\/\/wa\.me\/[^"]+"/g)) assert.match(href, /^href="https:\/\/wa\.me\/4915204771388\?text=[^"\s]+"$/, href);
  assert.ok(fs.existsSync(new URL("../whatsapp/whatsapp-vorschau.jpg", import.meta.url)));
});

// Daniel 8. Dez 2026: „unser URL nennen und dann direkt WhatsApp öffnen“: Handy → sofort wa.me, Roboter/Computer → Seite.
test("WhatsApp-Einstieg: Handy springt direkt zu WhatsApp und zählt, Vorschau-Roboter und Computer sehen die Seite", async () => {
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push({ url: String(url), init }); return new Response(null, { status: 204 }); };
  try {
    const waits = [];
    const ctx = { waitUntil: (p) => waits.push(p) };
    const as = (path, agent) => worker.fetch(new Request(`https://dementiacoachapp.com${path}`, { headers: { "User-Agent": agent } }), env, ctx);
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]";
    const android = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
    for (const [path, agent, step] of [["/whatsapp/gruppe", iphone, "fbg_direkt"], ["/whatsapp/seite/", android, "fbs_direkt"]]) {
      const res = await as(path, agent);
      assert.equal(res.status, 302, path);
      assert.equal(res.headers.get("location"), "https://wa.me/4915204771388?text=Hallo%20Debby");
      assert.equal(res.headers.get("cache-control"), "no-store");
      await Promise.all(waits);
      assert.equal(sent.at(-1).url, "https://europe-west1-dementica-df17b.cloudfunctions.net/api/v1/quiz-count");
      assert.equal(JSON.parse(sent.at(-1).init.body).step, step);
      assert.equal(sent.at(-1).init.headers.Origin, "https://dementiacoachapp.com");
    }
    const before = sent.length;
    const test = await as("/whatsapp/gruppe?src=test", iphone);
    assert.equal(test.status, 302, "Testaufruf springt auch");
    assert.equal(sent.length, before, "Testaufruf zählt nicht");
    for (const agent of ["facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)", "WhatsApp/2.24.1 A", "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15"]) {
      const res = await as("/whatsapp/gruppe", agent);
      assert.equal(res.status, 200, agent);
      assert.equal(await res.text(), "asset:/whatsapp/index.html", agent);
      assert.equal(res.headers.get("vary"), "User-Agent");
    }
    const forced = await as("/whatsapp/gruppe?seite=1", iphone);
    assert.equal(forced.status, 200, "?seite=1 zeigt die Seite auch auf dem Handy");
    const home = await as("/whatsapp/", iphone);
    assert.notEqual(home.status, 302, "/whatsapp/ selbst bleibt die Seite");
    assert.equal(sent.length, before);
  } finally { globalThis.fetch = realFetch; }
});
