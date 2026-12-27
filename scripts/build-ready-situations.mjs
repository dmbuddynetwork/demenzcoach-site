import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(process.argv.find((v, i) => i > 1 && !v.startsWith('--')) || fileURLToPath(new URL('../', import.meta.url)));
const preview = process.argv.includes('--preview');
const origin = 'https://dementiacoachapp.com';
const dataPattern = /(<script type="application\/json" id="translator-data">)([\s\S]*?)(<\/script>)/;
const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const json = o => JSON.stringify(o).replaceAll('<', '\\u003c');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const parse = html => {
  const m = html.match(dataPattern);
  if (!m) throw new Error('Missing translator-data');
  return JSON.parse(m[2]);
};
const source = Object.fromEntries(['de', 'en'].map(lang => [lang, JSON.parse(read(`content/ready-situations.${lang}.json`))]));
const pending = new Map();
const ids = new Set();
for (const lang of ['de', 'en']) {
  for (const e of source[lang]) {
    if (!/^[a-z0-9-]+$/.test(e.page.topicId) || !/^[a-z0-9]+$/.test(e.key)) throw new Error('Invalid fixed topic/key');
    if (!e.page.path.startsWith(`/${lang}/`) || !/^\/[a-z0-9/-]+\.html$/.test(e.page.path)) throw new Error('Invalid static path');
    if (!preview && e.reviewStatus !== 'reviewed') throw new Error(`Content review pending: ${e.page.topicId}/${lang}`);
    if (e.page.sections.length < 3 || e.phrases.length < 3 || !e.sources.length) throw new Error('Incomplete situation');
    if (e.selfCare && (e.keywords.length || e.meanings.length)) throw new Error('Caregiver situation must remain select-only');
    if (!['finding-toilet','sharing-family-care'].includes(e.page.topicId) && !e.page.relatedLinks?.length) throw new Error('New topics need explicit related links');
    const other = source[lang === 'de' ? 'en' : 'de'].find(o => o.page.topicId === e.page.topicId);
    if (!other || other.page.path !== e.page.alternatePath || other.page.alternatePath !== e.page.path) throw new Error('Non-reciprocal language pair');
    const id = `${lang}:${e.page.topicId}`;
    if (ids.has(id)) throw new Error(`Duplicate topic: ${id}`);
    ids.add(id);
  }
}
const deData = parse(read('de/index.html'));
const toiletAssets = deData.entries.find(e => e.key === 'toilette');
if (!toiletAssets) throw new Error('Missing existing toilet assets');
const ui = {
  de: {brand:'Demenz Coach', skip:'Zum Inhalt springen', home:'Start', tool:'Alle Situationen', say:'Das kannst du sagen', next:'Das kannst du tun', avoid:'Eher vermeiden', safety:'Wann du weitere Hilfe brauchst', retry:'Wenn es nicht hilft: zweiter Versuch', sources:'Quellen', questions:'Häufige Fragen', open:'Situation in der Web-App öffnen', related:'Weitere passende Hilfe', back:'Alle fertigen Situationen', other:'English', editorial:'Demenz Coach Redaktion', date:'Inhalt geprüft am', note:'Allgemeine Hinweise; kein Ersatz für ärztlichen Rat.', caregiver:'Unterstützung für dich', choices:'Fertige Situationen', disclaimer:'Bei unmittelbarer Gefahr in Deutschland: 112.'},
  en: {brand:'Dementia Coach', skip:'Skip to content', home:'Home', tool:'All situations', say:'What you can say', next:'What you can do', avoid:'What to avoid', safety:'When you need more help', retry:'If it does not help: a second try', sources:'Sources', questions:'Common questions', open:'Open this situation in the web app', related:'More useful help', back:'All ready-to-use situations', other:'Deutsch', editorial:'Dementia Coach editorial team', date:'Content checked on', note:'General guidance; not a substitute for medical advice.', caregiver:'Support for you', choices:'Ready-to-use situations', disclaimer:'If anyone is in immediate danger, call your local emergency number.'}
};
const tool = lang => lang === 'de' ? '/de/demenz-uebersetzer/' : '/en/dementia-translator/';
const toolPath = lang => `${tool(lang)}index.html`.slice(1);
const list = values => `<ul>${values.map(v => `<li>${escape(v)}</li>`).join('')}</ul>`;
function renderPage(lang, e) {
  const u = ui[lang], p = e.page, url = origin + p.path;
  const dePath = lang === 'de' ? p.path : p.alternatePath;
  const enPath = lang === 'en' ? p.path : p.alternatePath;
  const links = lang === 'de' ? ['/de/demenz-uebersetzer/ich-muss-nicht-aufs-klo.html', '/de/ratgeber/pflegende-angehoerige-ueberfordert.html'] : ['/en/dementia-translator/i-dont-need-the-bathroom.html', '/guides/dementia-caregiver-overwhelmed.html'];
  const counterpart = source[lang].find(o => o.key !== e.key);
  const related = p.relatedLinks?.map(l=>l.path) || (e.selfCare ? [links[1], counterpart.page.path] : [links[0], counterpart.page.path]);
  for (const href of related) if (!source[lang].some(o => o.page.path === href) && !fs.existsSync(path.join(root, href))) throw new Error(`Missing related page: ${href}`);
  const labels = e.selfCare ? (lang === 'de' ? ['Wenn dir alles zu viel wird', 'Toilette nicht finden'] : ['When you cannot keep going', 'Finding the toilet']) : (lang === 'de' ? ['Wenn ein Toilettengang abgelehnt wird', 'Pflege mit Geschwistern aufteilen'] : ['When a toilet visit is declined', 'Sharing care with siblings']);
  const graph = {'@context':'https://schema.org','@graph':[
    {'@type':'Article','@id':url+'#article',headline:p.heading,description:p.description,inLanguage:lang,mainEntityOfPage:url,dateModified:e.reviewedOn,author:{'@type':'Organization',name:u.editorial},publisher:{'@type':'Organization',name:u.brand,url:origin},citation:e.sources},
    {'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:u.home,item:origin+`/${lang}/`},{'@type':'ListItem',position:2,name:u.tool,item:origin+tool(lang)},{'@type':'ListItem',position:3,name:p.label,item:url}]}
  ]};
  const emergencyLinks = value => escape(value).replace(/\b112\b/g,'<a href="tel:112">112</a>').replace(/\b999\b/g,'<a href="tel:999">999</a>');
  return `<!doctype html>
<html lang="${lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(p.title)}</title><meta name="description" content="${escape(p.description)}">
<meta name="robots" content="${preview ? 'noindex,nofollow' : 'index,follow,max-image-preview:large'}">
<meta name="theme-color" content="#f7f3ea"><link rel="canonical" href="${url}">
<link rel="alternate" hreflang="de" href="${origin+dePath}"><link rel="alternate" hreflang="en" href="${origin+enPath}"><link rel="alternate" hreflang="x-default" href="${origin+dePath}">
<link rel="sitemap" type="application/xml" href="/sitemap.xml"><link rel="icon" href="/assets/favicon-192.png">
<meta property="og:type" content="article"><meta property="og:site_name" content="${u.brand}"><meta property="og:locale" content="${lang === 'de' ? 'de_DE' : 'en_GB'}"><meta property="og:title" content="${escape(p.title)}"><meta property="og:description" content="${escape(p.description)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${origin}/assets/favicon-512.png">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${escape(p.title)}"><meta name="twitter:description" content="${escape(p.description)}"><meta name="twitter:image" content="${origin}/assets/favicon-512.png">
<link rel="stylesheet" href="/translator.css"><link rel="stylesheet" href="/einfach.css">
<script type="application/ld+json">${json(graph)}</script></head>
<body class="einfach" data-page-type="translator-phrase" data-page-language="${lang}" data-situation-topic="${p.topicId}">
<a class="skip-link" href="#main">${u.skip}</a><header class="e-header"><div class="e-wrap"><a class="e-brand" href="/${lang}/"><img src="/assets/lovable-logo.jpg" width="40" height="40" alt=""><span>${u.brand}</span></a><nav aria-label="${lang === 'de' ? 'Sprache' : 'Language'}"><a href="${p.alternatePath}" lang="${lang === 'de' ? 'en' : 'de'}" hreflang="${lang === 'de' ? 'en' : 'de'}">${u.other}</a></nav></div></header>
<main id="main" class="content-main"><article class="seo-article"><div class="container content-narrow">
<nav class="breadcrumbs" aria-label="${lang === 'de' ? 'Brotkrümelnavigation' : 'Breadcrumb'}"><a href="/${lang}/">${u.home}</a> › <a href="${tool(lang)}">${u.tool}</a> › <span aria-current="page">${escape(p.label)}</span></nav>
<header class="article-header"><p class="eyebrow">${e.selfCare ? u.caregiver : u.brand}</p><h1>${escape(p.heading)}</h1><p>${escape(e.short)}</p></header>
<div class="article-body"><section aria-labelledby="phrases"><h2 id="phrases">${escape(e.phrasesTitle || u.say)}</h2>${e.phrases.map(v=>`<p class="phrase-bubble"><span>${lang === 'de' ? '„' : '“'}${escape(v)}${lang === 'de' ? '“' : '”'}</span></p>`).join('')}</section>
<section aria-labelledby="next"><h2 id="next">${u.next}</h2>${list(e.next)}</section>
<aside class="translator-safety"><h2>${u.safety}</h2><p>${emergencyLinks(e.safety)}</p></aside>
${p.sections.map((s,i)=>`<section id="${i === 1 ? 'environment' : 'detail-'+i}"><h2>${escape(s.heading)}</h2>${s.paragraphs.map(v=>`<p>${escape(v)}</p>`).join('')}</section>`).join('')}
<section><h2>${u.avoid}</h2>${list(e.avoid)}</section><section><h2>${u.retry}</h2><p class="phrase-bubble"><span>${escape(e.retry.phrase)}</span></p><p>${escape(e.retry.tip)}</p></section>
<section aria-labelledby="questions"><h2 id="questions">${u.questions}</h2>${p.faq.map(f=>`<h3>${escape(f.question)}</h3><p>${escape(f.answer)}</p>`).join('')}</section>
<aside class="article-cta"><h2>${u.open}</h2><p>${lang === 'de' ? 'Nutze die fertigen Satzideen und nächsten Schritte direkt in der Web-App.' : 'Use the prepared phrases and next steps directly in the web app.'}</p><a class="button" href="/${lang}/?situation=${e.key}">${u.open}</a></aside>
<section><h2>${u.related}</h2><ul>${related.map((href,i)=>`<li><a href="${escape(href)}" data-related-link="related-situation-${i}">${escape(p.relatedLinks?.[i]?.label || (i === 0 ? labels[0] : counterpart.page.label))}</a></li>`).join('')}</ul><a href="${tool(lang)}">${u.back}</a></section>
<p class="article-meta">${u.date}: <time datetime="${e.reviewedOn}">${e.reviewedOn}</time> · ${u.editorial}</p>
<section class="article-sources" aria-labelledby="sources"><h2 id="sources">${u.sources}</h2><ul>${e.sources.map((href,i)=>`<li><a href="${escape(href)}" rel="noopener">${escape(p.sourceLabels[i] || new URL(href).hostname)}</a></li>`).join('')}</ul></section>
<p>${u.note}</p></div></div></article></main><footer class="e-footer"><div class="e-wrap"><nav aria-label="${lang === 'de' ? 'Weitere Seiten' : 'More pages'}"><a href="/${lang}/">${u.home}</a><a href="${lang === 'de' ? '/datenschutz.html' : '/privacy-en.html'}">${lang === 'de' ? 'Datenschutz' : 'Privacy'}</a><a href="${lang === 'de' ? '/impressum.html' : '/imprint-en.html'}">${lang === 'de' ? 'Impressum' : 'Imprint'}</a></nav><p>${u.disclaimer}</p></div></footer></body></html>\n`;
}
for (const lang of ['de','en']) {
  const entries = source[lang].map(sourceEntry => {
    const e = structuredClone(sourceEntry);
    delete e.page; delete e.sources; delete e.reviewStatus; delete e.reviewedOn; delete e.assetReference;
    const assetRef = sourceEntry.assetReference || (sourceEntry.page.topicId === 'finding-toilet' ? {language:lang,key:lang === 'de' ? 'toilette' : 'toilet'} : null);
    const assets = assetRef ? parse(read(`${assetRef.language}/index.html`)).entries.find(o=>o.key === assetRef.key) : null;
    if (assetRef && !assets) throw new Error('Missing configured asset reference');
    if (!e.selfCare && assets) {
      for (const key of ['image','imageWidth','imageHeight','afterImage']) if (key in assets) e[key] = assets[key];
    }
    if (!e.selfCare) {
      for (const trick of e.tricks ?? []) {
        if (sourceEntry.page.topicId === 'finding-toilet') {
          const asset = toiletAssets.tricks.find(t => t.id === trick.href.split('#').pop());
          if (!asset) throw new Error(`Missing trick: ${trick.id}`);
          for (const key of ['image','imageWidth','imageHeight']) trick[key] = asset[key];
          trick.href = e.href+'#environment';
        } else if (!trick.image || !trick.imageWidth || !trick.imageHeight) throw new Error('New topics need explicit trick assets');
      }
    }
    return e;
  });
  const selection = `<section data-ready-situations="v1" aria-labelledby="ready-situations-title"><h2 id="ready-situations-title">${ui[lang].choices}</h2><div class="translator-chips" role="group" aria-label="${ui[lang].choices}">${source[lang].map(e=>`<button type="button" class="translator-chip" data-translator-key="${e.key}">${escape(e.page.label)}</button>`).join('')}</div><ul>${source[lang].map(e=>`<li><a href="${e.page.path}">${escape(e.page.label)}</a></li>`).join('')}</ul></section>`;
  for (const rel of [`${lang}/index.html`, toolPath(lang)]) {
    const original = read(rel), data = parse(original);
    for (const e of entries) {
      const index = data.entries.findIndex(old => old.key === e.key);
      if (index < 0) data.entries.push(e);
      else if (data.entries[index].url === e.url) data.entries[index] = e;
      else throw new Error(`Existing key conflict: ${e.key}`);
    }
    if (lang === 'de') {
      data.formal ??= {};
      Object.assign(data.formal, {'Ich zeige dir gern den Weg zur Toilette.':'Ich zeige Ihnen gern den Weg zur Toilette.','Hier ist die Toilette. Möchtest du allein hineingehen?':'Hier ist die Toilette. Möchten Sie allein hineingehen?','Soll ich in der Nähe bleiben?':'Soll ich in der Nähe bleiben?','Ich brauche Entlastung. Kannst du diese Woche den Einkauf übernehmen?':'Ich brauche Entlastung. Können Sie diese Woche den Einkauf übernehmen?','Welche Aufgabe kannst du verlässlich übernehmen?':'Welche Aufgabe können Sie verlässlich übernehmen?','Lass uns festhalten, wer was bis wann erledigt.':'Lassen Sie uns festhalten, wer was bis wann erledigt.'});
    }
    let html = original.replace(dataPattern, (_m,a,_data,c) => a+json(data)+c);
    if (html.includes('data-ready-situations="v1"')) html = html.replace(/<section data-ready-situations="v1"[\s\S]*?<\/section>/,()=>selection);
    else {
      if (!/<form\b[^>]*\bid="translator-form"/.test(html)) throw new Error(`Missing form: ${rel}`);
      html = html.replace(/(<form\b[^>]*\bid="translator-form"[^>]*>[\s\S]*?<\/form>)/, m=>m+selection);
    }
    pending.set(rel, html);
  }
  for (const e of source[lang]) {
    const rel = e.page.path.slice(1);
    if (fs.existsSync(path.join(root,rel)) && !read(rel).includes(`data-situation-topic="${e.page.topicId}"`)) throw new Error(`Refusing to replace another page: ${rel}`);
    pending.set(rel,renderPage(lang,e));
  }
}
let sitemap = read('sitemap.xml');
for (const lang of ['de','en']) for (const e of source[lang]) {
  const loc = origin+e.page.path;
  const existing = [...sitemap.matchAll(/\s*<url>[\s\S]*?<\/url>/g)].find(m=>m[0].includes(`<loc>${loc}</loc>`));
  if (existing) sitemap = sitemap.replace(existing[0],'');
  if (!preview) sitemap = sitemap.replace('</urlset>',`  <url><loc>${loc}</loc><xhtml:link rel="alternate" hreflang="${lang}" href="${loc}"/><xhtml:link rel="alternate" hreflang="${lang === 'de' ? 'en' : 'de'}" href="${origin+e.page.alternatePath}"/><xhtml:link rel="alternate" hreflang="x-default" href="${origin+(lang === 'de' ? e.page.path : e.page.alternatePath)}"/></url>\n</urlset>`);
}
pending.set('sitemap.xml',sitemap);
// Full preflight completes before any page is written. No arbitrary user text enters URLs or markup.
let changed = 0;
for (const [rel,html] of pending) {
  const filename = path.join(root,rel);
  if (fs.existsSync(filename) && fs.readFileSync(filename,'utf8') === html) continue;
  fs.mkdirSync(path.dirname(filename),{recursive:true}); fs.writeFileSync(filename,html); changed++;
}
console.log(JSON.stringify({topics:source.de.length,staticPages:source.de.length*2,mode:preview?'preview-noindex':'reviewed-indexable',filesChanged:changed}));
