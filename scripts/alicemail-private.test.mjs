import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,randomBytes} from 'node:crypto';
import worker,{box,eligible,validate,mailbox,assistant} from '../workers/private/index.mjs';
const origin='https://alicemail.pages.dev';
const legacy='https://alicemail.alicelabs.space';
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const env={OWNER:'owner@example.com',ACCESS_AUD:'test-aud',ISSUER:'https://test.example.com',MASTER:randomBytes(32).toString('base64')};
const fakeStore=()=>{
  const items=new Map();
  return {
    get:key=>items.get(key),head:key=>items.get(key),delete:key=>items.delete(key),
    put(key,text,{onlyIf}={}){
      const old=items.get(key);
      if(onlyIf?.etagMatches&&old?.etag!==onlyIf.etagMatches||onlyIf?.etagDoesNotMatch==='*'&&old)return null;
      const row={etag:crypto.randomUUID(),text:async()=>text,json:async()=>JSON.parse(text)};
      items.set(key,row);return row;
    }
  };
};
function token(fields={}){
  const body=encode({alg:'RS256',kid:'test'})+'.'+encode({email:env.OWNER,aud:[env.ACCESS_AUD],iss:env.ISSUER,exp:Date.now()/1000+600,sub:'uid',...fields});
  return body+'.'+sign('sha256',Buffer.from(body),privateKey).toString('base64url');
}
function fixture(t){
  t.mock.method(globalThis,'fetch',async url=>{
    if(url===env.ISSUER+'/cdn-cgi/access/certs')return Response.json({keys:[{kid:'test',...publicKey.export({format:'jwk'})}]});
    if(url.includes('oauth2.googleapis.com'))return Response.json({access_token:'fixture-access',refresh_token:'fixture-refresh'});
    if(url.endsWith('/profile'))return Response.json({emailAddress:'team@example.com'});
    throw Error('Unexpected network');
  });
  const e={...env,STORE:fakeStore(),GMAIL_ID:'test',GMAIL_SECRET:'fixture'};
  e.STORE.put('initial.json',JSON.stringify({products:[],senders:[{email:'team@example.com',provider:'Gmail',id:'s'}]}));
  const run=(path,data={},jwt=token(),override={})=>worker.fetch(new Request(origin+'/api/'+path,{method:'POST',
    headers:{Origin:origin,'Cf-Access-Jwt-Assertion':jwt,'X-AliceMail':'1','Content-Type':'application/json',...override},body:JSON.stringify(data)}),e);
  return {e,run};
}
test('Access, owner, expiry, audience and same-origin checks',async t=>{
  const {run}=fixture(t);
  for(const jwt of ['',token({email:'other@example.com'}),token({exp:1}),token({aud:['other']})])assert.equal((await run('load',{},jwt)).status,401);
  assert.equal((await run('save',{},token(),{Origin:'https://outside.example.com'})).status,403);
  assert.equal((await run('load')).status,200);
});
const good={email:'a@example.com',kind:'personal',list:'A',permission_date:'2025-01-01',permission_source:'form',permission_status:'granted'};
test('Eligibility requires source, permission, past date and valid address',()=>{
  assert(eligible(good));
  for(const item of [{email:''},{kind:'unknown'},{permission_date:'2026-02-30'},{permission_date:'2999-01-01'},{permission_source:''},{permission_status:'pending'},
    {suppressed:true},{hard_bounce:true},{complaint:true},{unsubscribed:true}])assert(!eligible({...good,...item}));
});
test('Encrypted persistent workspace and optimistic concurrency',async t=>{
  const {e,run}=fixture(t),state=await (await run('load')).json();
  const w=state.w;
  w.contacts.push(good,{email:'',origin:'file.csv'},{...good,email:'team@example.com',kind:'corporate'});
  w.campaigns.push({status:'Borrador',kind:'personal',audience:'A',eligibleCount:42});
  w.designs.push({html:'á'.repeat(50000)});
  assert.equal((await run('save',state)).status,200);
  assert.equal((await run('save',state)).status,409);
  assert(!(await e.STORE.get('workspace-v1').text()).includes('example.com'));
  const result=await (await run('load')).json();
  assert.equal(result.w.campaigns[0].eligibleCount,1);assert.equal(result.w.contacts[1].permission_status,'pending');
  assert.equal(result.w.contacts[1].origin,'file.csv');assert.equal(result.w.designs[0].html.length,50000);
  result.w.campaigns[0].status='En curso';assert.equal((await run('save',result)).status,400);
});
test('Suppressions persist across duplicate imports',async t=>{
  const {run}=fixture(t),{w}=await (await run('load')).json(),old={contacts:[{...good,unsubscribed:true}]};
  assert.throws(()=>validate(w,old));w.contacts.push({...good});validate(w,old);assert(!eligible(w.contacts[0]));
  w.contacts.push({...good});assert.throws(()=>validate(w,old));
});
test('OAuth PKCE, single-use callback, encrypted tokens and disconnect',async t=>{
  const {e,run}=fixture(t),params={email:'team@example.com',provider:'Gmail'};
  const auth=new URL((await (await run('start',params)).json()).url);
  assert.equal(auth.searchParams.get('code_challenge_method'),'S256');
  assert.equal(auth.searchParams.get('redirect_uri'),origin+'/api/callback');
  assert.equal((await worker.fetch(new Request(legacy+'/api/callback?code=test&state='+auth.searchParams.get('state'),{headers:{'Cf-Access-Jwt-Assertion':token()}}),e)).status,403);
  assert.equal((await worker.fetch(new Request(legacy+'/api/start',{method:'POST',headers:{Origin:legacy,'Cf-Access-Jwt-Assertion':token(),'X-AliceMail':'1','Content-Type':'application/json'},body:JSON.stringify(params)}),e)).status,403);
  const callback=()=>worker.fetch(new Request(origin+'/api/callback?code=test&state='+auth.searchParams.get('state'),{headers:{'Cf-Access-Jwt-Assertion':token()}}),e);
  assert.equal((await callback()).status,303);assert.equal((await callback()).status,400);
  const status=await (await run('status')).json();
  assert(status.boxes[0].linked);assert(!JSON.stringify(status).includes('fixture-'));
  assert.equal((await run('mail',{...params,op:'check'})).status,200);
  await run('disconnect',params);assert.equal((await run('mail',{...params,op:'check'})).status,401);
});
test('No outbound mail action, no unregistered mailbox, no emails sent to the model',async t=>{
  const {run}=fixture(t);
  await assert.rejects(mailbox(env,{email:'a@example.com',provider:'Microsoft',op:'send'}));
  assert.equal((await run('mail',{email:'other@example.com',provider:'Gmail',op:'list'})).status,400);
  await assert.rejects(assistant({AI:{}},{step:'write',brief:good.email}),/direcciones/);
});
test('Token records are bound to storage key',async()=>{
  const e={...env,STORE:fakeStore()};e.STORE.put('b',await box(e,'a',{token:'demo'}));await assert.rejects(box(e,'b'));
});

test('GitHub device authorization stores only encrypted token, enforces interval and owner',async t=>{
  const {e,run}=fixture(t);
  let polls=0;
  t.mock.method(globalThis,'fetch',async (url,opt)=>{
    if(url.endsWith('/certs'))return Response.json({keys:[{kid:'test',...publicKey.export({format:'jwk'})}]});
    if(url.endsWith('/device/code'))return Response.json({device_code:'device-fixture-private',user_code:'ABCD-EFGH',verification_uri:'https://github.com/login/device',interval:5,expires_in:900});
    if(url.endsWith('/oauth/access_token')){polls++;return Response.json({access_token:'fixture-github-private',scope:'read:user'})}
    if(url==='https://api.github.com/user')return Response.json({login:'eddyflores100-lang'});
    throw Error('Unexpected network');
  });
  assert.equal((await run('github-device',{op:'start'},token({email:'other@example.com'}))).status,401);
  const start=await (await run('github-device',{op:'start'})).json();
  assert.equal(start.userCode,'ABCD-EFGH');assert(!JSON.stringify(start).includes('device-fixture'));
  assert.equal((await (await run('github-device',{op:'poll'})).json()).status,'pending');assert.equal(polls,0);
  const realNow=Date.now();t.mock.method(Date,'now',()=>realNow+6000);
  const linked=await (await run('github-device',{op:'poll'})).json();
  assert.equal(linked.status,'linked');assert(!JSON.stringify(linked).includes('fixture-github'));
  const key='link/GitHub/'+Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('app'))).toString('base64url');
  assert.equal((await box(e,key)).value.access,'fixture-github-private');
  assert(!(await e.STORE.get(key).text()).includes('fixture-github'));
});

test('Gumroad catalog credential is never returned, accepts read-only calls and unlinks',async t=>{
  const {e,run}=fixture(t);const credential='fixture-valid-gumroad-credential-123456789';
  t.mock.method(globalThis,'fetch',async(url,opt)=>{
    if(url.endsWith('/certs'))return Response.json({keys:[{kid:'test',...publicKey.export({format:'jwk'})}]});
    assert.equal(url,'https://api.gumroad.com/v2/products');assert.equal(opt.headers.Authorization,'Bearer '+credential);assert.equal(opt.method,undefined);
    return Response.json({success:true,products:[{name:'Fixture',short_url:'https://example.com',published:true,sales_count:1}]});
  });
  assert.equal((await run('gumroad-connect',{op:'connect',credential},token({email:'other@example.com'}))).status,401);
  const data=await (await run('gumroad-connect',{op:'connect',credential})).json();
  assert.deepEqual(data,{ok:true,published:1});
  const status=await (await run('status')).json();assert.equal(status.tools.Gumroad.linked,true);assert(!JSON.stringify(status).includes(credential));
  const data2=await (await run('resources',{provider:'Gumroad'})).json();assert.equal(data2.items.length,1);assert(!JSON.stringify(data2).includes(credential));
  const key='link/Gumroad/'+Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('app'))).toString('base64url');
  assert(!(await e.STORE.get(key).text()).includes(credential));
  assert.equal((await run('gumroad-connect',{op:'disconnect'})).status,200);
  assert.equal((await (await run('status')).json()).tools.Gumroad.linked,false);
});

test('Agent profile, single approval and key checks never expose credential',async t=>{
  const {e,run}=fixture(t),credential='fixture-groq-credential-123456';
  t.mock.method(globalThis,'fetch',async(url,opt)=>{
    if(url.endsWith('/certs'))return Response.json({keys:[{kid:'test',...publicKey.export({format:'jwk'})}]});
    assert.equal(url,'https://api.groq.com/openai/v1/models');
    assert.equal(opt.method,'GET');assert.equal(opt.headers.Authorization,'Bearer '+credential);
    return Response.json({data:[]});
  });
  assert.equal((await run('integrations',{op:'connect',id:'groq',credential})).status,403);
  assert.equal((await run('integrations',{op:'profile',id:'groq',alias:'Ada',avatar:'mint'})).status,200);
  assert.equal((await run('integrations',{op:'request_approve',id:'groq'})).status,200);
  const x=await (await run('integrations',{op:'connect',id:'groq',credential})).json();
  const agent=x.items.find(p=>p.id==='groq');assert.equal(agent.alias,'Ada');assert.equal(agent.avatar,'mint');assert.equal(agent.check.status,'catalog_reachable');assert(!JSON.stringify(x).includes(credential));
  assert(!(await e.STORE.get('integration-registry-v1').text()).includes(credential));
  const revoked=await (await run('integrations',{op:'revoke',id:'groq'})).json();assert.equal(revoked.items.find(p=>p.id==='groq').configured,false);
});
test('Commercial history is owner-only and independent from audiences',async t=>{
  const {e,run}=fixture(t);
  e.STORE.put('commercial-history-summary-v1.json',JSON.stringify({schema:1,crmCount:398,mailCount:546}));
  e.STORE.put('commercial-history-crm-v1.json',JSON.stringify([{group:'Gumroad',name:'Fixture'},{group:'Hotmart',name:'Other'}]));
  assert.equal((await run('commercial-history',{},token({email:'visitor@example.com'}))).status,401);
  const rows=await (await run('commercial-history',{kind:'crm',group:'Gumroad'})).json();
  assert.equal(rows.count,1);assert.equal(rows.items[0].name,'Fixture');
  const {w}=await (await run('load')).json();assert.equal(w.contacts.length,0);
});

test('Operational CRM edits only management fields and keeps original email evidence',async t=>{
  const {e,run}=fixture(t);
  e.STORE.put('commercial-history-crm-v2.json',JSON.stringify([{id:'crm-1',name:'Fixture',group:'Gumroad',status:'Interesado',followup:'2027-01-05'}]));
  e.STORE.put('commercial-history-recipients-v3.json',JSON.stringify([{email:'fixture@example.com',groups:['Gumroad'],count:2,lastDate:'2027-01-01'}]));
  e.STORE.put('commercial-history-mail-v3.json',JSON.stringify([{subject:'Fixture',recipients:['fixture@example.com'],group:'Gumroad'}]));
  e.STORE.put('commercial-history-dashboard-v2.json',JSON.stringify({recipientCount:1,crmCount:1,mailCount:2}));
  assert.equal((await run('crm-registry',{kind:'recipients'},token({email:'visitor@example.com'}))).status,401);
  const rows=await (await run('crm-registry',{kind:'recipients',term:'fixture'})).json();assert.equal(rows.count,1);
  assert.equal((await run('crm-registry-edit',{kind:'recipients',id:rows.items[0].id,email:'other@example.com',status:'No contactar',note:'No insistir',followup:''})).status,200);
  const updated=(await (await run('crm-registry',{kind:'recipients'})).json()).items[0];assert.equal(updated.email,'fixture@example.com');assert.equal(updated.status,'No contactar');assert.equal(updated.note,'No insistir');
  assert.equal((await run('crm-registry-edit',{kind:'mail',id:'mail-1',status:'Ganado'})).status,400);
  const dash=await (await run('operational-dashboard')).json();assert.equal(dash.crmStatus.Interesado,1);
  assert.equal((await (await run('load')).json()).w.contacts.length,0);
});

test('CRM folders and exact Ecuador day filters preserve send history',async t=>{
  const {e,run}=fixture(t);
  const crm=[{id:'crm-1',name:'Hot',status:'Interesado',group:'AliceLabs',followup:'2027-01-05'},{id:'crm-2',name:'Bounce',status:'Rebote',group:'Gumroad'},{id:'crm-3',name:'Cold',status:'Invitación enviada',group:'Hotmart'}];
  e.STORE.put('commercial-history-crm-v2.json',JSON.stringify(crm));
  e.STORE.put('commercial-history-mail-v3.json',JSON.stringify([{date:'2027-01-01T02:00:00Z',group:'AliceLabs'},{date:'2027-01-01T22:30:00Z',group:'AliceLabs'}]));
  const a=await (await run('crm-registry',{kind:'crm',folder:'bounces'})).json();assert.equal(a.count,1);assert.equal(a.items[0].status,'Rebote');assert.equal(a.folders.hot,1);assert.equal(a.folders.revisit,1);
  const b=await (await run('crm-registry',{kind:'mail',date:'2026-12-31'})).json();assert.equal(b.count,1);
});

test('Manual replies require authenticated primary Gmail, original inbox sender and explicit confirmation; duplicate denied',async t=>{
  const {e,run}=fixture(t),email=env.OWNER,params={provider:'Gmail',email};
  e.STORE.put('initial.json',JSON.stringify({products:[],senders:[{...params,id:'owner'},{provider:'Gmail',email:'other@example.com',id:'other'}]}));
  let sent=0;
  t.mock.method(globalThis,'fetch',async(url,opt)=>{
    if(url.endsWith('/certs'))return Response.json({keys:[{kid:'test',...publicKey.export({format:'jwk'})}]});
    if(url.includes('oauth2.googleapis.com'))return Response.json({access_token:'test',refresh_token:'refresh',scope:'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send'});
    if(url.endsWith('/profile'))return Response.json({emailAddress:email});
    if(url.includes('/messages/received?')||url.includes('/messages/second?'))return Response.json({id:url.includes('/second?')?'second':'received',threadId:url.includes('/second?')?'thread-2':'thread-1',labelIds:['INBOX'],payload:{headers:[{name:'From',value:'Customer <customer@example.net>'},{name:'Subject',value:'Question'},{name:'Message-ID',value:'<id@example.net>'}]}});
    if(url.endsWith('/messages/send')){sent++;let msg=JSON.parse(opt.body);assert.equal(msg.threadId,'thread-1');assert.match(Buffer.from(msg.raw,'base64url').toString(),/To: customer@example.net/);return Response.json({id:'sent-1'})}
    throw Error('Unexpected network '+url);
  });
  assert.equal((await run('start',{provider:'Gmail',email:'other@example.com',reply:true})).status,403);
  const start=await (await run('start',{...params,reply:true})).json();
  const auth=new URL(start.url);assert.match(auth.searchParams.get('scope'),/gmail.send/);
  const cb=await worker.fetch(new Request(origin+'/api/callback?code=test&state='+auth.searchParams.get('state'),{headers:{'Cf-Access-Jwt-Assertion':token()}}),e);assert.equal(cb.status,303);
  const status=await (await run('status')).json();assert.equal(status.boxes[0].replyReady,true);assert.equal(status.boxes[1].replyReady,false);
  const reply={...params,id:'received',to:'customer@example.net',body:'Thanks for contacting us.',confirm:true};
  assert.equal((await run('manual-reply',{...reply,confirm:false})).status,400);
  assert.equal((await run('manual-reply',{...reply,to:'unrelated@example.net'})).status,403);
  assert.equal((await run('manual-reply',reply)).status,200);
  assert.equal((await run('manual-reply',reply)).status,429);assert.equal((await run('manual-reply',{...reply,id:'second'})).status,429);assert.equal(sent,1);
});

test('Microsoft primary account replies to one inbox sender; other accounts and altered recipients denied',async t=>{
  const {e}=fixture(t);e.OWNER='owner@gmail.com';e.MICROSOFT_ID='test';e.MICROSOFT_SECRET='fixture';
  const email='owner@hotmail.com',params={provider:'Microsoft',email};
  e.STORE.put('initial.json',JSON.stringify({products:[],senders:[{...params,id:'owner'},{provider:'Microsoft',email:'other@hotmail.com',id:'other'}]}));
  const jwt=token({email:e.OWNER});
  const run=(path,data={})=>worker.fetch(new Request(legacy+'/api/'+path,{method:'POST',headers:{Origin:legacy,'Cf-Access-Jwt-Assertion':jwt,'X-AliceMail':'1','Content-Type':'application/json'},body:JSON.stringify(data)}),e);
  let sent=0;
  t.mock.method(globalThis,'fetch',async(url,opt)=>{
    if(url.endsWith('/certs'))return Response.json({keys:[{kid:'test',...publicKey.export({format:'jwk'})}]});
    if(url.includes('login.microsoftonline.com'))return Response.json({access_token:'fixture-ms',refresh_token:'fixture-refresh',scope:'Mail.Read Mail.Send User.Read'});
    if(url.includes('/me?$select'))return Response.json({mail:email});
    if(url.includes('/messages/received?'))return Response.json({from:{emailAddress:{address:'customer@example.net'}},replyTo:[],conversationId:'thread-ms',isDraft:false,internetMessageHeaders:[]});
    if(url.endsWith('/messages/received/reply')){sent++;assert.equal(JSON.parse(opt.body).comment,'Thanks.');return new Response(null,{status:202})}
    throw Error('Unexpected network '+url);
  });
  assert.equal((await run('start',{provider:'Microsoft',email:'other@hotmail.com',reply:true})).status,403);
  const auth=new URL((await (await run('start',{...params,reply:true})).json()).url);assert.match(auth.searchParams.get('scope'),/Mail.Send/);
  assert.equal((await worker.fetch(new Request(legacy+'/api/callback?code=test&state='+auth.searchParams.get('state'),{headers:{'Cf-Access-Jwt-Assertion':jwt}}),e)).status,303);
  const status=await(await run('status')).json();assert.equal(status.boxes[0].replyReady,true);assert.equal(status.boxes[1].replyReady,false);
  const reply={...params,id:'received',to:'customer@example.net',body:'Thanks.',confirm:true};
  assert.equal((await run('manual-reply',{...reply,to:'other@example.net'})).status,403);
  assert.equal((await run('manual-reply',reply)).status,200);
  assert.equal((await run('manual-reply',reply)).status,429);assert.equal(sent,1);
});

test('Hostinger corporate replies require opt-in and exact inbound sender; duplicate and unrelated send denied',async t=>{
  const {e}=fixture(t);const email='contacto@alicelabs.site',params={provider:'Hostinger',email},other='admin@alicelabs.site';
  e.STORE.put('initial.json',JSON.stringify({products:[],senders:[{...params,id:'corp'},{provider:'Hostinger',email:other,id:'admin'}]}));
  const key='link/Hostinger/'+Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email))).toString('base64url');
  e.STORE.put(key,await box(e,key,{access:'fixture-host'}));
  const run=(path,data={})=>worker.fetch(new Request(legacy+'/api/'+path,{method:'POST',headers:{Origin:legacy,'Cf-Access-Jwt-Assertion':token(),'X-AliceMail':'1','Content-Type':'application/json'},body:JSON.stringify(data)}),e);
  let sent=0;
  t.mock.method(globalThis,'fetch',async(url,opt)=>{
    if(url.endsWith('/certs'))return Response.json({keys:[{kid:'test',...publicKey.export({format:'jwk'})}]});
    if(url.endsWith('/api/v1/me'))return Response.json({data:{mailboxes:[{address:email,resourceId:'corp-id'}]}});
    if(url.endsWith('/messages/5'))return Response.json({data:{uid:5,path:'INBOX',subject:'Inquiry',messageId:'<id@example.net>',from:{address:'customer@example.net'}}});
    if(url.endsWith('/messages/5/source'))return new Response('From: customer@example.net\r\nSubject: Inquiry\r\n\r\nHello');
    if(url.endsWith('/corp-id/send')){sent++;const body=JSON.parse(opt.body);assert.deepEqual(body.to,['customer@example.net']);assert.deepEqual(body.inReplyTo,{uid:5,folder:'INBOX'});return new Response(null,{status:204})}
    throw Error('Unexpected network '+url);
  });
  const reply={...params,id:'5',to:'customer@example.net',body:'Thanks.',confirm:true};
  assert.equal((await run('manual-reply',reply)).status,403);
  assert.equal((await run('manual-hostinger-enable',{provider:'Hostinger',email:other,confirm:true})).status,403);
  assert.equal((await run('manual-hostinger-enable',{...params,confirm:true})).status,200);
  const status=await(await run('status')).json();assert.equal(status.boxes[0].replyReady,true);assert.equal(status.boxes[1].replyReady,false);
  assert.equal((await run('manual-reply',{...reply,to:'other@example.net'})).status,403);
  assert.equal((await run('manual-reply',reply)).status,200);
  assert.equal((await run('manual-reply',reply)).status,429);assert.equal(sent,1);
});
