import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../abo/google-auth.js',import.meta.url),'utf8');const {createGoogleAccess}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
function fixture({collision=false,binding=false,status=200,anonymous=true,linked=false,enabled=true,credential=true}={}){const calls=[],events=[];const user={uid:'guest',isAnonymous:anonymous,emailVerified:false,email:null,providerData:linked?[{providerId:'google.com'}]:[],getIdToken:async()=> 'token'};const auth={currentUser:user};const confirm=u=>Object.assign(u,{isAnonymous:false,emailVerified:true,email:'own@example.test',providerData:[{providerId:'google.com'}]});class GoogleAuthProvider{static credentialFromError(){return credential?{}:null}}const sdk={GoogleAuthProvider,async linkWithPopup(u){calls.push('link');if(collision)throw {code:'auth/credential-already-in-use'};confirm(u);return{user:u}},async reauthenticateWithPopup(u){calls.push('reauth');confirm(u);return{user:u}},async signInWithCredential(){calls.push('signin');auth.currentUser=confirm({...user,uid:'existing'});return{user:auth.currentUser}}};const api=createGoogleAccess({webAuth:async()=>({auth,sdk}),config:{signIn:{google:enabled},endpoint:'https://test.invalid'},host:{dispatchEvent:event=>events.push(event.type),fetch:async(url,options)=>{calls.push('binding');assert.equal(options.headers.Authorization,'Bearer token');assert.equal(options.referrerPolicy,'no-referrer');return{ok:status===200,json:async()=>({hasCustomer:binding})}}}});return{api,auth,calls,events,sdk}}
test('new Google link preserves original guest UID',async()=>{const f=fixture();assert.equal((await f.api.begin()).user.uid,'guest');assert.deepEqual(f.calls,['link'])});
test('existing Google provider reauthenticates same UID',async()=>{const f=fixture({linked:true,anonymous:false});assert.equal((await f.api.begin()).user.uid,'guest');assert.deepEqual(f.calls,['reauth'])});
for(const options of [{binding:true},{binding:null},{status:503},{anonymous:false},{credential:false}])test('collision cannot abandon protected or unknown identity '+JSON.stringify(options),async()=>{const f=fixture({collision:true,...options});await assert.rejects(f.api.begin(),{code:'account_collision'});assert.equal(f.auth.currentUser.uid,'guest');assert(!f.calls.includes('signin'))});
test('authoritatively unbound guest can sign into existing Google account',async()=>{const f=fixture({collision:true});assert.equal((await f.api.begin()).user.uid,'existing');assert.deepEqual(f.calls,['link','binding','signin'])});
test('disabled Google provider starts no OAuth call',async()=>{const f=fixture({enabled:false});await assert.rejects(f.api.begin(),{code:'not_enabled'});assert.deepEqual(f.calls,[])});
test('simultaneous clicks share one OAuth operation',async()=>{const f=fixture();await Promise.all([f.api.begin(),f.api.begin()]);assert.equal(f.calls.filter(x=>x==='link').length,1)});

for(const replacement of ['other-guest',null])test('account switch during final token refresh never reports success '+replacement,async()=>{const f=fixture();f.auth.currentUser.getIdToken=async(force)=>{if(force)f.auth.currentUser=replacement?{uid:replacement,isAnonymous:true,emailVerified:false}:null;return'token'};await assert.rejects(f.api.begin(),{code:'identity_changed'});});

test('Google sign-in validates the credential result UID rather than a racing current account',async()=>{const f=fixture({collision:true});f.sdk.signInWithCredential=async()=>{f.auth.currentUser={uid:'wrong-user',emailVerified:true,email:'other@example.test',providerData:[{providerId:'google.com'}],getIdToken:async()=> 'token'};return{user:{...f.auth.currentUser,uid:'expected-user'}}};await assert.rejects(f.api.begin(),{code:'identity_changed'});});

test('a guest upgraded in another tab cannot be discarded after binding lookup',async()=>{const f=fixture({collision:true});f.auth.currentUser.getIdToken=async()=>{f.auth.currentUser.isAnonymous=false;return'token'};await assert.rejects(f.api.begin(),{code:'identity_changed'});assert(!f.calls.includes('signin'));assert.equal(f.auth.currentUser.uid,'guest');});

test('Google registration is captured before Firebase mutates the guest User', async()=>{
  const f=fixture(); await f.api.begin(); assert.equal(f.auth.currentUser.isAnonymous,false);
  assert.deepEqual(f.events,['demenz-account-registered']);
});
test('Google reauthentication and existing-account collision do not claim registration', async()=>{
  for(const options of [{linked:true,anonymous:false},{collision:true}]){
    const f=fixture(options);await f.api.begin();assert.deepEqual(f.events,[]);
  }
});
