import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {eligible} from '../workers/private/index.mjs';
import {classifyInbound,followups,scan,desk,scheduledReview,recommend,radar} from '../workers/private/outreach.mjs';
const contact={email:'team@example.org',kind:'corporate',list:'B',permission_date:'2025-01-01',permission_status:'granted',permission_source:'web'};
const s={id:'m',provider:'Gmail',name:'Test',email:'a@example.net'};
const msg={id:'1',type:'Posible respuesta',subject:'Re: offer',from:'Team <team@example.org>',body:'How much?',unread:true};
const getWorkspace=()=>({contacts:[contact],senders:[s],campaigns:[{id:'a',status:'Borrador',name:'Offer',audience:'B',kind:'corporate',
  sequence:[{day:1,sender:s.email,subject:'Hi',designId:'dd'},{day:4,sender:s.email,subject:'Follow up',designId:'dd'}]}],
  designs:[{id:'dd',kind:'email',html:'<p>Hi</p><a href="{{unsubscribe_url}}">Unsubscribe</a>'}]});
function setup(t,options={}){
  const files=new Map(),calls=[],w=getWorkspace();
  const e={MAILERLITE_TOKEN:'test',STORE:{get:key=>files.has(key)?{json:()=>JSON.parse(files.get(key))}:null,put:(key,text)=>files.set(key,text)}};
  const api={hash:async v=>createHash('sha256').update(v).digest('hex'),box:async(e,k)=>structuredClone(files.get(k)),linked:async()=>true,workspace:async()=>({value:w}),eligible,
    async putEncrypted(e,key,value,etag){
      const old=files.get(key);
      if(etag!==undefined&&(old?.etag||'')!==etag)return null;
      const next={etag:crypto.randomUUID(),value:structuredClone(value)};files.set(key,next);return next;
    },
    requireThat(x,msg){if(!x)throw Error(msg)},
    mailbox:async(e,b)=>{assert.equal(b.op,'list');return {items:options.messages||[]}}
  };
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert(url.startsWith('https://connect.mailerlite.com/api/'));
    const path=url.split('/api/')[1];calls.push(path);
    if(path.includes('subscribers?'))return Response.json({data:[{email:options.email||contact.email,status:'active'}]});
    if(path==='campaigns'){
      const b=JSON.parse(init.body);assert.deepEqual(b.groups,['201']);assert.equal(b.emails[0].from,s.email);assert.match(b.emails[0].content,/\{\$unsubscribe\}/);
      if(options.mutate)w.contacts[0]={...contact,unsubscribed:true};
      return Response.json({data:{id:'22',status:'draft'}});
    }
    if(path==='campaigns/22/schedule'){
      if(options.timeout)throw Error('timeout');
      return new Response(null,{status:204});
    }
    if(path==='campaigns/22')return Response.json({data:{id:'22',status:'sent',stats:{unique_clicks_count:1}}});
    throw Error('Unexpected request');
  });
  const run=(op,x={})=>desk(e,w,{op,campaign:'a',step:0,group:'201',...x},api);
  const confirm=async()=>{const {ticket,expires}=await run('preview');return {ticket,expires,confirm:true,purpose:true}};
  return {run,confirm,e,w,api,files,calls};
}
test('No dispatch without exact group, consent and explicit approval',async t=>{
  const {run,confirm,w,calls}=setup(t);
  const ok=await confirm();
  await assert.rejects(run('dispatch',{...ok,confirm:false}),/Confirma/);
  await assert.rejects(run('dispatch',{...ok,expires:1}),/Repite/);
  w.contacts[0]={...contact,hard_bounce:true};await assert.rejects(run('dispatch',ok),/destinatarios/);
  assert(!calls.includes('campaigns'));
});
test('Unsuitable group blocks the delivery before any write',async t=>{
  const {run,calls}=setup(t,{email:'other@example.org'});await assert.rejects(run('preview'),/grupo activo/);assert(!calls.includes('campaigns'));
});
test('New suppression after the remote draft blocks scheduling',async t=>{
  const {run,calls,confirm}=setup(t,{mutate:true});await assert.rejects(run('dispatch',await confirm()),/destinatarios/);
  assert(!calls.includes('campaigns/22/schedule'));
});
test('Duplicate and early follow-up denied, provider receipt distinct from sending',async t=>{
  const {run,confirm,calls}=setup(t);const ok=await confirm();
  assert.equal((await run('dispatch',ok)).status,'accepted');
  await assert.rejects(run('dispatch',ok),/tramitó/);
  const status=await run('status');assert(!JSON.stringify(status).includes(contact.email));
  const m=await run('metrics',{id:status.history[0].id});assert.equal(m.clicks,1);
  await assert.rejects(run('preview',{step:1}),/intervalo/);
  assert.equal(calls.filter(x=>x.endsWith('/schedule')).length,1);
});
test('No retry after ambiguous provider timeout',async t=>{
  const {run,confirm}=setup(t,{timeout:true});const ok=await confirm();
  await assert.rejects(run('dispatch',ok),/bloqueó/);await assert.rejects(run('dispatch',ok),/tramitó/);
});
test('A reply or opt out between preview and launch stops the sequence',async t=>{
  const {run,confirm,calls}=setup(t,{messages:[{...msg,body:'Remove me please.'}]});
  await assert.rejects(run('dispatch',await confirm()),/destinatarios/);
  assert(!calls.includes('campaigns'));assert.equal((await run('status')).blocked,1);
});
test('Repeated inbox checks deduplicate and only expose aggregate health to the timer pulse',async t=>{
  const {e,w,api,files,calls}=setup(t,{messages:[msg]});await scheduledReview(e,api);
  assert(!files.get('outreach-pulse-v1.json').includes('@'));
  const state=await scan(e,w,api);assert.equal(state.items.length,1);assert(!calls.length);
  assert.equal(followups(w,state,new Map(),[])[0].action,'Pausado');
});
test('Distinguishes a DSN from the mailbox reporting a bounce',()=>{
  const m=classifyInbound({from:'postmaster@example.net',body:'Final-Recipient: rfc822; team@example.org'});
  assert.equal(m.email,'team@example.org');assert.equal(m.kind,'Rebote');
});
test('Product suggestions keep free downloads separate from sales',()=>{
  const [p]=recommend([{name:'Studio',url:'https://example.org',sales:0,downloads:2}],{term:'studio',items:[{name:'studio'}]});
  assert.equal(p.sales,0);assert.equal(p.signals,1);assert.equal(p.orders,null);
});
test('Radar tolerates partial failures, extracts only public organization role accounts',async t=>{
  const {e,api}=setup(t);
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('/search/users'))return Response.json({items:[{type:'Organization',login:'test'},{type:'Organization',login:'other'}]});
    if(url.includes('/orgs/'))return Response.json({html_url:'https://github.com/'+url.split('/').pop(),name:'A',email:url.endsWith('test')?'sales@example.org':'john@example.org'});
    throw Error('unavailable');
  });
  const result=await radar(e,{term:'salon',city:'quito'},api);assert.equal(result.items.length,2);
  assert.equal(result.items[1].email,'');assert.equal(result.items[0].email,'sales@example.org');
  assert(result.sources.some(s=>!s.ok));
});

test('Cannot transfer prior draft approval to a new sender, campaign subject or recipient',async t=>{
  const {run,confirm,w,calls}=setup(t),approval=await confirm();
  w.campaigns[0].sequence[0].subject='New content';
  await assert.rejects(run('dispatch',approval),/Repite/);
  assert(!calls.includes('campaigns'));
});
test('CRM opt out stops a contact even when imported permission is still granted',async t=>{
  const {run,files,calls}=setup(t);
  files.set('commercial-history-crm-v2.json',JSON.stringify([{email:contact.email,status:'No contactar'}]));
  await assert.rejects(run('preview'),/destinatarios/);
  assert.equal(calls.length,0);
});
test('A previous sender must be readable before a second sender can continue a sequence',async t=>{
  const {w,files,run,confirm,calls}=setup(t);
  const b={...s,id:'b',email:'second@example.net'};
  w.senders.push(b);w.campaigns[0].sequence[1].sender=b.email;
  files.set('outreach-journal-v1',{etag:'1',value:[{campaign:'a',status:'sent',step:0,recipients:[contact.email],sentAt:'2025-01-02',sender:s.email}]});
  const p=await run('preview',{step:1});assert.equal(p.sender,b.email);
  w.senders.shift();
  await assert.rejects(run('dispatch',{step:1,confirm:true,purpose:true,ticket:p.ticket,expires:p.expires}),/buzón del paso anterior/);
  assert(!calls.includes('campaigns'));
});
test('Monitoring can be paused without revoking a mailbox or sending a message',async t=>{
  const {run,e,calls}=setup(t);e.MONITOR={create:async()=>true};
  assert.equal((await run('monitor',{enabled:true})).enabled,true);
  assert.equal((await run('status')).monitor,true);
  await run('monitor',{enabled:false});assert.equal((await run('status')).monitor,false);assert(!calls.length);
});
