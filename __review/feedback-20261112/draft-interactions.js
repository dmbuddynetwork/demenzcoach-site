// Draft only: the existing first-question handoff, no independent quiz or auth transport.
for (const button of document.querySelectorAll('[data-relation]')) button.addEventListener('click', () => {
  const relation = button.dataset.relation;
  if (!['mama','papa','partner','grosseltern','andere'].includes(relation)) return;
  try { sessionStorage.setItem('demenzCoachQuizProgress.v1', JSON.stringify({version:1,at:Date.now(),context:JSON.stringify(['home_inline','']),screen:'name',choices:{relation},tries:[]})); } catch {}
  location.assign('/start/?src=home_inline');
});
if (document.body.hasAttribute('data-draft-signup-layer')) {
  const [{createSignupOffer},{openSignupSheet}] = await Promise.all([import('/abo/signup-offer-view.js'),import('/abo/signup-sheet.js')]);
  const anchor=document.createElement('span');anchor.hidden=true;document.body.append(anchor);
  const view=createSignupOffer({additionalAnswers:3,googleAvailable:true,purpose:'intro',creditActive:true,presentation:'sheet',onEmail:async()=>({sent:false}),onGoogle:async()=>({signedIn:false})});
  view.classList.remove('offer');
  const notice=document.createElement('p');notice.className='legal';notice.append('Mit der Kontoerstellung akzeptierst du die ');
  const links=[...view.querySelectorAll('.signup-legal a')];
  links[0].removeAttribute('aria-label');links[0].textContent='Nutzungsbedingungen';links[1].removeAttribute('aria-label');links[1].textContent='Datenschutz';
  notice.append(links[0],'. Informationen zum ',links[1],'.');view.querySelector('.google').before(notice);view.querySelector('.signup-legal').remove();
  view.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();},true);
  view.querySelector('.google').addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();},true);
  openSignupSheet(view,{anchor});
}
