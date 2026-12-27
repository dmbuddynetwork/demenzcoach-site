import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const pages=['de/index.html','de/demenz-uebersetzer/index.html','en/index.html','en/dementia-translator/index.html'];
const pattern=/(<script type="application\/json" id="translator-data">)([\s\S]*?)(<\/script>)/;
const data=html=>JSON.parse(html.match(pattern)[2]);
function fixture(t,reviewed=true) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dc-situations-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const copy=rel=>{fs.mkdirSync(path.dirname(path.join(dir,rel)),{recursive:true});fs.copyFileSync(path.join(root,rel),path.join(dir,rel));};
  for(const rel of [...pages,'sitemap.xml','de/demenz-uebersetzer/ich-muss-nicht-aufs-klo.html','de/ratgeber/pflegende-angehoerige-ueberfordert.html','en/dementia-translator/i-dont-need-the-bathroom.html','guides/dementia-caregiver-overwhelmed.html'])copy(rel);
  for(const lang of ['de','en']) {
    copy(`content/ready-situations.${lang}.json`);
    const p=path.join(dir,`content/ready-situations.${lang}.json`), entries=JSON.parse(fs.readFileSync(p,'utf8'));
    for(const e of entries)e.reviewStatus=reviewed?'reviewed':'pending';
    fs.writeFileSync(p,JSON.stringify(entries));
  }
  // Recreate a baseline with no additions, preserving the surrounding integrated markup.
  for(const rel of pages) {
    const p=path.join(dir,rel),html=fs.readFileSync(p,'utf8'),d=data(html);
    d.entries=d.entries.filter(e=>!['toilettefinden','pflegeaufteilen','findtoilet','sharecare'].includes(e.key));
    fs.writeFileSync(p,html.replace(pattern,(_m,a,_d,c)=>a+JSON.stringify(d)+c).replace(/<section data-ready-situations="v1"[\s\S]*?<\/section>/,''));
  }
  return dir;
}
const build=(dir,...args)=>spawnSync(process.execPath,[path.join(root,'scripts/build-ready-situations.mjs'),dir,...args],{encoding:'utf8'});
const contents=dir=>Object.fromEntries(pages.map(p=>[p,fs.readFileSync(path.join(dir,p),'utf8')]));
test('Unreviewed content fails before changing any page',t=>{
  const dir=fixture(t,false),before=contents(dir),r=build(dir);
  assert.notEqual(r.status,0);assert.match(r.stderr,/Content review pending/);assert.deepEqual(contents(dir),before);
});
test('Four complete static pages, reciprocal languages, sitemap and additive app catalogs',t=>{
  const dir=fixture(t),before=contents(dir),r=build(dir);assert.equal(r.status,0,r.stderr);
  const allUrls=[];
  for(const lang of ['de','en'])for(const e of JSON.parse(fs.readFileSync(path.join(dir,`content/ready-situations.${lang}.json`),'utf8'))) {
    const html=fs.readFileSync(path.join(dir,e.page.path),'utf8');
    assert.equal((html.match(/<h1\b/g)||[]).length,1);assert.match(html,/<meta name="robots" content="index,follow/);
    assert.ok(html.includes(`rel="canonical" href="https://dementiacoachapp.com${e.page.path}"`));
    assert.ok(html.includes(`href="https://dementiacoachapp.com${e.page.alternatePath}"`));
    assert.ok(html.includes(`href="/${lang}/?situation=${e.key}"`));
    assert.ok(!html.includes('translator-data')); // Useful static text is not hidden in a JS payload.
    for(const phrase of e.phrases)assert.ok(html.includes(phrase.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')));
    for(const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g))assert.equal(JSON.parse(m[1])['@graph'][0]['@type'],'Article');
    allUrls.push('https://dementiacoachapp.com'+e.page.path);
  }
  const sitemap=fs.readFileSync(path.join(dir,'sitemap.xml'),'utf8');
  for(const url of allUrls)assert.equal(sitemap.split(`<loc>${url}</loc>`).length-1,1);
  for(const rel of pages){
    const html=fs.readFileSync(path.join(dir,rel),'utf8'),old=data(before[rel]),d=data(html);
    assert.equal(d.entries.length,old.entries.length+2);assert.deepEqual(d.entries.slice(0,old.entries.length),old.entries);
    for(const[k,v]of Object.entries(old.formal))assert.equal(d.formal[k],v);
    assert.equal(html.replace(pattern,'DATA').replace(/<section data-ready-situations="v1"[\s\S]*?<\/section>/,''),before[rel].replace(pattern,'DATA'));
    assert.equal(d.entries.find(e=>e.key==='pflegeaufteilen'||e.key==='sharecare').keywords.length,0);
    for(const url of allUrls.filter(u=>u.includes('/'+rel.slice(0,2)+'/')))assert.ok(html.includes(`href="${new URL(url).pathname}"`));
  }
  const first=contents(dir),sitemapBefore=sitemap,r2=build(dir);assert.equal(r2.status,0,r2.stderr);assert.deepEqual(contents(dir),first);assert.equal(fs.readFileSync(path.join(dir,'sitemap.xml'),'utf8'),sitemapBefore);assert.equal(JSON.parse(r2.stdout).filesChanged,0);
});
test('Preview stays noindex and adds no new sitemap URLs',t=>{
  const dir=fixture(t,false),r=build(dir,'--preview');assert.equal(r.status,0,r.stderr);
  const e=JSON.parse(fs.readFileSync(path.join(dir,'content/ready-situations.en.json'),'utf8'))[0];
  assert.match(fs.readFileSync(path.join(dir,e.page.path),'utf8'),/noindex,nofollow/);
  assert.ok(!fs.readFileSync(path.join(dir,'sitemap.xml'),'utf8').includes(`<loc>https://dementiacoachapp.com${e.page.path}</loc>`));
});
test('Broken language pair causes no partial writes',t=>{
  const dir=fixture(t),p=path.join(dir,'content/ready-situations.en.json'),e=JSON.parse(fs.readFileSync(p,'utf8'));e[0].page.alternatePath='/de/wrong.html';fs.writeFileSync(p,JSON.stringify(e));const before=contents(dir),r=build(dir);assert.notEqual(r.status,0);assert.deepEqual(contents(dir),before);
});
test('A third reviewed topic grows both catalogs/pages without borrowing toilet artwork',t=>{
  const dir=fixture(t);
  for(const lang of ['de','en']) {
    const p=path.join(dir,`content/ready-situations.${lang}.json`),entries=JSON.parse(fs.readFileSync(p,'utf8')),e=structuredClone(entries[0]);
    e.key='extra'+lang;e.page.topicId='synthetic-extra';e.page.path=`/${lang}/test/extra-topic.html`;e.page.alternatePath=`/${lang === 'de'?'en':'de'}/test/extra-topic.html`;
    e.href=e.page.path;e.url='https://dementiacoachapp.com'+e.href;e.page.relatedLinks=[{path:entries[0].page.path,label:entries[0].page.label}];delete e.tricks;
    entries.push(e);fs.writeFileSync(p,JSON.stringify(entries));
  }
  const r=build(dir);assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).staticPages,6);
  for(const lang of ['de','en']) {
    assert.ok(fs.existsSync(path.join(dir,lang+'/test/extra-topic.html')));
    const d=data(fs.readFileSync(path.join(dir,lang+'/index.html'),'utf8'));
    assert.equal(d.entries.length,48);assert.equal(d.entries.find(e=>e.key==='extra'+lang).image,undefined);
  }
});
const demand=input=>spawnSync(process.execPath,[path.join(root,'scripts/import-situation-demand.mjs'),root],{input:JSON.stringify(input),encoding:'utf8'});
test('Demand import deduplicates snapshots, emits fixed IDs/counts, holds unknown text privately',()=>{
  const privateText='Synthetic unknown PRIVACY_SENTINEL person@example.invalid 12345';
  const r=demand({source:'translatorSharedSentences',generalizedOnly:true,records:[{language:'de',sentence:'Ich finde die Toilette nicht.',count:2},{language:'de',sentence:'Ich finde die Toilette nicht.',count:2},{language:'en',sentence:"My siblings aren't helping with care.",count:1},{language:'de',sentence:privateText,count:3}]});
  assert.equal(r.status,0,r.stderr);const d=JSON.parse(r.stdout);assert.equal(d.topics.find(t=>t.topicId==='finding-toilet').counts.de,2);assert.equal(d.needsEditorialReview.count,3);assert.equal(d.publicationTriggered,false);assert.ok(!r.stdout.includes('PRIVACY_SENTINEL'));assert.ok(!r.stdout.includes('example.invalid'));assert.ok(!r.stderr.includes(privateText));
});
test('Demand import rejects original-prompt source and unexpected identifying fields',()=>{
  for(const input of [{source:'privateUserPrompts',generalizedOnly:true,records:[]},{source:'translatorSharedSentences',generalizedOnly:true,records:[{language:'de',sentence:'test',count:1,email:'secret@example.invalid'}]}]){
    const r=demand(input);assert.notEqual(r.status,0);assert.ok(!r.stderr.includes('secret@example.invalid'));
  }
});
