'use strict';
const privateOrigin='https://alicemail.pages.dev/admin', isPrivate=location.origin==='https://alicemail.alicelabs.space'||(location.origin==='https://alicemail.pages.dev'&&/^\/admin\/?$/.test(location.pathname));
const kinds=[['personal','Personal'],['corporate','Corporativo']];
const typeName=k=>kinds.find(a=>a[0]===k)?.[1]||'Sin clasificar';
const validMail=s=>typeof s==='string'&&s.length<255&&/^[^\s@<>]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(s);
const recipients=c=>data.contacts.filter(x=>c.audience&&x.list===c.audience&&x.kind===c.kind&&eligible(x));
let loaded=false,revision,queue=Promise.resolve(),lastChange=0,dirty=false,kindFilter='',copyFrom;
let statusInfo,boxId='',messages=[],verified=new Set(),resourcesList=[],signals=[],termUsed='',proposal,selectedProduct=0,targetId='';
function reach(){
  $('#reach').textContent=recipients({kind:val('campaignKind'),audience:val('campaignAudience')}).length+' contactos elegibles';
}
async function request(path,params={}){
  if(!isPrivate)throw Error('Abre Mi espacio para usar este servicio.');
  let r;
  try{
    r=await fetch('/api/'+path,{method:'POST',redirect:'error',cache:'no-store',
      headers:{'Content-Type':'application/json','X-AliceMail':'1'},body:JSON.stringify(params)});
  }catch{throw Error('Comprueba la red o vuelve a identificarte en otra pestaña.')}
  if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Sesión caducada o servicio no disponible.');
  const result=await r.json();
  if(!r.ok)throw Error(result.error||'Fallo de conexión.');
  return result;
}
async function boot(){
  if(isPrivate){
    $('#pageContent').innerHTML=note('Abriendo tu espacio privado…');
    try{
      const {w,etag}=await request('load');
      Object.assign(own,w);revision=etag;
    }catch(e){
      $('#pageContent').innerHTML=note(esc(e.message)+' <a href="/">Volver a entrar</a>');return;
    }
  }
  loaded=true;route=currentRoute();render();
}
function queueSave(){
  if(!isPrivate||!loaded)return;
  const version=++lastChange,snapshot=structuredClone(own),bar=$('#sync');
  dirty=true;bar.hidden=false;bar.textContent='Guardando…';
  queue=queue.then(async()=>{
    try{
      revision=(await request('save',{w:snapshot,etag:revision})).etag;
      if(lastChange!==version)return;
      dirty=false;bar.hidden=true;toast('Guardado en tu espacio privado.');
    }catch(e){
      if(lastChange===version)bar.innerHTML='Sin guardar · '+esc(e.message)+' '+btn('Reintentar','retry','small');
    }
  });
}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true}});
window.addEventListener('pageshow',e=>{if(isPrivate&&e.persisted)location.reload()});
const creds=s=>({provider:s.provider,email:s.email});
const boxStatus=s=>statusInfo?.boxes.find(b=>b.email===s.email);
const boxName=s=>s.provider==='Microsoft'?'Outlook / Hotmail':s.provider;
const external=(url,label)=>safeURL(url)?`<a class="more" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(label)} ${icon('ArrowUpRight',15)}</a>`:esc(label);
function safeURL(s){
  try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}
}
function afterRender(){
  if(route==='outreach')loadOutreach();
  const pulse=$('#mailPulse');
  if(pulse&&isPrivate&&!example)refreshMailPulse(pulse);
  if(!$('#operationalDashboard'))updateNavCounters();
  const results=$('#commercialResults');if(results&&!example)refreshCommercialResults(results);
  const dashboard=$('#operationalDashboard');if(dashboard&&!example)refreshOperationalDashboard(dashboard);
  const registryCRM=$('#crmRegistry');if(registryCRM&&!example)renderCRMRegistry(registryCRM);
  const history=$('#commercialHistory');if(history&&isPrivate&&!example)refreshCommercialHistory(history);
  const audit=$('#recoveryAudit');if(audit&&isPrivate&&!example)refreshRecoveryAudit(audit);
  const node=$('#services');
  if(node&&!example)refreshStatus(node);
  const registry=$('#integrationRegistry');if(registry&&!example)refreshIntegrationRegistry(registry);
}
async function refreshStatus(node){
  try{
    await queue;
    const forMail=route==='senders';
    const [info,readings]=await Promise.all([request('status'),
      forMail?deskCall('status').then(mailReadings).catch(()=>null):null]);
    if(!node.isConnected)return;
    statusInfo=info;
    if(!forMail){node.innerHTML=toolCards();return}
    latestReadings=readings;
    $('#mailboxTools').innerHTML=mailboxTools();
    updateMailboxes();
  }catch(e){if(node.isConnected)node.innerHTML=note(esc(e.message)+' '+btn('Actualizar','refresh'))}
}
// Provider authorization and the last observed inbox reading are separate.
const mailReadings=snapshot=>new Map(snapshot.boxes.map(row=>[row.id,row]));
let latestReadings=null,mailSearch='',mailProvider='',mailState='';
function resetMailboxFilters(){
  mailSearch='';mailProvider='';mailState='';
}
function mailboxTools(){
  const providers=[...new Map(data.senders.map(s=>[s.provider,boxName(s)])).entries()];
  if(!latestReadings&&['read','review'].includes(mailState))mailState='';
  const states=[['','Todos los estados'],...(latestReadings?[['read','Lectura verificada'],['review','Lectura por revisar']]:[]),
    ...(!example?[['linked','Con autorización'],['unlinked','Sin autorización']]:[])];
  const options=([key,label],selected)=>`<option value="${esc(key)}" ${key===selected?'selected':''}>${esc(label)}</option>`;
  return (!latestReadings&&!example?note('No se pudo consultar el historial de lectura. Se muestran las autorizaciones. '+btn('Reintentar','refresh','small')):'')+
    `<div class="mail-tools card">
      <label class="search-field">${icon('Search',18)}
        <input id="mailSearch" aria-label="Buscar buzón" type="search" placeholder="Buscar por correo o nombre" value="${esc(mailSearch)}"></label>
      <select id="mailProvider" aria-label="Proveedor de correo"><option value="">Todos los proveedores</option>${providers.map(x=>options(x,mailProvider)).join('')}</select>
      ${example?'':`<select id="mailState" aria-label="Estado del buzón">${states.map(x=>options(x,mailState)).join('')}</select>`}
      <span id="mailCount" aria-live="polite">${num(data.senders.length)} de ${num(data.senders.length)}</span>
      <button class="more" data-action="mail-reset">${icon('RotateCcw',15)} Limpiar</button>
    </div>`;
}
function updateMailboxes(){
  mailSearch=$('#mailSearch').value;mailProvider=$('#mailProvider').value;mailState=$('#mailState')?.value||'';
  $('#services').innerHTML=senderCards();
}
function senders(){
  return head('Buzones',btn('Seguimiento','desk-inbox','','MailOpen')+btn('Bandeja','go:inbox','','Inbox')+btn('Añadir buzón','add-sender','primary','Plus'),
    example?'Abre Mi espacio para registrar un buzón y consultar DNS.':'Usa Probar para comprobar la conexión actual. En Seguimiento puedes revisar la lectura de todos los buzones.')+
    `<div id="mailboxTools">${example?mailboxTools():''}</div>
    <div id="services" class="tiles">${example?senderCards():note('Consultando conexiones…')}</div>`;
}
function senderCards(){
  const query=mailSearch.trim().toLowerCase();
  const rows=data.senders.filter(s=>{
    if(mailProvider&&mailProvider!==s.provider)return false;
    if(query&&![s.name,s.email].some(v=>v?.toLowerCase().includes(query)))return false;
    const read=latestReadings?.get(s.id)?.status==='Lectura verificada';
    if(mailState==='read'||mailState==='review')return mailState==='read'?read:!read;
    if(mailState==='linked'||mailState==='unlinked')return mailState==='linked'?!!boxStatus(s)?.linked:!boxStatus(s)?.linked;
    return true;
  });
  const counter=$('#mailCount');
  if(counter)counter.textContent=num(rows.length)+' de '+num(data.senders.length);
  return rows.map((s,i)=>{
    const b=boxStatus(s),ok=verified.has(s.email)&&b?.linked,reading=latestReadings?.get(s.id);
    return `<article class="card"><div class="panel-title"><span class="tile tone${i%4}">${icon('Mail')}</span>
      <span class="badge ${ok?'green':'amber'}">${example?'Ejemplo':ok?'Verificado':b?.linked?'Vinculado':b?.ready?'Por autorizar':'Falta configurar'}</span></div>
      <h2>${esc(s.name)}</h2><p>${esc(s.email)}</p>${s.email==='contacto@alicelabs.site'&&data.senders.some(x=>x.email==='legal@alicelabs.site')?'<small>Revisa el alias en Hostinger</small>':''}<small>${esc(boxName(s))}</small>
      ${latestReadings?`<div class="read-status"><span>${icon(reading?.status==='Lectura verificada'?'CheckCheck':'CircleDashed',16)} ${esc(reading?.status||'Sin revisar')}</span>
        ${reading?.reason?esc(reading.reason)+' · ':''}${reading?.checked?esc(deskDate(reading.checked)):''}</div>`:''}
      <div class="actions">${b?.linked?btn('Probar','check:'+s.id,'small primary')+btn('Abrir','openbox:'+s.id,'small')+
      (s.provider!=='Hostinger'?btn('Desvincular','unlink:'+s.id,'small'):'')+(b?.replyEligible?btn(b.replyReady?'Respuestas listas':'Autorizar respuestas','reply-activate:'+s.id,'small'):''):btn(b?.ready?'Autorizar':'Configurar','link:'+s.id,'small primary')}
      ${btn('DNS','dns:'+s.id,'small','ShieldCheck')}</div></article>`;
  }).join('')||(data.senders.length?empty('Search','No hay buzones con estos filtros',btn('Limpiar filtros','mail-reset','small')):empty('Mail','Registra un buzón'));
}
function addSender(){
  if(example)return workspace();
  showModal('Añadir buzón',`<div class="fields">${field('Correo','senderEmail','','email',true)}
    ${selectField('Proveedor','senderProvider',[['Gmail','Gmail / Google Workspace'],['Microsoft','Hotmail / Outlook'],['Hostinger','Hostinger']],'Hostinger','')}
    ${field('Nombre opcional','senderName')}</div>${note('Sin contraseñas en AliceMail. Después del registro podrás autorizar el acceso individual.')}`,'sender-save','Registrar');
  $('#senderEmail').oninput=()=>{
    const domain=val('senderEmail').split('@')[1]||'';
    $('#senderProvider').value=/^gmail\./i.test(domain)?'Gmail':/^(outlook|hotmail|live|msn)\./i.test(domain)?'Microsoft':'Hostinger';
  };
}
function saveSender(){
  const email=val('senderEmail').toLowerCase();
  if(!validMail(email))return toast('Revisa el correo.');
  if(data.senders.some(s=>s.email===email))return toast('El buzón ya existe.');
  data.senders.push({id:id(),name:val('senderName')||email.split('@')[0],email,provider:val('senderProvider')});
  finish('Registrado','senders');
}
function connections(){
  return head('Conexiones',btn('Actualizar','refresh','','RefreshCw'), 'Consulta productos, proyectos publicados y diseños. Los agentes no tienen acceso a publicar cambios externos.')+
    '<h2>Agentes · proveedores de IA</h2>'+note('Solicitudes individuales, presupuesto $0, comprobación de catálogo sin generar contenido.')+
    '<div id="integrationRegistry" class="tiles">'+(example?note('Disponible en Mi espacio.'):note('Consultando proveedores…'))+'</div>'+
    '<h2>Conexiones existentes</h2>'+
    `<div id="services" class="tiles">${example?toolCards():note('Consultando servicios…')}</div>`;
}
const agentColors=[['blue','Azul'],['violet','Violeta'],['amber','Ámbar'],['mint','Menta'],['rose','Rosa'],['slate','Pizarra']];
let registryItems=[];
const agentIdentity={gemini:['Nébula','Analiza y redacta contenido'],groq:['Rayo','Redacta respuestas rápidas'],openrouter:['Prisma','Consulta modelos de redacción'],cerebras:['Vector','Procesa textos extensos'],ollama:['Nexo','Trabaja con modelos de texto'],pollinations:['Píxel','Genera imágenes conceptuales'],higgsfield:['Luma','Crea recursos visuales'],flux:['Órbita','Diseña imágenes de producto'],sdxl:['Mosaico','Ilustra y crea composiciones'],qwenimage:['Tinta','Crea imágenes y texto visual'],zimage:['Zenit','Diseña imágenes editoriales'],hotmart:['Atlas','Consulta el catálogo de Hotmart']};
const agentName=p=>p.alias&&p.alias!==p.name?p.alias:(agentIdentity[p.id]?.[0]||p.name);
function agentAvatar(color,idx){
  return '<span class="agent-avatar avatar-'+esc(color||agentColors[idx%agentColors.length][0])+'" aria-hidden="true"><i class="agent-stud"></i><i class="agent-eye left"></i><i class="agent-eye right"></i><i class="agent-mouth"></i></span>';
}
async function refreshIntegrationRegistry(node,op='list',id,fields={}){
  try{
    const {items}=await request('integrations',{op,id,...fields});registryItems=items;
    if(!node.isConnected)return;
    const state={not_requested:'Sin autorizar',pending:'Pendiente',approved:'Aprobado',rejected:'Rechazado',revoked:'Revocado'};
    const checks={catalog_reachable:'Catálogo responde',authorization_failed:'Autorización fallida',unavailable:'No disponible',not_configured:'Sin credencial',unsupported:'Sin conector',credential_saved_unverified:'Guardada · prueba de generación no realizada'};
    node.innerHTML=items.map((p,i)=>{
      let main=btn('Autorizar','integration-request_approve:'+p.id,'small primary');
      if(p.approval==='pending')main=btn('Aprobar','integration-approve:'+p.id,'small primary');
      else if(p.approval==='approved')main=btn(p.configured?'Gestionar':'Conectar','integration-details:'+p.id,'small primary');
      const ready=p.configured&&p.check?.status==='catalog_reachable'&&p.approval==='approved';
      const status=ready?'Comprobado':p.configured?'Clave guardada':p.approval==='approved'?'Falta conectar':state[p.approval];
      return '<article class="agent-card employee-card"><div class="employee-head">'+agentAvatar(p.avatar,i)+'<div class="employee-name"><h2>'+esc(agentName(p))+'</h2><p>'+esc(p.name)+'</p><small>'+esc(agentIdentity[p.id]?.[1]||p.role)+'</small></div><span class="employee-status '+(ready?'ready':'waiting')+'" title="'+esc(status)+'" aria-label="'+esc(status)+'"><i></i></span></div><div class="employee-footer">'+btn('Editar','integration-edit:'+p.id,'small')+main+(p.approval==='approved'?btn('Revocar','integration-revoke:'+p.id,'small'):'')+'</div></article>';

    }).join('');
    return true;
  }catch(e){toast(e.message);if(op==='list'&&node.isConnected)node.innerHTML=note(esc(e.message)+' '+btn('Actualizar','refresh'));return false}
}
let navSummary=null;
function navigationCounter(key){
  const counts={campaigns:data.campaigns.length,audiences:data.contacts.length,inbox:messages.length||'—',senders:data.senders.length,studio:data.designs.length,crm:navSummary?.crmCount??'—',catalog:data.products.length};
  const value=counts[key];
  if(value===undefined)return '';
  return '<em data-nav-count="'+esc(key)+'">'+esc(typeof value==='number'?num(value):value)+'</em>'+(key==='crm'&&navSummary?.revisits?.overdueCount?'<em class="nav-overdue" title="Revisitas vencidas">'+num(navSummary.revisits.overdueCount)+'</em>':'');
}
function syncNavCounters(s){
  navSummary=s;
  for(const k of ['campaigns','audiences','inbox','senders','studio','crm','catalog']){
    const a=$('#sidebar a[href="#'+k+'"]');if(!a)continue;
    a.querySelectorAll('em').forEach(e=>e.remove());a.insertAdjacentHTML('beforeend',navigationCounter(k));
  }
}
function updateNavCounters(){
  if(example||!isPrivate)return;
  if(navSummary){syncNavCounters(navSummary);return}
  request('operational-dashboard').then(syncNavCounters).catch(()=>{});
}
function crmDate(value){
  const raw=String(value||'');if(!raw)return 'Sin fecha';
  if(/^\d{4}-\d\d-\d\d$/.test(raw))return raw.split('-').reverse().join('/');
  const d=new Date(raw);if(!Number.isFinite(d.getTime()))return raw;
  return new Intl.DateTimeFormat('es-EC',{timeZone:'America/Guayaquil',dateStyle:'short',timeStyle:'short'}).format(d);
}
function drillKpi(label,value,key){return '<button class="oper-kpi" data-action="crm-open:'+key+'"><span>'+esc(label)+'</span><b>'+esc(String(value))+'</b><small>Ver detalle ↗</small></button>'}
function activityChart(s){
  const end=new Date(),start=new Date(end.getTime()-(period-1)*86400000);
  const local=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Guayaquil',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
  const from=local(start),to=local(end),mapping=new Map((s.timeline||[]).map(r=>[r.date,r]));
  const days=Array.from({length:period},(_,i)=>{const date=local(new Date(start.getTime()+i*86400000));return mapping.get(date)||{date,mail:0,crm:0}});
  const max=Math.max(1,...days.map(d=>Math.max(d.mail,d.crm)));
  const marks=Array.from({length:period===7?7:6},(_,i)=>days[Math.round(i*(days.length-1)/(period===7?6:5))].date);
  const count=k=>days.reduce((sum,r)=>sum+r[k],0);
  return `<div class="activity-key">
    <span class="tone0"><i class="dot"></i>Correos enviados <b>${num(count('mail'))}</b></span>
    <span class="tone1"><i class="dot"></i>Fichas CRM <b>${num(count('crm'))}</b></span>
  </div>
  <div class="daily-bars" role="group" aria-label="Actividad diaria en Quito">${days.map(d=>{
    const label=esc(crmDate(d.date)+' · '+d.mail+' correos · '+d.crm+' fichas');
    return `<button data-action="crm-day:${esc(d.date)}" title="${label}" aria-label="${label}">
      <i style="height:${d.mail/max*100}%"></i><i style="height:${d.crm/max*100}%"></i>
    </button>`;
  }).join('')}${!count('mail')&&!count('crm')?'<div class="no-points">Sin registros en este período</div>':''}</div>
  <div class="daily-dates">${marks.map(x=>`<button data-action="crm-day:${esc(x)}" aria-label="Ver correos del ${esc(crmDate(x))}">${x.slice(8)}/${x.slice(5,7)}</button>`).join('')}</div>
  <small>Hora de Quito · Pulsa una fecha para ver los correos de ese día.</small>`;
}
async function refreshCommercialResults(node){
  try{
    const s=await request('operational-dashboard');if(!node.isConnected)return;syncNavCounters(s);
    const groups=Object.entries(s.mailGroups||{}).sort((a,b)=>b[1]-a[1]),max=Math.max(1,...groups.map(g=>g[1]));
    const status=s.crmStatus||{};
    const comparison=groups.map(([g,n])=>'<button class="result-row" data-action="crm-campaign:'+encodeURIComponent(g)+'"><span>'+esc(g==='AliceLabs'?'AliceLabs · trabajo y clientes':g)+'</span><b>'+num(n)+'</b><i style="width:'+Math.round(n/max*100)+'%"></i></button>').join('');
    const states=[['Interesados',status.Interesado||0,'hot'],['Respondieron',status['Respondió']||0,'hot'],['Rebotes',status.Rebote||0,'bounces'],['No interesados',status['No interesado']||0,'no-contact'],['Afiliados confirmados',status['Afiliado confirmado']||0,'hot']];
    node.innerHTML='<div class="metrics">'+[['Correos registrados',s.mailCount,'mail'],['Destinatarios únicos',s.recipientCount,'recipients'],['Rebotes CRM',status.Rebote||0,'bounces'],['Revisitas',s.revisits?.upcomingCount||0,'revisit']].map(([l,n,k])=>'<article class="card">'+drillKpi(l,num(n),k)+'</article>').join('')+'</div>'+
      '<div class="split"><section class="card"><h2>Volumen y actividad por día</h2>'+activityChart(s)+'</section><section class="card"><h2>Comparación por campaña</h2><p>Mensajes registrados, no contactos únicos.</p>'+comparison+'</section><section class="card"><h2>Resultados comerciales</h2><div class="facts">'+states.map(([l,n,k])=>drillKpi(l,num(n),k)).join('')+'</div><p>Estos estados provienen de fichas CRM, no son porcentajes de entrega ni ingresos.</p></section><section class="card"><h2>Medición y calidad</h2><div class="facts"><div>Aperturas<b>No medido</b></div><div>Clics<b>No medido</b></div><div>Entregas confirmadas<b>No medido</b></div><div>Ventas atribuidas<b>No verificadas</b></div></div>'+note('No se inventan aperturas, clics ni tasas. Los registros de Enviados no prueban recepción.')+'</section></div>';
  }catch(e){if(node.isConnected)node.innerHTML=note(esc(e.message)+' '+btn('Actualizar','refresh'))}
}
async function refreshOperationalDashboard(node){
  try{
    const s=await request('operational-dashboard');if(!node.isConnected)return;syncNavCounters(s);
    const totals=[
      ['Correos enviados',s.mailCount,'Historial de envíos','Send','crm-open:mail'],
      ['Destinatarios',s.recipientCount,'Correos únicos','Users','crm-open:recipients'],
      ['Respondieron',s.crmStatus['Respondió']||0,'Estado en el CRM','MessageSquareReply','crm-status:Respondió'],
      ['Rebotes',s.crmStatus.Rebote||0,'Estado en el CRM','ShieldAlert','crm-status:Rebote']
    ];
    const groups=Object.entries(s.crmGroups).map(([g,t])=>[g,Object.values(t).reduce((a,b)=>a+b,0)]).sort((a,b)=>b[1]-a[1]);
    const resources=[
      ['Contactos',data.contacts.length,'audiences','Users'],
      ['Campañas',data.campaigns.length,'campaigns','Megaphone'],
      ['Diseños',data.designs.length,'studio','Paintbrush'],
      ['Oportunidades',data.opportunities.length,'crm','Target']
    ];
    const campaigns=Object.entries(s.mailGroups||{}).sort((a,b)=>b[1]-a[1]).map(([g,n],i)=>{
      const info=s.crmGroups[g]||{},count=Object.values(info).reduce((a,b)=>a+b,0);
      return `<button class="recent-item tone${i%4}" data-action="crm-campaign:${encodeURIComponent(g)}">
        <span class="tile">${icon('Megaphone')}</span>
        <span class="truncate"><b>${esc(g)}</b><small>${num(count)} fichas · ${num(info.Rebote||0)} rebotes</small></span>
        <span class="recent-stat"><b>${num(n)}</b><small>Enviados</small></span>${icon('ChevronRight',15)}</button>`;
    }).join('');
    const revisits=(s.revisits?.items||[]).map(r=>`<div class="product-row"><span class="tile tone0">${icon('CalendarDays')}</span>
      <div><b>${esc(r.company)}</b><small>${esc([crmDate(r.date),r.status,r.next].filter(Boolean).join(' · '))}</small></div></div>`).join('');
    node.innerHTML=`<div class="metrics">${totals.map(([name,n,caption,ic,act],i)=>`<button class="card kpi tone${i}" data-action="${act}">
      <span class="kpi-name"><span class="tile">${icon(ic,17)}</span>${esc(name)}</span>
      <strong>${num(n)}</strong><span class="muted">${esc(caption)} ${icon('ArrowUpRight',14)}</span></button>`).join('')}</div>
      <div class="split">
        <section class="card mail-activity">
          <div class="panel-title"><h2>Actividad diaria</h2>${periodPicker()}</div>
          <div id="activityPlot">${activityChart(s)}</div>
        </section>
        ${distributionCard(groups,s.crmCount,true)}
      </div>
      <nav class="card workspace-counts" aria-label="Contenido de mi espacio">${resources.map(([label,value,key,ic])=>
        `<a href="#${key}">${icon(ic,17)} ${label} <b>${num(value)}</b></a>`).join('')}</nav>
      <div class="split">
        <section class="card recent"><div class="panel-title"><h2>Historial por campaña</h2>${moreLink('reports','Ver resultados')}</div>
          <div class="recent-rows">${campaigns||empty('Mail','Sin envíos registrados')}</div>
          <small>Aperturas y clics sin medir. El historial de envíos no confirma entregas.</small>
        </section>
        <section class="card"><div class="panel-title"><h2>Revisitas del CRM</h2>${iconBtn('ArrowUpRight','Ver revisitas','crm-open:revisit')}</div>
          <p>${num(s.revisits?.upcomingCount||0)} programadas · ${num(s.revisits?.overdueCount||0)} vencidas</p>${revisits}
          ${btn('Abrir CRM','go:crm','small')}</section>
        ${recentCampaigns()}${taskCard()}
      </div>`;
  }catch(e){if(node.isConnected)node.innerHTML=note(esc(e.message)+' '+btn('Actualizar','refresh'))}
}
let crmKind='recipients',crmPage=0,crmQuery='',crmGroup='',crmFolder='',crmStatus='',crmDay='',crmRows=[],crmStages=[];
function resetCRM(){crmKind='recipients';crmPage=0;crmQuery='';crmGroup='';crmFolder='';crmStatus='';crmDay=''}
function openCRMDestination(key,group='',date=''){
  resetCRM();if(['mail','recipients','crm'].includes(key))crmKind=key;else{crmKind='crm';crmFolder=key}crmGroup=group;crmDay=date;go('crm',true);
}
const crmFolders=[['hot','Calientes','Interés o respuesta','🔥'],['cold','Fríos / por revisar','Sin interés registrado','❄️'],['revisit','Revisitas','Seguimiento con fecha','📅'],['no-contact','No contactar','Negativas y exclusiones','⛔'],['bounces','Correos con rebote','Fallos documentados','⚠️'],['archive','Depurar / archivar','Revisión manual','📁']];

function crmColor(status){return ['Afiliado confirmado','Ganado'].includes(status)?'green':['Respondió','Interesado','Oportunidad','Respuesta recibida'].includes(status)?'blue':['Seguimiento','Por revisar','Respuesta automática'].includes(status)?'amber':['Rebote','No contactar','No interesado','Perdido','Aviso de entrega'].includes(status)?'red':'neutral'}
function crmBadge(status){return '<span class="crm-status '+crmColor(status)+'">'+esc(status||'Registrado en Enviados')+'</span>'}
async function renderCRMRegistry(node){
  try{
    const result=await request('crm-registry',{kind:crmKind,page:crmPage,term:crmQuery,group:crmGroup,folder:crmFolder,status:crmStatus,date:crmDay});if(!node.isConnected)return;crmRows=result.items;crmStages=result.stages;
    const tabs=[['recipients','Destinatarios'],['crm','Fichas comerciales'],['mail','Correos enviados'],['replies','Respuestas']];
    node.innerHTML='<div class="panel-title"><h2>Contactos y gestión comercial</h2><span class="badge green">Privado · '+num(result.count)+' registros</span></div><div class="filters">'+tabs.map(([k,l])=>'<button data-action="crm-tab:'+k+'" aria-pressed="'+(k===crmKind)+'">'+l+'</button>').join('')+'</div><div class="crm-folders">'+crmFolders.map(([k,l,desc,ic])=>'<button class="card crm-folder" data-action="crm-folder:'+k+'" aria-pressed="'+(crmFolder===k)+'"><span>'+ic+' '+esc(l)+'</span><strong>'+num(result.folders?.[k]||0)+'</strong><small>'+esc(desc)+'</small></button>').join('')+'</div><div class="actions">'+btn('Inicio del CRM','crm-home','small')+(crmFolder?'<span class="badge">'+esc(crmFolders.find(f=>f[0]===crmFolder)?.[1]||'')+'</span>':'')+(crmDay?'<span class="badge">'+esc(crmDate(crmDay))+'</span>':'')+'</div>'+
      '<div class="crm-status-filters">'+['Afiliado confirmado','Respondió','Interesado','Seguimiento','Rebote','No contactar','No interesado','Por revisar'].map(st=>'<button class="crm-status '+crmColor(st)+'" data-action="crm-status:'+esc(st)+'" aria-pressed="'+(crmStatus===st)+'">'+esc(st)+' · '+num(result.statusCounts?.[st]||0)+'</button>').join('')+'</div>'+
      '<div class="toolbar">'+field('Buscar','crmQuery',crmQuery,'search')+selectField('Campaña','crmGroup',['AliceLabs','Gumroad','Hotmart','Afiliación sin plataforma','Prospección por revisar','Sin clasificar','Otros'],crmGroup,'Todas')+btn('Buscar','crm-search','primary')+'</div>'+
      '<div class="scroll"><table class="crm-table"><thead><tr><th>Contacto / asunto</th><th>Campaña</th><th>Estado / envíos</th><th>Fecha real de contacto / envío</th><th>Próxima revisita</th><th>Acción</th></tr></thead><tbody>'+result.items.map(r=>{
        const name=['mail','replies'].includes(crmKind)?r.subject:r.name||r.email;
        return '<tr><td><b>'+esc(name)+'</b><small>'+esc(r.email||r.product||r.from||(r.recipients||[]).join(', '))+'</small></td><td>'+esc(r.group||(r.groups||[]).join(', '))+'</td><td>'+crmBadge(r.status)+(r.count?' · '+num(r.count)+' envíos':'')+'</td><td>'+esc(crmDate(r.date||r.lastDate))+'</td><td>'+esc(crmDate(r.followup))+'<small>'+esc(r.next||'')+'</small></td><td>'+(['mail','replies'].includes(crmKind)?btn('Ver conversación','crm-record:'+r.id,'small'):btn('Editar ficha','crm-edit:'+r.id,'small'))+'</td></tr>';
      }).join('')+'</tbody></table></div><div class="actions">'+(crmPage?btn('Anterior','crm-prev'):'')+'<span>Página '+(crmPage+1)+' · '+num(result.count)+' registros</span>'+((crmPage+1)*25<result.count?btn('Siguiente','crm-next'):'')+'</div>';
  }catch(e){if(node.isConnected)node.innerHTML=note(esc(e.message)+' '+btn('Actualizar','refresh'))}
}
function editCRMRecord(id){
  const r=crmRows.find(x=>x.id===id);if(!r)return;
  if(['mail','replies'].includes(crmKind)){
    const title=r.subject||'Conversación';
    showModal(title,'<p>'+esc(crmDate(r.date))+' · '+esc(r.source)+'</p><div id="conversationDetail">'+note('Cargando registros vinculados…')+'</div>','crm-back','Volver al CRM');
    const n=$('#conversationDetail');
    request('crm-conversation',{kind:crmKind,id:r.id}).then(result=>{
      if(!n.isConnected)return;
      n.innerHTML='<h3>Envíos originales</h3>'+result.sent.map(x=>'<article class="card"><b>'+esc(x.subject)+'</b><p>'+esc(crmDate(x.date))+' · '+esc(x.sourceId)+'</p><small>'+esc((x.recipients||[]).join(', '))+'</small></article>').join('')+'<h3>Respuestas relacionadas · '+num(result.replies.length)+'</h3>'+(result.replies.map(x=>'<article class="card">'+crmBadge(x.status)+'<h3>'+esc(x.subject)+'</h3><p>'+esc(x.from)+' · '+esc(crmDate(x.date))+'</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(x.excerpt||'Texto no disponible')+'</pre><small>'+esc(x.original)+'</small>'+(x.url?external(x.url,'Abrir mensaje original'):'')+'</article>').join('')||note('No se encontró una respuesta enlazada en los buzones revisados. No equivale a una entrega confirmada.'));
    }).catch(e=>{if(n.isConnected)n.textContent=e.message});return;
  }
  showModal(r.name||r.email, '<p>'+esc(r.email||r.product||'')+'</p>'+selectField('Estado','crmStage',crmStages,r.status||'Registrado en Enviados','')+
    field('Próxima revisita','crmFollow',r.followup||'','date')+field('Próxima acción','crmNext',r.next||'','textarea')+field('Nota','crmNote',r.note||r.response||'','textarea')+
    note('La evidencia original se conserva. No activa envíos.'),'crm-save:'+id,'Guardar ficha');
}
function commercialHistory(){return isPrivate&&!example?'<section class="card history-panel" id="commercialHistory"><h2>Historial comercial importado</h2><p>Consultando registros privados…</p></section>':''}
let commercialSummary,historyKind='crm',historyGroup='',historyPage=0;
async function refreshCommercialHistory(node){
  try{
    const s=await request('commercial-history');commercialSummary=s;
    const groups=['AliceLabs','Gumroad','Hotmart','Afiliación sin plataforma','Prospección por revisar','Sin clasificar','Otros'];
    const values=groups.map(g=>({name:g,crm:Object.values(s.crmGroups[g]||{}).reduce((a,b)=>a+b,0),mail:s.mailGroups[g]||0,stats:s.crmGroups[g]||{}}));
    if(!node.isConnected)return;
    node.innerHTML='<div class="panel-title"><h2>Historial comercial importado</h2><span class="badge green">Solo lectura</span></div><div class="facts"><div>Correos en Enviados<b>'+num(s.mailCount)+'</b></div><div>Fichas CRM<b>'+num(s.crmCount)+'</b></div><div>Invitaciones registradas<b>'+num(s.crmStatus['Invitación enviada']||0)+'</b></div><div>Rebotes CRM<b>'+num(s.crmStatus.Rebote||0)+'</b></div></div>'+
      '<div class="scroll"><table><thead><tr><th>Campaña / grupo</th><th>Fichas CRM</th><th>Correos registrados</th><th>Interés / respuestas</th><th>Rebotes</th></tr></thead><tbody>'+values.map(v=>'<tr><td>'+esc(v.name)+'</td><td>'+num(v.crm)+'</td><td>'+num(v.mail)+'</td><td>'+num((v.stats.Interesado||0)+(v.stats['Respondió']||0))+'</td><td>'+num(v.stats.Rebote||0)+'</td></tr>').join('')+'</tbody></table></div>'+
      '<div class="facts"><div>Aperturas<b>Sin medir</b></div><div>Clics<b>Sin medir</b></div><div>No interesados CRM<b>'+num(s.crmStatus['No interesado']||0)+'</b></div><div>Afiliados confirmados<b>'+num(s.crmStatus['Afiliado confirmado']||0)+'</b></div></div>'+note(esc(s.note))+
      '<div class="actions">'+btn('Ver fichas y respuestas','history-open:crm','primary')+btn('Ver historial de correos','history-open:mail')+'</div>';
  }catch(e){if(node.isConnected)node.innerHTML=note(esc(e.message))}
}
async function readHistory(){
  const result=await request('commercial-history',{kind:historyKind,group:historyGroup,page:historyPage});
  const out=$('#historyRows');if(!out)return;
  const crm=historyKind==='crm';
  out.innerHTML='<div class="scroll"><table><thead><tr><th>Fecha</th><th>Grupo</th><th>'+(crm?'Empresa / producto':'Asunto / fuente')+'</th><th>Estado</th>'+(crm?'<th>Respuesta</th>':'')+'</tr></thead><tbody>'+result.items.map(r=>'<tr><td>'+esc(r.date)+'</td><td>'+esc(r.group)+'</td><td>'+esc(crm?r.name:r.subject)+'<small>'+esc(crm?r.product:r.source)+'</small></td><td>'+esc(r.status)+'</td>'+(crm?'<td>'+esc(r.response)+'</td>':'')+'</tr>').join('')+'</tbody></table></div><div class="actions">'+(historyPage>0?btn('Anterior','history-prev'): '')+'<span>'+num(result.count)+' registros · página '+(historyPage+1)+'</span>'+((historyPage+1)*25<result.count?btn('Siguiente','history-next'):'')+'</div>';
}
function openHistory(kind){
  historyKind=kind;historyGroup='';historyPage=0;
  const groups=Object.keys(kind==='crm'?commercialSummary.crmGroups:commercialSummary.mailGroups);
  showModal(kind==='crm'?'Fichas comerciales históricas':'Correos históricos',selectField('Campaña','historyGroup',groups,'','Todas')+btn('Filtrar','history-filter')+'<div id="historyRows"></div>');
  return readHistory();
}
const toolDescriptions={GitHub:'Repositorios públicos',Cloudflare:'Sitios y proyectos Pages',Gumroad:'Productos y compras'};
function toolCards(){
  return Object.entries(toolDescriptions).map(([p,desc],i)=>{
    const item=statusInfo?.tools[p],status=example?'Ejemplo':item?.linked?'Vinculado':item?.ready?'Por autorizar':'Falta configurar';
    return '<article class="employee-card provider-card"><div class="employee-head"><span class="provider-avatar tone'+i+'">'+icon({GitHub:'FileCode2',Cloudflare:'Globe2',Gumroad:'Tag'}[p],23)+'</span><div class="employee-name"><h2>'+esc(p)+'</h2><p>Conexión · '+esc(status)+'</p><small>'+esc(desc)+'</small></div><span class="employee-status '+(item?.linked?'ready':'waiting')+'" title="'+esc(status)+'"><i></i></span></div><div class="employee-footer">'+(item?.linked?btn('Consultar','resources:'+p,'small primary')+(['GitHub','Gumroad'].includes(p)?btn('Desvincular','unlink:'+p,'small'):''):btn(item?.ready?'Autorizar':'Configurar','link:'+p,'small primary'))+'</div></article>';
  }).join('');
}
function setup(p,b){
  const names=b?.secret||({Cloudflare:'PAGES_TOKEN',Gumroad:'GUMROAD_TOKEN'})[p];
  const prefix=p.toUpperCase();
  showModal('Configurar '+p,`<p>En Cloudflare, abre el Worker <b>alicemail-private-v1</b> y agrega como secretos</p>
    <pre>${esc(names||prefix+'_ID\n'+prefix+'_SECRET')}</pre>
    ${names?note('Usa el token de API del proveedor con el menor permiso posible. No uses una contraseña.'):`<p>Registra esta URL de retorno en la aplicación OAuth de ${esc(p)}</p><pre>${esc(statusInfo.callback)}</pre>`}
    <p>Al terminar, actualiza las conexiones y autoriza la cuenta.</p>
    ${external('https://github.com/eddyflores100-lang/alicemail/blob/cloudflare-rust-v2/docs/ALICEMAIL-PRIVADO.md','Guía de conexión')}`,'refresh','Actualizar');
}
function inbox(){
  return head('Bandeja',btn('Gestionar buzones','go:senders','','Settings'), 'Últimos 15 mensajes de la bandeja de entrada. Los posibles rebotes y respuestas se identifican por el asunto y las cabeceras disponibles.')+
    `<section class="card"><div class="toolbar">
    <select id="mailbox" aria-label="Buzón">${options(data.senders.map(s=>[s.id,s.email]),boxId,'Elige un buzón')}</select>
    <select id="mailFilter" aria-label="Tipo de mensaje">${options(['Posible respuesta','Posible rebote','Otro'],'','Todos los mensajes')}</select>
    ${btn('Leer bandeja','readbox','primary','RefreshCw')}</div><div id="messages">${empty('Inbox',example?'Entra a Mi espacio para consultar tu correo.':'Elige el buzón y pulsa Leer bandeja.')}</div></section>`;
}
function messageRows(){
  const filter=val('mailFilter');
  $('#messages').innerHTML=`<div class="choices">${messages.map((m,i)=>filter&&m.type!==filter?'':`<button data-action="message:${i}">${icon(m.unread?'Mail':'MailOpen')}
    <span><b>${esc(m.subject||'(Sin asunto)')}</b><small>${esc(m.from)} · ${dateText(m.date,true)} · ${esc(m.type)}</small></span></button>`).join('')||empty('Inbox','Sin mensajes en este filtro')}</div>`;
}
let loadTicket=0;
async function readBox(){
  const s=find('senders',val('mailbox')),el=$('#messages'),ticket=++loadTicket;
  if(!s)return toast('Elige un buzón.');
  boxId=s.id;el.textContent='Consultando…';messages=[];
  try{
    const {items}=await request('mail',{...creds(s),op:'list'});
    if(ticket!==loadTicket||!el.isConnected)return;
    verified.add(s.email);messages=items;messageRows();
  }catch(e){verified.delete(s.email);if(el.isConnected&&ticket===loadTicket)el.innerHTML=note(esc(e.message)+' '+moreLink('senders','Revisar conexión'))}
}
function editContact(c){
  showModal('Revisar registro',`<div class="fields">${field('Correo','updateMail',c.email,'email',true)}
    ${selectField('Público','updateKind',kinds,c.kind)}
    ${selectField('Permiso','updateStatus',[['pending','Pendiente'],['granted','Documentado'],['blocked','Excluir']],c.suppressed?'blocked':c.permission_status,'')}
    ${field('Fuente del permiso','updateSource',c.permission_source)}${field('Fecha del permiso','updateDate',c.permission_date,'date')}</div>
    ${note('Las bajas, quejas, exclusiones y rebotes definitivos permanecen bloqueados.')}`,'revise-save:'+c.id);
  if(validMail(c.email))$('#updateMail').readOnly=true;
}
function updateContact(c){
  const email=val('updateMail').toLowerCase();
  if(email&&(!validMail(email)||data.contacts.some(x=>x!==c&&x.email===email)))return toast('Correo no válido o duplicado.');
  const item={...c,email,kind:val('updateKind'),permission_source:val('updateSource'),permission_date:val('updateDate'),
    permission_status:val('updateStatus'),suppressed:c.suppressed||val('updateStatus')==='blocked'};
  if(item.permission_status==='granted'&&!eligible(item))return toast('Hay una exclusión o falta evidencia válida.');
  Object.assign(c,item);contactPage=0;finish('Registro revisado','audiences');
}

function catalog(){
  return head('Productos y mercado',btn('Preparar lote','batch','','Layers')+btn('Conexiones','go:tools','','Link')+btn('Añadir producto','product','primary','Plus'))+
    `<div class="columns"><section class="card work"><h2>Catálogo · ${num(data.products.length)}</h2>
    <p>${data.asOf?'Gumroad · 30 días hasta el '+dateText(data.asOf,true)+'. Se distinguen compras y descargas gratuitas.':'Prepara una campaña por producto o página.'}</p>
    <div class="toolbar"><input type="search" id="productSearch" placeholder="Buscar producto o marca" aria-label="Buscar producto">
    <select id="order" aria-label="Orden"><option value="sales">Más ventas</option><option value="downloads">Más descargas gratuitas</option><option value="priceAsc">Precio: menor a mayor</option><option value="priceDesc">Precio: mayor a menor</option><option value="name">Nombre</option></select></div>
    <div class="scroll-list" id="productRows">${productRows()}</div></section>
    <section class="card work"><div class="panel-title"><h2>Investigar mercado</h2>${icon('Globe2')}</div>
    <p>Consulta interés en tecnología. Solo el término de búsqueda se comparte con Hacker News y npm. Estas señales no miden ventas.</p>
    ${field('Término público','marketTerm',termUsed,'search',true,'Ej. booking software')}
    ${btn('Investigar','market','primary','Search')}<div id="research">${signalRows()}</div>
    ${data.brands?.length?`<h2>Marcas de AliceLabs</h2><p>Selecciona la marca y agrega el enlace oficial del producto o tu URL de afiliado.</p>
    <div class="scroll-list">${data.brands.map((b,i)=>`<div class="product-row"><div><b>${esc(b.name)}</b><small>${esc(b.source)}</small></div>${btn('Añadir oferta','brand:'+i,'small')}</div>`).join('')}</div>`:''}</section></div>`;
}
function productPrice(p){
  if(!Number.isFinite(p.priceCents)||!p.currency)return 'Precio no registrado';
  try{return new Intl.NumberFormat('es-EC',{style:'currency',currency:p.currency.toUpperCase()}).format(p.priceCents/100)+(p.payWhatYouWant?' desde':'')}catch{return 'Precio no registrado'}
}
function catalogSort(a,b,sort){
  if(sort==='name')return a.name.localeCompare(b.name);
  if(['priceAsc','priceDesc'].includes(sort)){
    const x=Number.isFinite(a.priceCents),y=Number.isFinite(b.priceCents);
    if(x!==y)return x?-1:1;
    if(!x)return a.name.localeCompare(b.name);
    const cur=String(a.currency).localeCompare(String(b.currency));
    return cur||(sort==='priceAsc'?a.priceCents-b.priceCents:b.priceCents-a.priceCents)||a.name.localeCompare(b.name);
  }
  return (b[sort]??-1)-(a[sort]??-1);
}
function productRows(q='',sort='sales'){
  return data.products.map((p,i)=>({...p,i})).filter(p=>matches(q,p.name,p.brand,p.source))
    .sort((a,b)=>catalogSort(a,b,sort)).map(p=>`<div class="product-row">
      <div>${external(p.url,p.name)}<small>${esc(p.brand)} · ${esc(p.platform||p.source)} · ${esc(productPrice(p))} · ${p.sales!=null?esc(p.sales)+' ventas':'Sin datos de ventas'}${p.downloads?' · '+num(p.downloads)+' gratis':''}</small></div>
      ${btn('Crear','plan:'+p.i,'small','Sparkles')}</div>`).join('')||empty('Tag','Sin productos');
}
function signalRows(){
  return signals.map(x=>`<div class="product-row"><div>${external(x.url,x.name)}<small>${esc(x.source)} · ${esc(x.signal)}</small></div></div>`).join('');
}
function productDialog(p={}){
  showModal('Añadir al catálogo',`<div class="fields">${field('Producto o página','productName',p.name)}${field('Marca','productBrand',p.brand)}
    ${field('URL pública de destino','productUrl',p.url,'url',true)}
    ${selectField('Relación','productRelation',['Propio','Partner','Afiliado'],p.source||'Propio','')}
    ${field('Descripción y beneficio comprobable','productBenefit','','textarea',true)}</div>
    ${note('Confirma que la dirección se puede compartir públicamente. Los enlaces de afiliados incluirán un aviso.')}`,'product-save');
}
const styles=[['ocean','Océano · Azul'],['plum','Ciruela · Violeta'],['amber','Ámbar · Cobre']];
const steps=['Presentación','Caso de uso','Seguimiento'];
const designText=d=>(d?.html||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,380);
function agents(){
  const drafts=data.campaigns.filter(c=>c.example==null);
  return head('Agentes IA',btn('Centro de outreach','go:outreach','','Target')+btn('Ver productos','go:catalog','','Tag'))+(isPrivate&&!example?'<section class="card"><h2>Mis agentes y conexiones</h2><div id="integrationRegistry" class="tiles">Consultando…</div></section>':'')+
    `<div class="columns"><section class="card work"><div class="panel-title"><h2>Alice Orchestrator</h2><span class="badge blue">3 pasos</span></div>
    <p>Analiza la oferta, redacta tres correos y revisa la página de destino. Puedes hacer cambios antes de guardar.</p>
    <div class="fields">
    ${selectField('Producto o página','agentProduct',data.products.map((p,i)=>[String(i),p.brand+' · '+p.name]),String(selectedProduct),'',true)}
    ${selectField('Borrador para rehacer','agentTarget',drafts.map(c=>[c.id,c.name]),targetId,'Crear campaña nueva',true)}
    ${selectField('Público','agentKind',kinds,find('campaigns',targetId)?.kind||'corporate','')}
    ${selectField('Lista','agentList',contactLists(),find('campaigns',targetId)?.audience,'Sin asignar')}
    ${field('País o región','agentCountry','Ecuador')}
    ${selectField('Idioma','agentLang',['Español','Inglés','Portugués'],'Español','')}
    ${field('Objetivo, cambios y resultados conocidos','agentGoal',find('campaigns',targetId)?.goal||'Conseguir visitas calificadas y respuestas por correo.','textarea',true)}
    </div>
    ${signals.length?`<label><input id="withSignals" type="checkbox"> Incluir señales de «${esc(termUsed)}»</label>`:''}
    <small>${example?'La demo permite probar una plantilla sin IA.':'Workers AI recibirá la oferta, el objetivo, las señales seleccionadas y el texto del borrador. Evita datos personales o secretos.'}</small>
    <div class="actions">${btn(example?'Acceder a IA':'Analizar y redactar',example?'own':'generate','primary','Sparkles')}${btn('Usar plantilla','template')}</div></section>
    <section class="card work" id="proposal">${stepsPanel()}</section></div>`;
}
function stepsPanel(n=-1){
  return '<h2>Secuencia de trabajo</h2>'+[['ChartLine','Análisis','Mercado, público y objetivo de conversión'],['SquarePen','Redacción','Tres mensajes con una sola acción por correo'],['Paintbrush','Revisión','Estilo, claridad y página de destino']].map(([ic,title,hint],i)=>`<div class="product-row"><span class="tile tone${i}">${icon(ic)}</span><div><b>${title}</b><small>${hint}</small></div>${n===i?'<span class="badge green">En curso</span>':n>i?icon('Check'):''}</div>`).join('')+note('Los cambios se guardan como borrador. No se publica la página ni se envían correos.');
}
function template(p){
  const product=p.name;
  return {headline:product,landing:p.benefit||'Conoce las funciones de '+product+' y revisa si se ajustan a tu trabajo.',style:'ocean',
    emails:[{subject:product+' de '+p.brand,body:p.benefit||'¿Estás comparando opciones? Te comparto la información de '+product+' para que puedas revisarla a tu ritmo.',cta:'Conocer el producto'},
    {subject:'¿Encaja '+product+' en tu proceso?',body:'Elige una tarea que tu equipo repita cada semana. Compara los pasos que requiere hoy con las funciones de '+product+'. ¿Qué parte te gustaría simplificar?',cta:'Revisar las funciones'},
    {subject:'Una última nota sobre '+product,body:'Si aún tienes dudas sobre '+product+', responde a este correo con tu caso. Podemos orientarte por escrito.',cta:'Volver a la página'}]};
}
async function generate(useAI){
  const out=$('#proposal'),form=$('#agentProduct').closest('section');
  if(form.inert)return;
  const product=data.products[Number(val('agentProduct'))],old=find('campaigns',val('agentTarget'));
  if(!product||!safeURL(product.url))return toast('Añade un producto con URL pública HTTPS.');
  const kind=val('agentKind'),audience=val('agentList'),goal=val('agentGoal');
  const info={product,old,kind,audience,goal,country:val('agentCountry'),lang:val('agentLang')};
  const brief=JSON.stringify({producto:product.name,marca:product.brand,beneficio:product.benefit,ventas:product.sales,descargasGratis:product.downloads,
    corte:data.asOf,pais:info.country,idioma:info.lang,objetivo:goal,publico:typeName(kind),elegibles:recipients(info).length,
    textoAnterior:old?[...(old.sequence||[{designId:old.emailDesign}]).map(m=>designText(find('designs',m.designId))),designText(find('designs',old.landingDesign))]:[],
    mercado:$('#withSignals')?.checked?signals.slice(0,4).map(x=>[x.source,String(x.name).replace(/[\w.+-]+@[\w.-]+\.[a-z]+/ig,'').slice(0,130),x.signal]):[]});
  let draft=template(product),analysis='Plantilla en español · sin IA. Revisa el contenido y adapta el caso de uso antes de guardar.',source='Plantilla';
  form.inert=true;
  try{
    if(useAI){
      out.innerHTML=stepsPanel(0);
      const a=await request('agent',{step:'analyze',brief});
      if(!out.isConnected)return;
      out.innerHTML=stepsPanel(1);
      const d=await request('agent',{step:'write',brief:brief.slice(0,3300)+'\n'+a.analysis.slice(0,1200)});
      if(!out.isConnected)return;
      draft=d.draft;analysis=a.analysis;source='IA · sin revisión';
      out.innerHTML=stepsPanel(2);
      draft=(await request('agent',{step:'review',brief:info.lang+' · '+goal.slice(0,250)+'\n'+JSON.stringify(draft)})).draft;
      source='IA · revisado';
    }
  }catch(e){analysis+=' '+e.message}
  finally{form.inert=false}
  if(!out.isConnected)return;
  proposal={...info,draft,analysis,source};
  out.innerHTML=proposalHTML();out.scrollIntoView({block:'nearest'});
}
function proposalHTML(){
  const {product,draft,analysis,kind,audience,old,source}=proposal;
  return `<div class="panel-title"><h2>${esc(product.name)}</h2><span class="badge blue">${source}</span></div>
    <p>${esc(analysis)}</p>${note(typeName(kind)+' · '+esc(audience||'Sin lista')+' · '+recipients(proposal).length+' elegibles. Para cambiar el público, vuelve a generar.')}
    ${draft.emails.map((m,i)=>`<details ${i?'':'open'}><summary>Día ${[1,4,8][i]} · ${steps[i]}</summary>
    ${field('Asunto','sub'+i,m.subject)}${field('Mensaje','msg'+i,m.body,'textarea')}${field('Botón','cta'+i,m.cta||'Ver detalles')}
    ${selectField('Buzón propuesto','from'+i,data.senders.map(s=>s.email),old?.sequence?.[i]?.sender||old?.sender,'Sin asignar')}</details>`).join('')}
    ${field('Título de la página','headline',draft.headline)}${field('Texto de la página','landing',draft.landing,'textarea')}
    ${field('Imagen real de producto (URL HTTPS opcional)','landingImage','','url')}
    ${note('Si no hay imagen, Studio utiliza una ilustración editorial identificada como tal, nunca una captura inventada.')}
    ${selectField('Estilo','look',styles,draft.style,'')}
    <div class="actions">${btn('Vista previa','preview') }${btn(old?'Sustituir «'+esc(old.name)+'»':'Guardar secuencia','accept','primary')}</div>`;
}
function materialize(draft){
  const input=k=>draft?draft[k]:val(k);
  const {product}=draft||proposal;
  const [color,bg]=({ocean:['#1757a8','#eef6ff'],plum:['#713887','#f9efff'],amber:['#984010','#fff4df']})[input('look')];
  const html=(title,content,cta,mail)=>`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:${bg};font:16px/1.6 Arial,sans-serif;color:#182639;padding:6%">
    <div style="max-width:600px;margin:auto;background:#fff;border-top:6px solid ${color};border-radius:18px;padding:7%">
    <b style="color:${color}">${esc(product.brand)}</b><h1 style="line-height:1.2;font-size:${mail?25:36}px">${esc(title)}</h1>
    <p>${esc(content).replaceAll('\n','<br>')}</p><p style="margin:32px 0"><a style="display:inline-block;padding:13px 22px;border-radius:9px;color:#fff;background:${color};text-decoration:none" href="${esc(product.url)}">${esc(cta)}</a></p>
    ${product.source==='Afiliado'?'<p><small>AliceLabs puede recibir una comisión por las compras desde este enlace.</small></p>':''}
    ${mail?'<p><a href="{{unsubscribe_url}}">Darme de baja</a></p>':''}</div></body></html>`;
  if(!input('headline')||!input('landing')||steps.some((_,i)=>!input('sub'+i)||!input('msg'+i)||!input('cta'+i)))throw Error('Completa los tres correos y la página de destino.');
  return [...steps.map((_,i)=>html(input('sub'+i),input('msg'+i),input('cta'+i),true)),renderProductLanding({product,headline:input('headline'),copy:input('landing'),cta:input('cta0'),look:input('look'),image:input('landingImage')||''})];
}
function acceptProposal(draftInputs){
  const input=k=>draftInputs?draftInputs[k]:val(k);
  const {product,old,kind,audience,goal,analysis,country,source}=draftInputs||proposal;
  const now=new Date().toISOString(),name=product.name+' · '+(country||'General');
  const designs=materialize(draftInputs).map((html,i)=>({id:id(),kind:i===3?'landing_page':'email',html,version:1,name:name+' · '+(steps[i]||'Página'),created:now,updated:now}));
  const sequence=steps.map((_,i)=>({day:[1,4,8][i],subject:input('sub'+i),sender:input('from'+i),designId:designs[i].id}));
  const draft={id:old?.id||id(),created:old?.created||now,updated:now,kind,audience,goal,sequence,analysis,source,name,status:'Borrador',
    productUrl:product.url,landingDesign:designs[3].id,emailDesign:sequence[0].designId,sender:sequence[0].sender};
  data.designs.push(...designs);
  if(old){const {previous,...snapshot}=old;draft.previous=snapshot;data.campaigns[data.campaigns.indexOf(old)]=draft}
  else data.campaigns.push(draft);
  if(draftInputs)return;
  proposal=null;targetId='';finish('Secuencia guardada','campaigns');
}
function batchDialog(){
  showModal('Preparar varias campañas',`${note('Cada producto genera un borrador independiente, tres correos y una página con plantilla en español. Puedes revisarlos en Agentes IA.')}
    <div class="fields">${selectField('Público','batchType',kinds,'corporate','')}
    ${selectField('Lista','batchList',contactLists(),'','Sin asignar')}
    ${field('País','batchCountry','Ecuador')}${selectField('Estilo','batchStyle',styles,'ocean','')}
    ${selectField('Buzón propuesto','batchFrom',data.senders.map(s=>s.email),'','Sin asignar',true)}</div>
    <p>${btn('Seleccionar todos','batch-all','small')} ${btn('Limpiar','batch-clear','small')}</p>
    <div class="scroll-list work" id="batchRows">${data.products.map((p,i)=>`<label><input type="checkbox" value="${i}"> ${esc(p.brand+' · '+p.name)}</label>`).join('')}</div>`,'batch-save','Crear borradores');
}
function batchSave(){
  const items=$$('#batchRows input:checked').map(el=>data.products[Number(el.value)]);
  if(!items.length||!items.every(p=>safeURL(p.url)))return toast('Selecciona productos con URL válida.');
  const before=data.designs.length,previous=data.campaigns.length;
  for(const product of items){
    const t=template(product);
    const args={product,kind:val('batchType'),country:val('batchCountry'),audience:val('batchList'),goal:'Revisar la oferta de '+product.name,
      analysis:'Plantilla por producto. Verifica detalles, enlaces y destinatarios.',source:'Plantilla',headline:t.headline,landing:t.landing,look:val('batchStyle')};
    t.emails.forEach((m,i)=>Object.assign(args,{['msg'+i]:m.body,['cta'+i]:m.cta,['sub'+i]:m.subject,['from'+i]:val('batchFrom')}));
    acceptProposal(args);
  }
  if(JSON.stringify(data).length>5900000){
    data.designs.length=before;data.campaigns.length=previous;
    return toast('El lote excede la capacidad del espacio. Selecciona menos productos.');
  }
  finish('Borradores creados','campaigns');
}
function viewSequence(c){
  showModal(c.name,`<p>${esc(c.analysis)}</p>${note(recipients(c).length+' contactos elegibles. Días sugeridos, sin programación de envíos.')}
    <div class="choices">${c.sequence.map(m=>`<button data-action="edit-design:${esc(m.designId)}"><span>Día ${esc(m.day)} · ${esc(m.subject)}<small>${esc(m.sender||'Sin asignar')}</small></span>${icon('SquarePen')}</button>`).join('')}</div>
    <div class="actions">${btn('Editar página','edit-design:'+c.landingDesign)}${c.previous?btn('Restaurar anterior','restore:'+c.id):''}</div>`);
}

async function privateAction(act,key){
  const s=find('senders',key),c=find('campaigns',key),contact=find('contacts',key),p=s?.provider||key;
  const params=s?creds(s):{provider:p};
  if(example&&['link','check','readbox','openbox','market','dns','generate','resources'].includes(act))return workspace();
  if(act.startsWith('integration-')){
    if(example)return workspace();
    const op=act.slice('integration-'.length),node=$('#integrationRegistry'),item=registryItems.find(p=>p.id===key);
    if(!node||!item)return;
    if(op==='edit')return showModal('Editar agente',field('Nombre','agentAlias',agentName(item))+selectField('Avatar','agentAvatar',agentColors,item.avatar||'blue',''), 'integration-profile:'+key,'Guardar');
    if(op==='revoke'&&!confirm('¿Revocar la autorización de '+item.name+'?'))return;
    if(op==='details'){
      if(!item.configured)return privateAction('integration-configure',key);
      return showModal(item.alias||item.name,'<p>'+esc(item.name)+' · '+esc(item.role)+'</p>'+note(esc(item.cost)+' · '+esc(item.check?.status==='catalog_reachable'?'Credencial comprobada':'Credencial guardada, uso pendiente'))+external(item.docs,'Documentación oficial')+'<div class="actions">'+(item.verificationAvailable?btn('Comprobar','integration-check:'+key,'small'):'')+btn('Cambiar clave','integration-configure:'+key,'small primary')+btn('Revocar','integration-revoke:'+key,'small')+'</div>');
    }
    if(op==='configure')return showModal('Configurar '+item.name,note(item.verificationAvailable?'Se comprueba la credencial sin generar contenido ni gastos.':'La clave se guarda cifrada. Este proveedor requiere una prueba de uso posterior; no se declarará conectado.')+external(item.docs,'Obtener API oficial')+(item.credentialFields||[{id:'key',label:'Clave API'}]).map(f=>'<label class="field">'+esc(f.label)+'<input id="agentCredential-'+esc(f.id)+'" type="password" autocomplete="off" spellcheck="false"></label>').join(''),'integration-connect:'+key,item.verificationAvailable?'Comprobar y guardar':'Guardar credencial');
    if(op==='profile'){if(await refreshIntegrationRegistry(node,op,key,{alias:val('agentAlias'),avatar:val('agentAvatar')}))closeModal();return}
    if(op==='connect'){const credential={};for(const f of item.credentialFields||[{id:'key'}]){const el=$('#agentCredential-'+f.id);if(!el?.value.trim()){toast('Completa todos los campos');return}credential[f.id]=el.value}if(await refreshIntegrationRegistry(node,op,key,{credential}))closeModal();return}
    if((op==='approve'||op==='request_approve')&&!confirm('¿Autorizar este proveedor individual? Presupuesto $0. No autoriza gastos ni envíos.'))return;
    const ok=await refreshIntegrationRegistry(node,op,key);if(ok&&['check','revoke','approve','request_approve','reject'].includes(op)&&modal.open)closeModal();return ok;
  }
  switch(act){
    case 'crm-open':return openCRMDestination(key);
    case 'crm-campaign':return openCRMDestination('mail',decodeURIComponent(key));
    case 'crm-audience':return openCRMDestination('crm',decodeURIComponent(key));
    case 'crm-day':return openCRMDestination('mail','',key);
    case 'crm-status':resetCRM();crmKind='crm';crmStatus=key;return route==='crm'?renderCRMRegistry($('#crmRegistry')):go('crm',true);
    case 'crm-folder':crmKind='crm';crmFolder=key;crmStatus='';crmPage=0;crmQuery='';crmGroup='';crmDay='';return renderCRMRegistry($('#crmRegistry'));
    case 'crm-home':resetCRM();closeModal();return renderCRMRegistry($('#crmRegistry'));
    case 'crm-back':closeModal();return renderCRMRegistry($('#crmRegistry'));
    case 'crm-tab':resetCRM();crmKind=key;return renderCRMRegistry($('#crmRegistry'));
    case 'crm-search':crmQuery=val('crmQuery');crmGroup=val('crmGroup');crmPage=0;return renderCRMRegistry($('#crmRegistry'));
    case 'crm-prev':crmPage=Math.max(0,crmPage-1);return renderCRMRegistry($('#crmRegistry'));
    case 'crm-next':crmPage++;return renderCRMRegistry($('#crmRegistry'));
    case 'crm-review':case 'crm-record':case 'crm-edit':return editCRMRecord(key);
    case 'crm-save':await request('crm-registry-edit',{kind:crmKind,id:key,status:val('crmStage'),followup:val('crmFollow'),next:val('crmNext'),note:val('crmNote')});closeModal();toast('Ficha actualizada.');return renderCRMRegistry($('#crmRegistry'));
    case 'history-open':return openHistory(key);
    case 'history-filter':historyGroup=val('historyGroup');historyPage=0;return readHistory();
    case 'history-prev':historyPage=Math.max(0,historyPage-1);return readHistory();
    case 'history-next':historyPage++;return readHistory();
    case 'retry':return queueSave();
    case 'refresh':closeModal();return render();
    case 'pulse-reload':{
      const node=$('#mailPulse');
      if(!node||example||node.getAttribute('aria-busy')==='true')return;
      node.setAttribute('aria-busy','true');
      try{await refreshMailPulse(node)}finally{node.removeAttribute('aria-busy')}
      return;
    }
    case 'mail-filter':resetMailboxFilters();mailState=key;return go('senders');
    case 'mail-reset':resetMailboxFilters();$('#mailboxTools').innerHTML=mailboxTools();updateMailboxes();$('#mailSearch').focus();return;
    case 'revise':return editContact(contact);
    case 'revise-save':return updateContact(contact);
    case 'github-device-poll':{
      const x=await request('github-device',{op:'poll'});
      if(x.status==='linked'){closeModal();toast('GitHub conectado: '+x.login);return render()}
      const node=$('#githubDeviceStatus');if(node)node.textContent='Esperando autorización. Vuelve a comprobar en '+x.retryAfter+' segundos.';
      return;
    }
    case 'gumroad-connect':{
      const el=$('#gumroadCredential'),credential=el?.value||'';
      if(el)el.value='';
      const x=await request('gumroad-connect',{op:'connect',credential});
      closeModal();toast('Gumroad conectado: '+x.published+' productos publicados.');return render();
    }
    case 'gumroad-unlink':await request('gumroad-connect',{op:'disconnect'});closeModal();return render();
    case 'hostinger-connect':{
      const credential=val('hostingerCredential');if(!credential)return toast('Introduce el token oficial.');
      await request('hostinger-connect',{...params,credential});closeModal();toast('Buzón comprobado.');return render();
    }
    case 'oauth-configure':{
      await request('oauth-configure',{...params,clientId:val('mailClientId'),clientSecret:val('mailClientSecret')});
      closeModal();toast('Aplicación guardada. Autoriza el buzón.');return render();
    }
    case 'link':{
      if(p==='Gmail'&&location.origin!=='https://alicemail.pages.dev')return location.assign(privateOrigin+'/#senders');
      const state=s?boxStatus(s):statusInfo.tools[p];
      if(p==='Gumroad'&&state?.method==='private-token'){
        return showModal('Conectar Gumroad', '<p>Genera una credencial <b>Read only</b> en las opciones avanzadas de Gumroad. No elijas Full access.</p>'+external('https://gumroad.com/settings/advanced','Abrir Gumroad')+
        '<p><label for="gumroadCredential">Credencial de solo lectura</label><input type="password" id="gumroadCredential" autocomplete="off" spellcheck="false"></p>'+note('Se comprueba el catálogo y se cifra la credencial en el servidor privado. No se enviarán correos ni se modificarán productos.'),'gumroad-connect:Gumroad','Conectar');
      }
      if(p==='Hostinger'){
        return showModal('Conectar '+s.email,note('Usa un token oficial de Hostinger Email API que autorice este buzón. Se cifra y se comprueba sin enviar mensajes.')+external('https://hpanel.hostinger.com/','Abrir Hostinger')+'<label class="field">Token API<input id="hostingerCredential" type="password" autocomplete="off" spellcheck="false"></label>','hostinger-connect:'+s.id,'Comprobar y guardar');
      }
      if(!state?.ready&&['Gmail','Microsoft'].includes(p)){
        const providerURL=p==='Gmail'?'https://console.cloud.google.com/auth/clients?project=alicemail':'https://entra.microsoft.com/';
        return showModal('Configurar '+boxName(s),note('Registra una aplicación OAuth web en el proveedor con esta URL de retorno. Una vez guardada podrás autorizar cada buzón desde su cuenta.')+external(providerURL,p==='Gmail'?'Abrir Google Cloud':'Abrir Microsoft Entra')+'<p>URL de retorno:</p><pre>'+esc(p==='Gmail'?statusInfo.gmailCallback:statusInfo.callback)+'</pre><label class="field">Client ID<input id="mailClientId" autocomplete="off"></label><label class="field">Client Secret<input id="mailClientSecret" type="password" autocomplete="off"></label>','oauth-configure:'+s.id,'Guardar aplicación');
      }
      if(!state?.ready)return setup(p,state);
      await queue;
      if(dirty)return toast('Guarda los cambios antes de autorizar.');
      if(p==='GitHub'&&state.method==='device'){
        const x=await request('github-device',{op:'start'});
        showModal('Autorizar GitHub por dispositivo', '<p>Abre GitHub y confirma con tu cuenta de AliceLabs. Introduce este código temporal:</p><pre>'+esc(x.userCode)+'</pre>'+
          external(x.verificationUri,'Abrir GitHub para autorizar')+'<p id="githubDeviceStatus">Después de autorizar, comprueba la conexión.</p>','github-device-poll:GitHub','Comprobar conexión');
        return;
      }
      return location.assign((await request('start',params)).url);
    }
    case 'reply-activate':{
      if(!s||!boxStatus(s)?.replyEligible)return toast('Solo buzones principales y corporativo.');
      if(boxStatus(s)?.replyReady)return toast('Permiso concedido. Responde desde Bandeja.');
      if(s.provider==='Gmail'&&location.origin!=='https://alicemail.pages.dev')return location.assign(privateOrigin+'/#senders');
      if(s.provider!=='Gmail'&&location.origin!=='https://alicemail.alicelabs.space')return location.assign('https://alicemail.alicelabs.space/#senders');
      if(!confirm('¿Autorizar envío de respuestas individuales desde '+s.email+'? No activa campañas ni envíos automáticos.'))return;
      if(s.provider==='Hostinger'){await request('manual-hostinger-enable',{...params,confirm:true});toast('Respuestas manuales habilitadas.');return render();}
      return location.assign((await request('start',{...params,reply:true})).url);
    }
    case 'unlink':if(p==='Gumroad')return showModal('Desvincular Gumroad',note('Elimina la credencial guardada. También puedes revocarla en Gumroad.'),'gumroad-unlink:Gumroad','Desvincular');return showModal('Desvincular',note('Se eliminará el acceso guardado de '+esc(s?.email||p)+' en AliceMail. También puedes revocarlo desde el proveedor.'),'disconnect:'+key,'Desvincular');
    case 'disconnect':await request('disconnect',params);verified.delete(s?.email);closeModal();return render();
    case 'check':{
      verified.delete(s.email);
      try{
        const result=await request('mail',{...params,op:'check'});
        if(result.ok)verified.add(s.email);
        toast(result.ok?'Conexión comprobada.':'El buzón no coincide.');
      }finally{if(route==='senders')render()}
      return;
    }
    case 'dns':return showModal('DNS · '+s.email.split('@')[1],field('Selector DKIM','selector',p==='Hostinger'?'hostingermail-a':p==='Microsoft'?'selector1':'google')+
      note('Ajusta el selector al que aparece en la firma DKIM de tu correo. La consulta lee los registros públicos y no modifica DNS.')+'<div id="dnsResult"></div>','lookup:'+key,'Consultar');
    case 'lookup':{
      const el=$('#dnsResult');el.textContent='Consultando…';
      const result=await request('dns',{...params,selector:val('selector')});
      el.innerHTML=['spf','dkim','dmarc'].map(k=>`<h3>${k.toUpperCase()}</h3><pre>${esc(result[k])}</pre>`).join('')+note('La existencia de un registro no confirma la autenticación de un mensaje.');return;
    }
    case 'openbox':boxId=key;go('inbox');return readBox();
    case 'readbox':return readBox();
    case 'message':{
      const m=messages[key],b=find('senders',boxId);
      showModal(m.subject||'Mensaje','<p id="reading">Abriendo mensaje…</p>');
      const el=$('#reading');
      try{
        const r=await request('mail',{...creds(b),op:'message',id:m.id});
        if(!el.isConnected)return;
        const info=await request('status');statusInfo=info;
        showModal(m.subject||'Mensaje',`<p>${esc(m.from)}</p><details><summary>Autenticación declarada</summary><pre>${esc(r.auth||'Cabecera no disponible')}</pre></details><pre>${esc(r.body||'Sin texto disponible')}</pre>`+(boxStatus(b)?.replyReady?btn('Responder','reply-compose:'+key,'primary'):'') ,'flag:'+key,m.unread?'Marcar leído':'Marcar no leído');
      }catch(e){el.textContent=e.message}
      return;
    }
    case 'reply-compose':{
      const m=messages[Number(key)],b=find('senders',boxId);
      if(!m||!boxStatus(b)?.replyReady)return toast('Autoriza primero las respuestas.');
      if(b.provider==='Gmail'&&location.origin!=='https://alicemail.pages.dev')return toast('Abre el panel alicemail.pages.dev/admin para responder.');
      if(b.provider!=='Gmail'&&location.origin!=='https://alicemail.alicelabs.space')return toast('Abre el panel alicemail.alicelabs.space para responder.');
      const to=(m.from.match(/<([^<>]+)>$/)?.[1]||m.from.trim()).toLowerCase();
      if(!validMail(to))return toast('Remitente no válido.');
      return showModal('Responder individualmente',note('Desde '+esc(b.email)+' · Para '+esc(to))+field('Mensaje','manualReplyBody','','textarea',true)+note('Sin destinatarios adicionales ni seguimiento de aperturas.'),'reply-send:'+key,'Confirmar envío');
    }
    case 'reply-send':{
      const m=messages[Number(key)],b=find('senders',boxId),body=val('manualReplyBody');
      if(!m||!boxStatus(b)?.replyReady||!body)return toast('Escribe una respuesta.');
      const to=(m.from.match(/<([^<>]+)>$/)?.[1]||m.from.trim()).toLowerCase();
      if(!confirm('¿Enviar esta respuesta a '+to+' desde '+b.email+'?'))return;
      await request('manual-reply',{...creds(b),id:m.id,to,body,confirm:true});closeModal();toast('Respuesta aceptada por el proveedor.');return;
    }
    case 'flag':{
      const m=messages[key],read=m.unread;
      await request('mail',{...creds(find('senders',boxId)),op:'flag',id:m.id,read});m.unread=!read;
      if(messages[key]===m&&$('#messages')){closeModal();messageRows()}return;
    }
    case 'resources':{
      showModal(p,'<p id="resources">Cargando…</p>');
      const el=$('#resources'),result=await request('resources',params);
      if(!el.isConnected)return;
      resourcesList=result.items;
      el.innerHTML=resourcesList.map((x,i)=>`<span class="product-row"><span>${external(x.url,x.name)}${x.sales!=null?' · '+esc(x.sales)+' compras acumuladas':''}</span>
        ${p==='Canva'?'':btn('Añadir','add-resource:'+i,'small')}</span>`).join('')||'Sin resultados.';return;
    }
    case 'add-resource':return productDialog(resourcesList[key]);
    case 'batch-all':case 'batch-clear':return $$('#batchRows input').forEach(x=>x.checked=act==='batch-all');
    case 'batch':return batchDialog();
    case 'batch-save':return batchSave();
    case 'brand':return productDialog({brand:data.brands[key].name,source:data.brands[key].source});
    case 'product':return productDialog();
    case 'product-save':{
      const name=val('productName'),url=val('productUrl'),brand=val('productBrand');
      if(!name||!brand||!safeURL(url))return toast('Completa nombre, marca y URL HTTPS.');
      if(data.products.some(x=>x.url===url))return toast('Este enlace ya está registrado.');
      data.products.unshift({name,url,brand,source:val('productRelation'),benefit:val('productBenefit'),sales:null});selectedProduct=0;
      finish('Producto añadido.','catalog');return;
    }
    case 'market':{
      const term=val('marketTerm'),el=$('#research');
      if(term.length<2||term.includes('@'))return toast('Indica un término público, sin correos.');
      el.textContent='Consultando fuentes…';
      try{
        const r=await request('market',{term});
        if(!el.isConnected)return;
        signals=r.items;termUsed=term;
        el.innerHTML=(r.failed?note(r.failed+' fuente(s) no disponibles.'):'')+(signalRows()||'<p>Sin resultados.</p>')+(signals.length?moreLink('agents','Usar en Agentes IA'):'');
      }catch(e){el.textContent=e.message}
      return;
    }
    case 'plan':selectedProduct=Number(key);targetId='';return go('agents');
    case 'redo':targetId=key;selectedProduct=Math.max(0,data.products.findIndex(x=>x.url===c.productUrl));return go('agents');
    case 'generate':case 'template':return generate(act==='generate');
    case 'preview':{
      const views=materialize();
      showModal('Vista previa',selectField('Diseño','viewChoice',[...steps,'Página de destino'].map((x,i)=>[String(i),x]),'0','')+'<iframe id="sampleFrame" title="Diseño" sandbox=""></iframe>');
      const change=()=>{$('#sampleFrame').srcdoc=views[Number(val('viewChoice'))]};
      $('#viewChoice').onchange=change;change();return;
    }
    case 'accept':return acceptProposal();
    case 'sequence':return viewSequence(c);
    case 'restore':data.campaigns[data.campaigns.indexOf(c)]=c.previous;finish('Versión anterior recuperada','campaigns');return;
  }
}
document.addEventListener('input',e=>{
  if(e.target.id==='mailSearch')updateMailboxes();
  if(e.target.id==='productSearch')$('#productRows').innerHTML=productRows(val('productSearch'),val('order'));
});
document.addEventListener('change',e=>{
  switch(e.target.id){
    case 'mailProvider':case 'mailState':updateMailboxes();break;
    case 'mailFilter':messageRows();break;
    case 'mailbox':loadTicket++;messages=[];$('#messages').textContent='Pulsa Leer bandeja.';break;
    case 'order':$('#productRows').innerHTML=productRows(val('productSearch'),val('order'));break;
    case 'agentTarget':{
      const c=find('campaigns',val('agentTarget'));
      if(c){
        $('#agentGoal').value=c.goal;$('#agentKind').value=c.kind||'personal';$('#agentList').value=c.audience;
        const idx=data.products.findIndex(x=>x.url===c.productUrl);
        if(idx>=0)$('#agentProduct').value=String(idx);
      }
      break;
    }
  }
  if(e.target.closest('#agentProduct, #agentTarget, #agentList, #agentKind, #agentCountry, #agentLang, #agentGoal, #withSignals')&&$('#proposal')){
    proposal=null;$('#proposal').innerHTML=stepsPanel();
  }
});

async function refreshRecoveryAudit(node){
  try{
    const r=await request('recovery-audit');if(!node.isConnected)return;
    const stats=[['Archivos respaldados',r.filesBackedUp],['Filas revisadas',r.rowsAnalyzed],['Direcciones únicas por formato',r.uniqueByFormat],['Repeticiones',r.repeatedOccurrences],['Correos sospechosos (apariciones)',r.flaggedOccurrences],['Habilitados para campañas desde archivo',0]];
    node.innerHTML='<h2>Archivos recuperados · cuarentena</h2>'+note('Solo inventario de auditoría. Los archivos originales permanecen en E; esta vista no añade destinatarios ni permite enviar, exportar o promover registros.')+'<div class="facts">'+stats.map(([k,v])=>'<div>'+esc(k)+'<b>'+num(v)+'</b></div>').join('')+'</div><div class="scroll"><table><thead><tr><th>Archivo</th><th>Filas</th><th>Estado</th></tr></thead><tbody>'+r.files.map(f=>'<tr><td>'+esc(f.label)+'<small>'+esc(f.note)+'</small></td><td>'+num(f.rows)+'</td><td><span class="badge amber">Cuarentena: solo inventario</span></td></tr>').join('')+'</tbody></table></div><small>Última auditoría: '+esc(r.verifiedAt)+'</small>';
  }catch(e){if(node.isConnected)node.innerHTML='<h2>Archivos recuperados</h2>'+note(esc(e.message));}
}
