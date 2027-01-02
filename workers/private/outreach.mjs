// AliceMail. The timer only reads mail and prepares internal recommendations.
// Dispatch is exclusively a private, reviewed API operation.
const oneDay=86400000;
const now=()=>new Date().toISOString();
const str=(v,n=200)=>String(v??'').trim().slice(0,n);
const normalize=v=>str(v,320).toLowerCase();
const emails=text=>[...new Set((String(text||'').match(/[\w.+%-]+@[\w.-]+\.[a-z]{2,}/ig)||[]).map(normalize))];
const address=text=>emails(text).at(-1)||'';
const safeLink=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}};
const protectedStatus=/^(no contactar|no interesado|rebote|perdido|baja|queja|archivado)$/i;
const respondedStatus=/^(respondió|interesado|oportunidad|afiliado confirmado|ganado)$/i;
const stamp='outreach-inbox-v1',journal='outreach-journal-v1',connection='outreach-ml-v1';
const idValid=v=>/^\d{1,32}$/.test(String(v||''));
export function classifyInbound(m){
  const who=address(m.from),text=[m.subject,String(m.body||'').split(/\r?\n(?:>|On .*wrote:|El .*escribió:|From:|De:)/i)[0]].join(' ').slice(0,3500);
  if(m.type==='Posible rebote'||/mailer-daemon|postmaster@/i.test(m.from)){
    const failed=String(m.body||'').match(/(?:final-recipient|original-recipient):\s*(?:rfc822;)?\s*<?([\w.+%-]+@[\w.-]+\.[a-z]{2,})/i);
    return {email:normalize(failed?.[1]),kind:'Rebote',action:'Revisar dirección',hold:true};
  }
  if(/no[-_.]?reply|notifications?@/i.test(who)||/out of office|respuesta autom[aá]tica|automatic reply/i.test(m.subject))return {email:who,kind:'Automático',action:'Revisar manualmente',hold:true};
  if(/(?:no (?:quiero recibir|me (?:escrib|contact)|envi[eé]n)|darme de baja|elimin(?:a|en)me|deseo la baja|^baja\b|\bunsubscribe\b|remove me|stop (?:sending|emailing)|do not contact|no estoy interesad|not interested|descadastrar)/i.test(text))
    return {email:who,kind:'No contactar',action:'Excluir y revisar',hold:true};
  if(!who)return {email:'',kind:'Sin identificar',action:'Verificar origen',hold:true};
  return {email:who,kind:m.type==='Posible respuesta'?'Respuesta':'Mensaje',action:/precio|propuesta|presupuesto|quote|demo|interested|cotiza/i.test(text)?'Revisar oportunidad':'Revisar conversación',hold:true};
}
async function readJSON(e,key,def=[]){
  const f=await e.STORE.get(key);return f?await f.json():def;
}
async function crmData(e,api){
  const edits=(await api.box(e,'commercial-crm-edits-v1'))?.value||{};
  const rows=await readJSON(e,'commercial-history-crm-v2.json');
  const result=new Map();
  for(const [i,r] of rows.entries()){
    const c={...r,...edits[r.id||'crm-'+(i+1)]};
    for(const email of emails(c.email)){
      const prev=result.get(email);
      if(!prev||protectedStatus.test(c.status)||(!protectedStatus.test(prev.status)&&respondedStatus.test(c.status)))result.set(email,c);
    }
  }
  return result;
}
export async function scan(e,w,api,only){
  const {box,putEncrypted,mailbox}=api;
  const old=await box(e,stamp),prior=old?.value||{boxes:[],holds:{},items:[]};
  const boxes=[],holds={...prior.holds},items=[...prior.items],seen=new Set(items.map(x=>x.key));
  const known=new Set([...w.contacts.map(c=>normalize(c.email)),...(await crmData(e,api)).keys()]);
  for(const s of w.senders){
    if(only&&s.id!==only){const m=prior.boxes.find(x=>x.id===s.id);boxes.push(m||{id:s.id,provider:s.provider,status:'Pendiente'});continue}
    const state={id:s.id,provider:s.provider,checked:now(),status:'Pendiente',total:0,unread:0,replies:0,bounces:0,blocks:0};
    boxes.push(state);
    try{
      if(!await api.linked(e,s))continue;
      const r=await mailbox(e,{...s,op:'list',summary:true});
      state.status='Lectura verificada';state.total=r.items.length;
      for(const m of r.items){
        const from=address(m.from),key=await api.hash(s.email+'|'+m.id);
        if(m.unread)state.unread++;
        if(m.type==='Posible respuesta')state.replies++;
        if(m.type==='Posible rebote')state.bounces++;
        if(seen.has(key))continue;
        if(!m.body&&(known.has(from)||m.type==='Posible rebote')){
          try{m.body=(await mailbox(e,{...s,op:'message',id:m.id})).body}catch{}
        }
        const info=classifyInbound(m);
        if(info.kind==='No contactar')state.blocks++;
        if(info.email&&info.hold){
          const oldHold=holds[info.email];
          if(!oldHold||!protectedStatus.test(oldHold.kind))holds[info.email]={kind:info.kind,at:now(),sender:s.id};
        }
        if(known.has(from)||m.type!=='Otro'||info.kind==='No contactar'){
          items.unshift({...info,key,sender:s.id,subject:str(m.subject,160),at:m.date||now()});
          seen.add(key);
        }
      }
    }catch(err){
      const code=String(err.message).match(/respondió (\d+)/)?.[1];
      state.reason=code?'HTTP '+code:/cpu|limit|subrequest/i.test(err.message)?'Límite temporal':/timeout|abort/i.test(err.message)?'Tiempo de espera':err.status===401?'Permiso caducado':'Revisar conexión';
      state.status=err.status===401||err.status===403||['401','403','400'].includes(code)?'Reautorizar':'Error de lectura';
    }
  }
  const record={boxes,holds,items:items.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,250),at:now()};
  api.requireThat(await putEncrypted(e,stamp,record,old?.etag||''),'Otra revisión acaba de terminar. Actualiza.',409);
  return record;
}
export function followups(w,state,crm,deliveries){
  const suggestions=[];
  for(const c of w.contacts){
    const email=normalize(c.email),old=crm.get(email),hold=state.holds[email];
    const last=deliveries.find(x=>x.recipients?.includes(email)&&x.status==='sent');
    const identity={email,name:str([c.first_name,c.last_name].filter(Boolean).join(' ')||c.company||email),sender:last?.sender||''};
    if(!email)continue;
    if(hold||protectedStatus.test(old?.status)||respondedStatus.test(old?.status)){
      suggestions.push({...identity,reason:hold?.kind||old.status,action:'Pausado'});continue;
    }
    if(!last)continue;
    const campaign=w.campaigns.find(x=>x.id===last.campaign),next=campaign?.sequence?.[last.step+1];
    if(!next||campaign.audience!==c.list||campaign.kind!==c.kind)continue;
    const at=Date.parse(last.sentAt||last.at)+oneDay*Math.max(1,next.day-campaign.sequence[last.step].day);
    if(!Number.isFinite(at))continue;
    suggestions.push({...identity,reason:next.subject,action:at<=Date.now()?'Revisar hoy':'Esperar',date:new Date(at).toISOString(),campaign:last.campaign,step:last.step+1});
  }
  for(const [email,c] of crm){
    if(!c.followup||protectedStatus.test(c.status)||respondedStatus.test(c.status)||state.holds[email]||suggestions.some(x=>x.email===email))continue;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(c.followup))continue;
    suggestions.push({email,name:str(c.name),date:c.followup,reason:str(c.next||c.product),action:'Revisar CRM'});
  }
  return suggestions.sort((a,b)=>(a.date||'z').localeCompare(b.date||'z')).slice(0,150);
}
export async function scheduledReview(e,api,only){
  const {value:w}=await api.workspace(e);
  const state=await scan(e,w,api,only);
  // No identities, subjects, tokens, senders or message bodies in the operational pulse.
  await e.STORE.put('outreach-pulse-v1.json',JSON.stringify({time:state.at,checks:state.boxes.map(s=>({provider:s.provider,status:s.status,reason:s.reason}))}));
}
const places={
  quito:['Quito',-0.1807,-78.4678,'EC'],guayaquil:['Guayaquil',-2.1709,-79.9224,'EC'],bogota:['Bogotá',4.711,-74.0721,'CO'],
  lima:['Lima',-12.0464,-77.0428,'PE'],miami:['Miami',25.7617,-80.1918,'US'],houston:['Houston',29.7604,-95.3698,'US'],
  mexico:['Ciudad de México',19.4326,-99.1332,'MX'],madrid:['Madrid',40.4168,-3.7038,'ES'],saopaulo:['São Paulo',-23.5505,-46.6333,'BR']
};
async function publicData(url,max=1000000,xml=false){
  const r=await fetch(url,{headers:{Accept:xml?'application/rss+xml, application/xml, text/xml':'application/json','User-Agent':'AliceMail/2.0 (https://alicelabs.site/)'},redirect:'error',signal:AbortSignal.timeout(9000)});
  if(!r.ok||Number(r.headers.get('content-length'))>max)throw Error('Fuente no disponible');
  const reader=r.body.getReader(),decoder=new TextDecoder();let buf='',size=0;
  while(true){
    const {done,value}=await reader.read();if(done)break;
    if((size+=value.length)>max){await reader.cancel();throw Error('Respuesta demasiado grande')}
    buf+=decoder.decode(value,{stream:true});
  }
  buf+=decoder.decode();return xml?buf:JSON.parse(buf);
}
async function weather(e,key){
  const [city,lat,lon]=places[key],k='outreach-weather/'+key,stored=await readJSON(e,k,null);
  if(stored?.until>Date.now())return stored.rows;
  const url='https://api.met.no/weatherapi/locationforecast/2.0/compact?lat='+lat+'&lon='+lon;
  const t=(await publicData(url)).properties.timeseries.slice(0,12);
  const temp=t[0].data.instant.details.air_temperature,mm=t.reduce((a,x)=>a+(x.data.next_1_hours?.details?.precipitation_amount||0),0);
  const rows=[{name:city+' · '+temp+' °C',url:'https://www.yr.no/en/forecast/daily-table/'+lat+','+lon,signal:mm.toFixed(1)+' mm previstos en 12 h · '+t[0].time}];
  await e.STORE.put(k,JSON.stringify({rows,until:Date.now()+3600000}));
  return rows;
}
function publicCompany(x){
  const email=normalize(x.email);
  return {name:str(x.name||x.login,110),url:safeLink(x.html_url),website:safeLink(x.blog),signal:str(x.description||x.location||'Perfil de organización',155),
    email:/^(info|contact|contacto|ventas|sales|hello|hola|office|business|partnerships|partners|comercial|marketing|press|support|soporte)@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)?email:'',company:true};
}
async function organizations(term){
  const result=await publicData('https://api.github.com/search/users?per_page=5&q='+encodeURIComponent(term.split(/\s+/)[0]+' type:org'));
  const orgs=result.items.filter(x=>x.type==='Organization'&&/^[\w-]{1,64}$/.test(x.login));
  const settled=await Promise.allSettled(orgs.map(x=>publicData('https://api.github.com/orgs/'+encodeURIComponent(x.login))));
  return orgs.map((org,i)=>publicCompany(settled[i].value||org));
}
export async function radar(e,b,api){
  const term=str(b.term,75),q=encodeURIComponent(term);
  api.requireThat(term.length>=2&&!/[@\x00-\x1f]/.test(term)&&Object.hasOwn(places,b.city),'Elige una ciudad y un término de negocio público.');
  const [city,,,cc]=places[b.city];
  const tasks={
    'GDELT':async()=>((await publicData('https://api.gdeltproject.org/api/v2/doc/doc?mode=artlist&format=json&timespan=7d&maxrecords=8&query='+q)).articles||[]).map(x=>({name:x.title,url:x.url,signal:x.domain+' · '+x.seendate})),
    'Google News':async()=>{
      const language=cc==='US'?'en':cc==='BR'?'pt':'es',edition=cc==='US'?'en':cc==='BR'?'pt-419':'es-419';
      const xml=await publicData('https://news.google.com/rss/search?q='+q+'+when%3A7d&hl='+language+'&gl='+cc+'&ceid='+cc+'%3A'+edition,1800000,true);
      if(!xml.includes('<rss'))throw Error('RSS no disponible');
      return xml.split('<item>').slice(1,7).map(part=>{
        const get=k=>(part.split('<'+k+'>')[1]||'').split('</'+k+'>')[0].replace(/&amp;/g,'&').replace(/&quot;/g,'"');
        return {name:get('title'),url:get('link'),signal:get('pubDate')};
      });
    },
    'DEV Community':async()=>{
      const tag=term.toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,28);
      if(!tag)return [];
      return (await publicData('https://dev.to/api/articles?per_page=5&tag='+tag)).map(a=>({name:a.title,url:a.url,signal:a.public_reactions_count+' reacciones'}));
    },
    'Bluesky':async()=>((await publicData('https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?limit=6&sort=latest&q='+q)).posts||[]).map(x=>({name:str(x.record.text,140),url:'https://bsky.app/profile/'+encodeURIComponent(x.author.did)+'/post/'+encodeURIComponent(x.uri.split('/').pop()),signal:'Publicación · '+x.record.createdAt})),
    'Hacker News':async()=>(await publicData('https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=5&query='+q)).hits.map(x=>({name:x.title,url:'https://news.ycombinator.com/item?id='+x.objectID,signal:x.points+' puntos'})),
    'npm':async()=>(await publicData('https://registry.npmjs.org/-/v1/search?size=4&text='+q)).objects.map(x=>({name:x.package.name,url:x.package.links.npm,signal:x.downloads?.monthly?x.downloads.monthly+' descargas mensuales':'Paquete relacionado'})),
    'GitHub':()=>organizations(term),
    'ROR':async()=>((await publicData('https://api.ror.org/v2/organizations?query='+q)).items||[]).filter(x=>x.status==='active').slice(0,6).map(x=>({
      name:x.names?.find(n=>n.types.includes('ror_display'))?.value||x.names?.[0]?.value,
      url:x.id,company:true,website:safeLink(x.links?.find(a=>a.type==='website')?.value),signal:x.locations?.[0]?.geonames_details?.country_name||'Organización'})),
    'Banco Mundial':async()=>{
      const v=(await publicData('https://api.worldbank.org/v2/country/'+cc+'/indicator/IT.NET.USER.ZS?format=json&mrnev=1'))[1]?.[0];
      return v?.value==null?[]:[{name:v.country.value+' · población que usa internet',url:'https://data.worldbank.org/indicator/IT.NET.USER.ZS?locations='+cc,signal:Number(v.value).toFixed(1)+' % · '+v.date}];
    },
    'MET Norway':()=>weather(e,b.city)
  };
  const result=await Promise.allSettled(Object.values(tasks).map(f=>f()));
  const unique=new Set(),items=[],sources=[];
  Object.keys(tasks).forEach((source,i)=>{
    let count=0;
    for(const x of result[i].value||[]){
      const url=safeLink(x.url);if(!url||!x.name||unique.has(url))continue;
      unique.add(url);count++;
      items.push({...x,url,name:str(x.name),signal:str(x.signal),source});
    }
    sources.push({source,count,ok:result[i].status==='fulfilled'});
  });
  return {term,city,at:now(),items,sources};
}

export function recommend(products,feed,commerce=[]){
  const tokenize=t=>new Set(str(t,350).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/[a-z0-9]{3,}/g)||[]);
  const key=url=>str(url,500).replace(/\/$/,'').toLowerCase();
  const byUrl=new Map(products.map(p=>[key(p.url),p]));
  for(const p of commerce)if(p.url&&!byUrl.has(key(p.url)))byUrl.set(key(p.url),{name:p.name,url:p.url,brand:'Gumroad',sales:null});
  const rows=[...byUrl.values()].map(p=>{
    const totals=commerce.find(x=>key(p.url)===key(x.url));
    const words=tokenize([p.name,p.benefit,p.brand].join(' '));
    const hits=(feed?.items||[]).filter(x=>[...tokenize(x.name)].some(t=>words.has(t)&&!['pro','for','the','para','con','and','los','las','alicelabs'].includes(t)));
    const query=[...tokenize(feed?.term)].filter(x=>words.has(x));
    const paid=Number(p.sales)||0,downloads=Number(p.downloads)||0,orders=totals?.sales??null;
    return {name:p.name,url:p.url,orders,sales:p.sales??null,downloads,signals:hits.length,matched:query.length,refs:hits.slice(0,3),
      score:query.length*5+Math.min(5,hits.length)+Math.min(3,Math.log2(1+paid)*2)+Math.min(2,Math.log2(1+(+orders||0)))+Math.min(1,downloads),
      angle:query.length||hits.length?'Relacionar el caso de uso con el tema investigado y medir respuestas.':downloads&&!paid?'Probar una guía de inicio y medir descargas gratuitas.':paid||orders?'Explicar una aplicación concreta y medir compras confirmadas.':'Probar la propuesta con un grupo pequeño y medir interés.'};
  });
  return rows.sort((a,b)=>b.score-a.score).slice(0,10);
}
async function ml(token,path,method='GET',payload,check){
  const r=await fetch('https://connect.mailerlite.com/api'+path,{method,redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+token,Accept:'application/json','Content-Type':'application/json'},
    body:payload===undefined?undefined:JSON.stringify(payload)});
  check(r.ok,'MailerLite respondió '+r.status+'. Revisa el plan, remitente, grupo y credencial.',409);
  if(r.status===204)return {};
  const text=await r.text();
  return text?JSON.parse(text):{};
}
const compare=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
async function groupMembers(fetchML,group,check){
  const members=new Set();
  let cursor='';
  for(let n=0;n<10;n++){
    const result=await fetchML('/groups/'+group+'/subscribers?filter[status]=active&limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''));
    check(Array.isArray(result.data),'No se pudieron verificar los suscriptores.');
    for(const c of result.data){
      check(c.status==='active'&&c.email,'Hay estados de suscripción sin verificar.');
      members.add(normalize(c.email));
    }
    cursor=result.meta?.next_cursor;
    if(!cursor){
      check(!result.links?.next,'Hay suscriptores sin verificar. Divide el grupo.');
      return [...members].sort();
    }
  }
  check(false,'Usa grupos de hasta 1.000 suscriptores verificables.');
}
const isBlocked=(email,crm,state)=>!!state.holds[email]||protectedStatus.test(crm.get(email)?.status)||respondedStatus.test(crm.get(email)?.status);
export async function dispatchPlan(w,b,items,state,crm,api){
  const check=api.requireThat,c=w.campaigns.find(c=>c.id===b.campaign),step=b.step;
  check(c&&c.status==='Borrador'&&Number.isInteger(step)&&step>=0&&step<3,'Elige un borrador y un paso.');
  const m=c.sequence?.[step]||(!step&&{sender:c.sender,subject:c.name,designId:c.emailDesign});
  const d=w.designs.find(d=>d.kind==='email'&&d.id===m?.designId);
  const sender=w.senders.find(x=>x.email===m?.sender);
  check(d?.html&&sender&&c.audience&&m?.subject,'Completa diseño, asunto, lista y remitente en la campaña.');
  check(idValid(b.group)&&['personal','corporate'].includes(c.kind),'Elige un grupo verificado y el tipo de audiencia.');
  check(!/[\r\n]/.test(m.subject+sender.name+sender.email)&&m.subject.length<=255,'Asunto o remitente no válido.');
  check(!items.some(x=>x.campaign===c.id&&x.step===step&&x.status!=='not_sent'),'Este paso ya se tramitó o está en revisión.',409);
  const previous=step?items.find(x=>x.campaign===c.id&&x.step===step-1&&x.status==='sent'):null;
  if(step){
    check(previous&&Date.now()-Date.parse(previous.sentAt||previous.at)>=oneDay*Math.max(1,m.day-c.sequence[step-1].day),'Espera el envío confirmado y el intervalo previsto antes del seguimiento.');
  }
  const selected=w.contacts.filter(a=>a.kind===c.kind&&a.list===c.audience);
  const recipients=[...new Set(selected.filter(api.eligible).map(x=>normalize(x.email)).filter(email=>
    !isBlocked(email,crm,state)&&(!previous||previous.recipients.includes(email))&&!w.senders.some(x=>x.email===email)))].sort();
  check(recipients.length>0,'No hay destinatarios habilitados. Revisa consentimiento, respuestas y exclusiones.');
  check(recipients.length<=1000,'Divide la audiencia en grupos más pequeños.');
  let html=d.html;
  check(html.length<=250000&&!/<(?:script|form|iframe|object|embed)\b|\bon[a-z]+\s*=|javascript\s*:/i.test(html),'Revisa el HTML de la campaña.');
  html=html.replaceAll('{{unsubscribe_url}}','{$unsubscribe}').replaceAll('{{first_name}}','{$name}').replaceAll('{{company}}','{$company}');
  check(/<a\b[^>]*href\s*=\s*["']\{\$unsubscribe\}["'][^>]*>\s*[^<\s]/i.test(html)&&!html.includes('{{'),'Incluye el enlace de baja visible y revisa los campos sin resolver.');
  const payload={type:'regular',name:str(c.name+' · '+(step+1),250),groups:[String(b.group)],emails:[{subject:m.subject,from_name:sender.name,from:sender.email,reply_to:sender.email,content:html}]};
  const key=await api.hash(JSON.stringify([c.id,step,c.kind,c.audience,payload,recipients]));
  return {key,payload,sender,recipients,excluded:selected.length-recipients.length,subject:m.subject};
}
async function dispatch(e,w,b,api,fetchML){
  const check=api.requireThat,isSend=b.op==='dispatch';
  if(isSend)check(b.confirm===true&&b.purpose===true&&typeof b.ticket==='string','Confirma el alcance y envío de esta campaña.',403);
  const saved=await api.box(e,journal),rows=saved?.value||[];
  const cursor=await api.box(e,stamp),state=cursor?.value||{holds:{},boxes:[]};
  const plan=await dispatchPlan(w,b,rows,state,await crmData(e,api),api);
  const preview=async()=>check(compare(await groupMembers(fetchML,b.group,check),plan.recipients),'El grupo activo de MailerLite no coincide exactamente con los elegibles de AliceMail. Revisa el grupo antes de enviar.',409);
  await preview();
  const fingerprint=await api.hash(plan.key+'|'+b.group+'|'+await api.hash(await api.token()));
  if(!isSend){
    const expires=Date.now()+600000;
    return {ticket:await api.hash(fingerprint+'|'+expires),expires,sender:plan.sender.email,count:plan.recipients.length,excluded:plan.excluded,
      subject:plan.subject,members:plan.recipients,html:plan.payload.emails[0].content};
  }
  check(Number.isSafeInteger(b.expires)&&b.expires>Date.now()&&b.expires<=Date.now()+600000&&await api.hash(fingerprint+'|'+b.expires)===b.ticket,'Repite la vista previa. El contenido, grupo o sesión cambió.',409);
  const past=[...new Set(rows.filter(x=>x.campaign===b.campaign&&x.status==='sent').map(x=>x.sender))];
  for(const email of past)if(email!==plan.sender.email){
    const sender=w.senders.find(s=>s.email===email);
    check(sender,'Falta el buzón del paso anterior.');
    const result=await scan(e,w,api,sender.id);
    check(result.boxes.find(x=>x.id===sender.id)?.status==='Lectura verificada','Revisa el buzón del paso anterior.');
  }
  const checked=await scan(e,w,api,plan.sender.id);
  check(checked.boxes.find(x=>x.id===plan.sender.id)?.status==='Lectura verificada','Comprueba primero la lectura de este buzón.');
  const revalidate=async()=>{
    const {value:latest}=await api.workspace(e);
    const current=(await api.box(e,stamp)).value;
    const next=await dispatchPlan(latest,b,rows,current,await crmData(e,api),api);
    check(next.key===plan.key,'Cambió la audiencia o el borrador. Repite la revisión.',409);
    await preview();
  };
  await revalidate();
  const entry={id:crypto.randomUUID(),at:now(),status:'locked',step:b.step,campaign:b.campaign,subject:plan.subject,
    recipients:plan.recipients,sender:plan.sender.email,group:b.group,key:plan.key};
  let revision=saved?.etag||'';
  async function save(){
    const obj=await api.putEncrypted(e,journal,[entry,...rows],revision);
    check(obj,'Otro envío cambió el registro. Verifica el historial antes de repetir.',409);revision=obj.etag;
  }
  await save();
  let submitted=false;
  try{
    const campaign=(await fetchML('/campaigns','POST',plan.payload)).data;
    check(idValid(campaign?.id)&&campaign.status==='draft','MailerLite no confirmó el borrador.');
    entry.external=String(campaign.id);entry.status='prepared';
    await save();
    await revalidate();
    check(b.expires>Date.now(),'La revisión venció antes del envío.');
    submitted=true;
    await fetchML('/campaigns/'+entry.external+'/schedule','POST',{delivery:'instant'});
    entry.status='accepted';await save();
    return {status:entry.status,id:entry.external};
  }catch(err){
    entry.status=submitted?'unknown':'not_sent';await save();
    check(!submitted,'No se confirmó el envío. Se bloqueó la repetición. Verifica MailerLite y actualiza las métricas.',409);
    throw err;
  }
}
export async function desk(e,w,b,api){
  const check=api.requireThat;
  if(b.op==='radar'){
    const feed=await radar(e,b,api);
    await api.putEncrypted(e,'outreach-feed-v1',feed);return feed;
  }
  if(b.op==='last-radar')return {feed:(await api.box(e,'outreach-feed-v1'))?.value};
  if(b.op==='products'){
    const feed=(await api.box(e,'outreach-feed-v1'))?.value;
    let rows=[],live=false;
    try{rows=await api.resources(e,'Gumroad');live=true}catch{}
    return {rank:recommend(w.products,feed,rows),feed,live,asOf:w.asOf,fetched:now(),count:rows.length};
  }
  if(b.op==='monitor'){
    check(typeof b.enabled==='boolean'&&e.MONITOR,'Monitor no disponible.');
    const prev=await api.box(e,'outreach-monitor');
    const id=crypto.randomUUID();
    check(await api.putEncrypted(e,'outreach-monitor',{enabled:b.enabled,id},prev?.etag||''),'Actualiza el estado del monitor.',409);
    if(b.enabled){
      try{await e.MONITOR.create({id,params:{key:id}})}
      catch{const current=await api.box(e,'outreach-monitor');if(current?.value.id===id)await api.putEncrypted(e,'outreach-monitor',{enabled:false,id},current.etag);check(false,'No se pudo iniciar la revisión.',409)}
    }
    return {enabled:b.enabled};
  }
  const token=async()=>e.MAILERLITE_TOKEN||(await api.box(e,connection))?.value?.token;
  if(b.op==='connect'){
    check(!e.MAILERLITE_TOKEN&&typeof b.credential==='string'&&/^[!-~]{16,4096}$/.test(b.credential),'Revisa el token o la configuración existente.');
    const groups=await ml(b.credential,'/groups?limit=1','GET',undefined,check);
    check(Array.isArray(groups?.data),'No se pudo validar la cuenta.');
    await api.putEncrypted(e,connection,{token:b.credential});return {ok:true};
  }
  if(b.op==='disconnect'){
    check(!e.MAILERLITE_TOKEN,'La credencial se administra en el Worker.');
    await e.STORE.delete(connection);return {ok:true};
  }
  const t=await token();
  const fetchML=(path,method,payload)=>{check(t,'Conecta primero MailerLite.');return ml(t,path,method,payload,check)};
  if(b.op==='groups'){
    const r=await fetchML('/groups?limit=100');
    return {groups:r.data.map(x=>({id:String(x.id),name:x.name,count:x.active_count}))};
  }
  if(['preview','dispatch'].includes(b.op))return dispatch(e,w,b,{...api,token},fetchML);
  const saved=await api.box(e,journal),rows=saved?.value||[];
  if(b.op==='metrics'){
    const row=rows.find(r=>r.id===b.id);
    check(row&&idValid(row.external)&&['accepted','unknown','sent','prepared'].includes(row.status),'No hay campaña externa para consultar.');
    const report=(await fetchML('/campaigns/'+row.external)).data;
    check(report&&String(report.id)===row.external,'La campaña externa no coincide.');
    const s=report.stats||{};
    if(report.status==='sent'){row.status='sent';row.sentAt=row.sentAt||now()}
    row.metrics={status:report.status,sent:s.sent,opens:s.unique_opens_count,clicks:s.unique_clicks_count,bounces:s.hard_bounces_count,unsubscribed:s.unsubscribes_count,updated:now()};
    check(await api.putEncrypted(e,journal,rows,saved.etag),'Vuelve a actualizar.',409);return row.metrics;
  }
  check(['scan','status'].includes(b.op),'Acción no admitida.');
  let state=(await api.box(e,stamp))?.value||{boxes:[],holds:{},items:[]};
  if(b.op==='scan'){
    check(!b.only||w.senders.some(s=>s.id===b.only),'Buzón desconocido.');
    state=await scan(e,w,api,b.only);
  }
  const crm=await crmData(e,api);
  return {monitor:!!(await api.box(e,'outreach-monitor'))?.value?.enabled,at:state.at,boxes:state.boxes,items:state.items,blocked:Object.keys(state.holds).filter(k=>protectedStatus.test(state.holds[k].kind)).length,
    followups:followups({...w,contacts:w.contacts.filter(api.eligible)},state,crm,rows),connected:!!t,
    history:rows.slice(0,60).map(({recipients,key,...r})=>({...r,count:recipients.length}))};
}
