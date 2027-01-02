'use strict';
const deskTabs=[['home','Equipo','LayoutDashboard'],['inbox','Seguimiento','MailOpen'],['launch','Envíos','Send'],['research','Prospección','Globe2'],['market','Mercado','ChartLine']];
const deskAgents=[
  ['Send','Envío multicuenta','Comprueba el remitente, la lista y los permisos antes de enviar cada paso.','desk-tab:launch','Revisar envíos','Envíos'],
  ['SquarePen','Redacción y diseño','Crea tres correos y una página para el producto, público e idioma que elijas.','go:agents','Redactar con IA','Redacción'],
  ['MailOpen','Bandeja y seguimiento','Detecta respuestas, solicitudes de baja y posibles rebotes. Identifica qué seguimiento revisar.','desk-tab:inbox','Revisar mensajes','Seguimiento'],
  ['ChartLine','Análisis de mercado','Compara el catálogo con las señales de demanda y propone un enfoque comercial.','desk-tab:market','Evaluar productos','Mercado'],
  ['Globe2','Prospección web','Busca empresas en fuentes públicas y descubre temas en noticias y redes. Conserva la procedencia.','desk-tab:research','Buscar oportunidades','Prospección'],
  ['ShieldCheck','Control de audiencia','Revisa contactos sin permiso, duplicados y exclusiones antes de trabajar con una lista.','go:audiences','Abrir audiencias','Audiencias']
 ];
let deskTab='home',deskCampaign='',deskStep=0,deskPreview=null,deskSnapshot=null,deskFeed=null,deskRank=null,deskEditorial=null,deskQuery='',deskCity='quito',deskBusy=false;
const deskInfo={boxes:[],items:[],followups:[],history:[],blocked:0};
const cityOptions=[['quito','Quito'],['guayaquil','Guayaquil'],['bogota','Bogotá'],['lima','Lima'],['miami','Miami'],['houston','Houston'],['mexico','Ciudad de México'],['madrid','Madrid'],['saopaulo','São Paulo']];
const deskDate=v=>v?new Date(v).toLocaleString('es-EC',{timeZone:'America/Guayaquil',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Sin revisión';
const deskCall=(op,params={})=>request('outreach',{op,...params});
const deskWait=label=>`<div class="desk-wait" role="status">${icon('RefreshCw',17)} ${esc(label)}</div>`;
function outreach(){
  return head('Centro de outreach',btn('Buzones','go:senders','','Mail')+btn('Crear campaña','go:agents','primary','Plus'))+
  `<div class="desk-tabs">${deskTabs.map(([key,name,ic])=>btn(name,'desk-tab:'+key,key===deskTab?'primary':'',ic)).join('')}</div>
    ${example?note('Estás en la demo. Abre Mi espacio para consultar buzones, investigar empresas y aprobar campañas.'):''}
    <div id="outreachDesk" class="desk-stack">${deskWait('Actualizando actividad…')}</div>`;
}
async function loadOutreach(op='status'){
  const node=$('#outreachDesk');if(!node)return;
  try{
    if(!example){
      if(op==='scan')node.innerHTML=deskWait('Comprobando cada buzón y revisando mensajes…');
      await queue;
      let result;
      if(op==='scan'){
        const current=await request('status');
        const accounts=data.senders.filter(x=>current.boxes.some(y=>y.email===x.email&&y.linked));
        for(const [i,x] of accounts.entries()){
          if(!node.isConnected)return;
          node.innerHTML=deskWait('Revisando '+(i+1)+' de '+accounts.length+' · '+x.email);
          result=await deskCall('scan',{only:x.id});
        }
      }
      if(!result)result=await deskCall('status');
      if(!node.isConnected)return;
      deskSnapshot=result;
      if(deskTab==='market'){
        deskEditorial=(await deskCall('proposal')).item;
        if(!node.isConnected)return;
      }
      if(deskTab==='research'&&!deskFeed){
        deskFeed=(await deskCall('last-radar')).feed;
        if(!node.isConnected)return;
        if(deskFeed)deskQuery=deskFeed.term;
      }
    }
    drawDesk();
  }catch(e){if(node.isConnected)node.innerHTML=note(esc(e.message)+' '+btn('Volver a intentar','desk-reload'))}
}
function drawDesk(){
  const node=$('#outreachDesk');if(!node)return;
  const s=deskSnapshot||deskInfo;
  if(deskTab==='home'){
    const figures=[[s.boxes.filter(x=>x.status==='Lectura verificada').length+' / '+data.senders.length,'Buzones comprobados'],[s.followups.filter(x=>x.action==='Revisar hoy'||x.action==='Revisar CRM').length,'Por revisar'],[data.campaigns.filter(c=>c.example==null).length,'Borradores'],[s.history.filter(x=>x.status==='sent').length,'Envíos confirmados']];
    node.innerHTML=`<section class="card desk-hero"><div class="panel-title"><h2>Actividad del equipo</h2>${btn('Revisar buzones','desk-scan','small','RefreshCw')}</div>
      <div class="desk-counts">${figures.map(([n,title])=>`<div><strong>${n}</strong><small>${title}</small></div>`).join('')}</div>
      <small>${esc(deskDate(s.at))} · Hora de Quito · ${s.connected?'MailerLite configurado':'MailerLite por conectar'}</small></section>
      <div class="tiles desk-team">${deskAgents.map(([ic,name,desc,act,label],i)=>`<article class="card"><div class="panel-title"><span class="tile tone${i%4}">${icon(ic,21)}</span><small>0${i+1}</small></div><h2>${name}</h2><p>${desc}</p>${btn(label,act,'small','ArrowRight')}</article>`).join('')}</div>`;
  }
  if(deskTab==='inbox')node.innerHTML=deskInbox(s);
  if(deskTab==='launch')node.innerHTML=deskLaunch(s);
  if(deskTab==='research')node.innerHTML=deskResearch();
  if(deskTab==='market')node.innerHTML=deskMarket();
}
function deskInbox(s){
  const boxes=data.senders.map(box=>{
    const r=s.boxes.find(v=>v.id===box.id);
    return `<tr><td><b>${esc(box.email)}</b><small>${esc(boxName(box))}</small></td><td><span class="badge ${r?.status==='Lectura verificada'?'green':'amber'}">${esc(r?.status||'Sin revisar')}</span>${r?.reason?'<small>'+esc(r.reason)+'</small>':''}<small>${esc(deskDate(r?.checked))}</small></td>
      ${['total','unread','replies','bounces'].map(k=>'<td>'+(r?.status==='Lectura verificada'?r[k]:'—')+'</td>').join('')}
      <td>${r?.status==='Lectura verificada'?btn('Abrir','openbox:'+box.id,'small'):btn('Revisar','go:senders','small')}</td></tr>`;
  });
  return `<section class="card work"><div class="panel-title"><h2>Lectura por buzón</h2>${btn('Revisar ahora','desk-scan','primary','RefreshCw')}</div>
    <div class="actions">${btn(s.monitor?'Pausar monitor':'Activar monitor','desk-monitor','small','Clock')}<small>${s.monitor?'Revisión automática cada 4 horas':'Monitor en pausa'} · Solo lectura</small></div>
    <p>Últimos 8 mensajes de Gmail y 15 de los demás buzones. Las cifras son una muestra reciente. Los posibles rebotes y respuestas requieren revisión.</p>
    <div class="scroll"><table><thead><tr><th>Buzón</th><th>Estado</th><th>Leídos por el agente</th><th>Sin abrir</th><th>Respuestas</th><th>Rebotes</th><th></th></tr></thead><tbody>${boxes.join('')}</tbody></table></div></section>
    <div class="columns"><section class="card work"><h2>Seguimientos · ${s.followups.length}</h2>
    <p>Los seguimientos esperan el intervalo previsto. Una respuesta detiene la secuencia y una baja bloquea el contacto.</p>
    <div class="scroll-list">${s.followups.map(x=>`<div class="product-row"><div><b>${esc(x.name)}</b><small>${esc(x.email)} · ${dateText(x.date,true)}</small><small>${esc(x.reason)}</small></div>
    ${x.action==='Revisar hoy'?btn('Revisar','desk-plan:'+x.campaign,'small'):x.action==='Revisar CRM'?btn('Abrir CRM','go:crm','small'):esc(x.action)}</div>`).join('')||empty('CalendarDays','Sin seguimientos pendientes')}</div></section>
    <section class="card work"><h2>Mensajes para revisar</h2><p>${s.blocked} direcciones con posible baja o rebote. Comprueba el mensaje antes de responder.</p>
    <div class="scroll-list">${s.items.map(x=>`<div class="product-row"><div><b>${esc(x.subject||x.kind)}</b><small>${esc(x.email||'Revisar destinatario')} · ${dateText(x.at)}</small><small>${esc(x.kind)} · ${esc(x.action)}</small></div>
    ${btn('Bandeja','openbox:'+x.sender,'small')}</div>`).join('')||empty('Inbox','Sin mensajes clasificados')}</div></section></div>`;
}
function deskLaunch(s){
  const list=data.campaigns.filter(c=>c.example==null),c=list.find(x=>x.id===deskCampaign)||list[0];
  const seq=c?.sequence||[{subject:c?.name,sender:c?.sender}];
  if(!seq[deskStep])deskStep=0;
  deskCampaign=c?.id||'';
  return `<div class="columns"><section class="card work"><div class="panel-title"><h2>Envío por campaña</h2>${icon('Send')}</div>
    ${c?selectField('Borrador','deskCampaign',list.map(x=>[x.id,x.name]),c.id,'')+
    selectField('Correo de la secuencia','deskStep',seq.map((m,i)=>[String(i),(i+1)+' · '+m.subject]),String(deskStep),'')+
    `<div class="facts"><div>Público<b>${typeName(c.kind)}</b></div><div>Lista<b>${esc(c.audience||'Sin asignar')}</b></div><div>Remitente<b>${esc(seq[deskStep].sender||'Sin asignar')}</b></div><div>Con permiso en la lista<b>${recipients(c).length}</b></div></div>
    <div class="actions">${btn('Asignar buzones','desk-assign:'+c.id,'small','Mail')}${btn('Editar campaña','edit-campaign:'+c.id,'small','SquarePen')}</div>
    ${s.connected?btn('Elegir grupo y revisar','desk-groups','primary','ListChecks'):note('Conecta MailerLite para validar el grupo y preparar el envío.') }`:empty('Send','Crea una campaña para empezar',btn('Redactar','go:agents'))}
    </section><section class="card work"><div class="panel-title"><h2>MailerLite</h2><span class="badge ${s.connected?'green':'amber'}">${s.connected?'Configurado':'Pendiente'}</span></div>
    <p>El remitente debe estar verificado en MailerLite. La opción de crear HTML por API depende del plan. El grupo debe coincidir con todos los elegibles después de las exclusiones.</p>
    <p>Se requiere una aprobación por paso. Los cambios de lista, bajas y respuestas se comprueban otra vez antes del envío.</p>
    ${s.connected?btn('Desconectar','desk-disconnect'):btn('Conectar MailerLite','desk-connect','primary','Link')}
    ${external('https://dashboard.mailerlite.com/integrations/api','Administrar API de MailerLite')}</section></div>
    <section class="card work"><h2>Historial de campañas</h2><div class="scroll"><table><thead><tr><th>Correo</th><th>Estado</th><th>Grupo</th><th>Aperturas únicas</th><th>Clics únicos</th><th>Rebotes duros</th><th>Bajas</th><th></th></tr></thead>
    <tbody>${s.history.map(x=>`<tr><td><b>${esc(x.subject)}</b><small>${esc(x.sender)} · ${dateText(x.at)}</small></td>
    <td>${esc(({sent:'Enviado',accepted:'Aceptado',unknown:'Verificar',prepared:'Preparado',locked:'En revisión',not_sent:'Sin envío'})[x.status])}</td>
    <td>${x.count}</td>${['opens','clicks','bounces','unsubscribed'].map(k=>'<td>'+esc(x.metrics?.[k]??'—')+'</td>').join('')}
    <td>${x.external&&x.status!=='not_sent'?btn('Consultar','desk-metrics:'+x.id,'small'):''}</td></tr>`).join('')}</tbody></table></div>
    ${s.history.length?'':empty('ChartLine','Sin envíos desde este centro')}</section>`;
}
function deskResearch(){
  const f=deskFeed;
  return `<section class="card work"><h2>Descubrir empresas y señales</h2>
    <p>El término se consulta en fuentes públicas. La ciudad determina el pronóstico y el país del indicador económico. Las empresas encontradas se guardan sin permiso de envío.</p>
    <div class="fields">${field('Sector, tecnología o necesidad','researchTerm',deskQuery,'search',false,'Ej. field service') }${selectField('Contexto local','researchCity',cityOptions,deskCity,'')}</div>
    <div class="actions">${btn('Investigar','desk-research','primary','Search')}${btn('Extraer de una página','desk-extract','','Globe2')}${f?btn('Comparar productos','desk-products','','ChartLine'):''}</div>
    <div id="deskProgress"></div>
    ${f?`<div class="actions">${f.sources.map(x=>`<span class="badge ${x.ok?'green':'amber'}">${esc(x.source)} · ${x.ok?x.count:'No disponible'}</span>`).join('')}</div>
    <small>${esc(f.term)} · ${esc(f.city)} · ${esc(deskDate(f.at))}. Pronóstico resumido de ${external('https://api.met.no/','MET Norway')} · ${external('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')}</small>`:''}</section>
    ${f?`<section class="card work"><div class="panel-title"><h2>Resultados · ${f.items.length}</h2>${btn('Usar en redacción','desk-write','','Sparkles')}</div>
    ${f.items.map((x,i)=>`<div class="product-row"><span class="tile tone${i%4}">${icon(x.company?'Building2':'Globe2')}</span><div>${external(x.url,x.name)}<small>${esc(x.source)} · ${esc(x.signal)}</small>${x.company?`<small>${esc(x.email||'Sin correo corporativo publicado')} ${x.website?external(x.website,'Sitio oficial'):''}</small>`:''}</div>
    ${x.company?btn('Guardar prospecto','desk-prospect:'+i,'small'):''}</div>`).join('')||empty('Search','Prueba otro término')}</section>`:''}`;
}
function deskMarket(){
  const r=deskRank,a=deskEditorial;
  return `<section class="card work"><div class="panel-title"><h2>Productos con oportunidad</h2>${btn('Evaluar catálogo','desk-products','primary','ChartLine')}</div>
    ${a?`<div class="product-row"><span class="tile tone1">${icon('Sparkles')}</span><div><b>${esc(a.name)} · Propuesta de IA</b><small>${esc(a.topic)} · ${esc(a.where)} · ${esc(a.language)} · ${esc(deskDate(a.at))}</small>
    <p>${esc(a.draft.emails[0].subject)}</p><small>Tres correos y una página · ${a.reviewed?'Segunda revisión realizada':'Pendiente de revisión'}</small></div>${btn('Abrir propuesta','desk-editorial','primary')}</div>`:''}
    <p>La selección combina coincidencias de tema y señales públicas con actividad del catálogo. Las compras acumuladas pueden incluir productos gratuitos. El orden no predice conversiones.</p>
    <div id="deskProgress"></div>
    ${r?note((r.live?'Gumroad consultado · '+r.count+' productos publicados.':'Gumroad no respondió. Se usó el catálogo guardado.')+' '+(r.asOf?'Ventas de 30 días al '+dateText(r.asOf,true)+'. ':'')+(r.feed?'Investigación de «'+esc(r.feed.term)+'».':'Investiga un tema en Prospección para incorporar señales.')):btn('Buscar señales primero','desk-tab:research','','Search')}
    ${r?.feed?.items?.length?`<div class="toolbar">${selectField('Idioma','deskLanguage',['Español','Inglés','Portugués'],'Español','')}${btn('Proponer campaña del catálogo','desk-produce','primary','Sparkles')}</div><small>Workers AI selecciona la primera oferta disponible del ranking. Sustituye la propuesta pendiente. Los borradores guardados se conservan.</small>`:''}
    ${(r?.rank||[]).map((x,i)=>`<div class="product-row"><span class="tile tone${i%4}">${i+1}</span><div>${external(x.url,x.name)}
    <small>Ventas del corte · ${esc(x.sales??'—')} / Compras acumuladas · ${esc(x.orders??'—')} / Señales · ${x.signals}</small><p>${esc(x.angle)}</p>
    ${x.refs.map(a=>external(a.url,a.source)).join(' ')}</div>${btn('Redactar con IA','desk-recommend:'+i,'small','Sparkles')}</div>`).join('')}</section>`;
}

function saveProspectRows(rows){
  const saved=new Set(data.contacts.map(x=>x.email||x.origin));
  let added=0;
  for(const x of rows){
    if(!x.company||!safeURL(x.url)||saved.has(x.email||x.url))continue;
    if(x.email&&!validMail(x.email))continue;
    data.contacts.push({id:id(),email:x.email||'',company:x.name,kind:'corporate',list:'Prospección pública',source:x.source,origin:x.url,created:new Date().toISOString(),
      permission_status:'pending',permission_source:'',permission_date:'',job_title:'',first_name:'',last_name:''});
    saved.add(x.email||x.url);added++;
  }
  if(!added)return toast('Sin registros nuevos. Comprueba los duplicados.');
  const name='Prospección pública',list=data.lists.find(l=>l.name===name)||{id:id(),name};
  list.count=data.contacts.filter(c=>c.list===name).length;
  if(!data.lists.includes(list))data.lists.push(list);
  closeModal();save();toast(added+' prospecto(s) sin habilitar para envío.');
}
function deskMenu(key){deskTab=key;go('outreach')}
async function outreachAction(act,key){
  if(act==='tab')return deskMenu(key);
  if(act==='inbox'){deskMenu('inbox');return}
  if(act==='plan'){deskCampaign=key;deskStep=0;return deskMenu('launch')}
  if(example)return workspace();
  if(deskBusy)return toast('Espera a que termine la consulta.');
  await queue;if(dirty)return toast('Guarda los cambios pendientes antes de continuar.');
  if(act==='monitor'){await deskCall('monitor',{enabled:!deskSnapshot.monitor});return loadOutreach()}
  if(act==='reload')return loadOutreach();
  if(act==='scan'){deskTab='inbox';history.replaceState(null,'','#'+routeFragment());$$('.desk-tabs button').forEach(b=>b.classList.toggle('primary',b.dataset.action==='desk-tab:inbox'));return loadOutreach('scan')}
  if(act==='produce'){
    const node=$('#deskProgress'),language=val('deskLanguage');
    deskBusy=true;node.innerHTML=deskWait('Evaluando el catálogo, escribiendo y revisando…');
    try{
      deskEditorial=(await deskCall('produce',{language})).item;
      if(node.isConnected)drawDesk();
    }finally{deskBusy=false;if(node.isConnected)node.textContent=''}
    return;
  }
  if(act==='editorial'){
    const a=deskEditorial;
    selectedProduct=data.products.findIndex(x=>x.url===a.productUrl);
    if(selectedProduct<0)return toast('El producto ya no está en el catálogo.');
    targetId='';go('agents');
    $('#agentCountry').value=a.where;$('#agentLang').value=a.language;$('#agentGoal').value=a.goal;
    proposal={product:data.products[selectedProduct],kind:'corporate',audience:'',goal:a.goal,country:a.where,lang:a.language,draft:a.draft,analysis:a.analysis,source:a.reviewed?'IA · revisado':'IA · sin revisión'};
    $('#proposal').innerHTML=proposalHTML();
    return;
  }
  if(act==='research'||act==='products'){
    const p=$('#deskProgress');
    deskBusy=true;
    try{
      if(act==='research'){
        deskQuery=val('researchTerm');deskCity=val('researchCity');
        if(deskQuery.length<2||deskQuery.includes('@'))return toast('Usa un término de negocio sin datos personales.');
        p.innerHTML=deskWait('Consultando diez fuentes públicas…');
        deskFeed=await deskCall('radar',{term:deskQuery,city:deskCity});
        if(p.isConnected)drawDesk();
      }else{
        p.innerHTML=deskWait('Comparando señales y catálogo…');
        deskRank=await deskCall('products');deskFeed=deskRank.feed||deskFeed;
        if(p.isConnected)deskMenu('market');
      }
    }finally{deskBusy=false;if(p?.isConnected)p.textContent=''}
    return;
  }
  if(act==='write'||act==='recommend'){
    const x=act==='recommend'?deskRank.rank[key]:null;
    selectedProduct=x?data.products.findIndex(p=>x.url===p.url):0;
    if(selectedProduct<0)return productDialog(x);
    signals=x?.refs?.length?x.refs:(deskFeed?.items||[]);
    termUsed=deskFeed?.term||'Mercado';targetId='';go('agents');
    if(x)$('#agentGoal').value=x.angle;
    if($('#withSignals'))$('#withSignals').checked=true;
    if(x){
      const current=cityOptions.find(a=>a[1]===deskFeed?.city);
      if(current)$('#agentCountry').value=current[1];
      if(['miami','houston'].includes(current?.[0]))$('#agentLang').value='Inglés';
      await generate(true);
    }
    return;
  }
  if(act==='prospect')return saveProspectRows([deskFeed.items[key]]);
  if(act==='extract')return showModal('Extraer contactos de empresa',note('Pega texto o HTML de una página pública que permita su reutilización. Solo se extraen buzones de función. Ningún script se ejecuta.')+
    field('Empresa','extractName')+field('Página de origen HTTPS','extractURL','','url')+field('Texto o HTML','extractText','','textarea',true),'desk-parse','Revisar coincidencias');
  if(act==='parse'){
    const name=val('extractName'),url=val('extractURL');
    if(!name||!safeURL(url))return toast('Indica la empresa y una URL HTTPS válida.');
    const body=val('extractText').slice(0,400000).replace(/&#(?:64|x40);/gi,'@');
    const contacts=[...new Set((body.match(/[\w.+%-]+@[\w.-]+\.[a-z]{2,}/ig)||[]).map(x=>x.toLowerCase()).filter(x=>/^(ventas|sales|contact|contacto|info|business|partners|office|hello|hola|marketing|comercial|press|soporte|support|partnerships)@/.test(x)))].slice(0,30);
    if(!contacts.length)return toast('No se encontraron buzones corporativos generales.');
    outreachAction.extracted=contacts.map(email=>({email,name,url,source:'Web pública',company:true}));
    return showModal('Revisar prospectos',note('Se agregarán como pendientes, sin permiso de envío.')+contacts.map(x=>'<p>'+esc(x)+'</p>').join(''),'desk-save-extract','Guardar prospectos');
  }
  if(act==='save-extract')return saveProspectRows(outreachAction.extracted);
  if(act==='assign'){
    const c=find('campaigns',key);
    return showModal('Asignar remitentes',note('Elige una cuenta autorizada para cada correo. El remitente debe estar verificado en MailerLite.')+(c.sequence||[c]).map((m,i)=>selectField('Paso '+(i+1)+' · '+esc(m.subject||c.name),'deskSender'+i,data.senders.map(x=>x.email),m.sender,'Sin asignar')).join(''),'desk-assign-save:'+key);
  }
  if(act==='assign-save'){
    const c=find('campaigns',key);
    (c.sequence||[c]).forEach((m,i)=>m.sender=val('deskSender'+i));
    c.sender=val('deskSender0');c.updated=new Date().toISOString();return finish('Remitentes actualizados','outreach');
  }
  if(act==='connect')return showModal('Conectar MailerLite',note('Usa una credencial de la cuenta que administra los grupos. Se valida en el servidor y se guarda cifrada. El panel no crea suscriptores.')+
    '<label class="field">Token de API<input type="password" autocomplete="off" spellcheck="false" id="deskToken"></label>','desk-connect-save','Validar conexión');
  if(act==='disconnect')return showModal('Desconectar MailerLite',note('Se retirará el acceso a la cuenta guardada en AliceMail.'),'desk-remove','Desconectar');
  deskBusy=true;
  try{
    if(act==='connect-save'||act==='remove'||act==='metrics'){
      const credential=$('#deskToken')?.value.trim();
      if($('#deskToken'))$('#deskToken').value='';
      await deskCall(act==='metrics'?'metrics':act==='remove'?'disconnect':'connect',{credential,id:key});closeModal();return loadOutreach();
    }
    if(act==='groups'){
      const node=$('#outreachDesk');
      const {groups}=await deskCall('groups');
      if(!node?.isConnected)return;
      return showModal('Grupo de MailerLite',groups.length?selectField('Suscriptores activos','deskGroup',groups.map(g=>[g.id,g.name+' · '+g.count]))+note('Solo se aceptan grupos que coincidan exactamente con la lista elegible y sin exclusiones.'):note('No hay grupos. Crea uno con tus suscriptores activos en MailerLite.'),groups.length?'desk-preview':'','Validar grupo');
    }
    if(act==='preview'){
      const control=$('#deskGroup'),params={campaign:deskCampaign,step:deskStep,group:val('deskGroup')};
      const result=await deskCall('preview',params);
      if(!control?.isConnected)return;
      deskPreview={...params,ticket:result.ticket,expires:result.expires};
      showModal('Revisar envío real',`<p><b>${esc(result.subject)}</b></p><p>De ${esc(result.sender)} · ${result.count} destinatarios · ${result.excluded} excluidos</p>
        <details><summary>Ver destinatarios</summary><pre>${esc(result.members.join('\n'))}</pre></details>
        <iframe title="Vista previa del mensaje" id="sampleFrame" sandbox=""></iframe>
        <label class="desk-approval"><input type="checkbox" id="deskConfirm"> Confirmo que el consentimiento cubre esta oferta y autorizo el envío inmediato a estas ${result.count} direcciones.</label>`,'desk-dispatch','Enviar ahora');
      const safe=result.html.replace(/<script[\s\S]*?<\/script>/gi,'').replace(/<meta\b[^>]*>/gi,'').replace(/<base\b[^>]*>/gi,'');
      $('#sampleFrame').srcdoc=`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">${safe}`;
      return;
    }
    if(act==='dispatch'){
      if(!$('#deskConfirm')?.checked||!deskPreview)return toast('Confirma el grupo y la autorización.');
      const params=deskPreview;deskPreview=null;
      $('#feedback').textContent='Revisando exclusiones y enviando…';
      const response=await deskCall('dispatch',{...params,confirm:true,purpose:true});
      closeModal();await loadOutreach();toast('Solicitud aceptada por MailerLite · '+response.id);return;
    }
  }finally{deskBusy=false}
}
document.addEventListener('change',e=>{
  if(e.target.id==='deskCampaign'){deskCampaign=e.target.value;deskStep=0;drawDesk()}
  if(e.target.id==='deskStep'){deskStep=Number(e.target.value);drawDesk()}
});
