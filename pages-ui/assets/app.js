'use strict';
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const KEY='alicemail-demo-v2', SAMPLE_KEY='alicemail-sample-v1', MODE='alicemail-mode';
const routes = {
  overview:['Resumen','LayoutDashboard',overview],campaigns:['Campañas','Send',campaigns],
  audiences:['Audiencias','Users',audiences],senders:['Remitentes','Mail',senders],
  studio:['Studio','Paintbrush',studio],crm:['CRM y revisitas','ContactRound',crm],
  agents:['Agentes','Sparkles',agents],reports:['Resultados','ChartNoAxesCombined',reports]
};
const themes={lake:['Lago','Mountain'],sunset:['Atardecer','Sunset'],light:['Lima','Sun']};
const stageNames=['nuevo','contactado','calificado','propuesta','ganado','nutrir','perdido'];
const modal=$('#modal');
function read(store,key) {
  try{return window[store].getItem(key)}catch{return null}
}
function write(store,key,value) {
  try{window[store].setItem(key,value);return true}catch{return false}
}
function loadWorkspace(seed,key){
  try{
    const stored=JSON.parse(read('sessionStorage',key)||'{}');
    for(const field in seed)if(Array.isArray(stored[field]))seed[field]=stored[field];
  }catch{toast('No se pudo leer la sesión anterior.')}
  return seed;
}
const own=loadWorkspace(makeWorkspace(),KEY);
let samples;
let example=read('sessionStorage',MODE)==='sample'||(!read('sessionStorage',MODE)&&!Object.values(own).some(a=>a.length));
function activeData(){
  if(!example)return own;
  if(!samples)samples=loadWorkspace(makeSamples(),SAMPLE_KEY);
  return samples;
}
let data=activeData(),route=currentRoute(),theme=read('localStorage','alicemail-look')||'lake';
let selectedDesign=null,editingId=null,csvRows=null,contactPage=0,listFilter='',campaignFilter='',modalSubmit='';
let compact=read('localStorage','alicemail-mini')==='1';
const mobile=matchMedia('(max-width: 900px)');
function save(){
  // Do not persist the generated address book. It is rebuilt only in sample mode.
  const {contacts,...rest}=data;
  return write('sessionStorage',example?SAMPLE_KEY:KEY,JSON.stringify(example?rest:data));
}
function id(){return crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2)}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function num(n){return n.toLocaleString('es-EC')}
function pct(n){return n.toLocaleString('es-EC',{maximumFractionDigits:1})+'%'}
function dateText(v,year=false){
  if(!v)return '—';
  const d=new Date(String(v).length===10?v+'T12:00:00':v);
  return isNaN(d)?'—':d.toLocaleDateString('es-EC',{day:'numeric',month:'short',year:year?'numeric':undefined}).replaceAll(' de ',' ').replaceAll('.','');
}
function contactName(c){return [c.first_name,c.last_name].filter(Boolean).join(' ')||c.email}
function eligible(c){return c.permission_status==='granted'&&!c.suppressed&&!!c.permission_source&&!!c.permission_date}
function contactLists(){return [...new Set(data.contacts.map(c=>c.list||'General'))]}
function icon(name,size=19){return `<svg class="ico" aria-hidden="true" width="${size}" height="${size}"><use href="assets/icons.svg#${name}"/></svg>`}
function btn(label,act,cls='',name=''){return `<button type="button" class="btn ${cls}" data-action="${esc(act)}">${name?icon(name,17):''}${label}</button>`}
function iconBtn(name,label,act,cls=''){return `<button type="button" class="icon-btn ${cls}" aria-label="${label}" title="${label}" data-action="${act}">${icon(name)}</button>`}
function linkIcon(key,label){return `<a href="#${key}" class="icon-btn go" aria-label="${label}" title="${label}">${icon('ArrowUpRight',17)}</a>`}
function moreLink(key,label){return `<a class="more" href="#${key}">${label} ${icon('ArrowRight',15)}</a>`}
function head(title,actions='',desc=''){
  return `<div class="page-head"><h1>${title}</h1><div class="actions">${actions}</div></div>${desc?note(desc):''}`;
}
function note(text){return `<div class="notice">${icon('Info',17)}<div>${text}</div></div>`}
function empty(name,title,action=''){return `<div class="empty">${icon(name,28)}<b>${title}</b>${action}</div>`}
function toast(msg){
  const t=$('#toast'); t.textContent=msg;
  if(modal.open){$('#feedback').textContent=msg;return}
  t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),3000);
}
function currentRoute(){
  const key=location.hash.slice(1);
  return Object.hasOwn(routes,key)?key:'overview';
}
function go(key,keep=false,fromHistory=false){
  closeModal();menu(false);
  if(!keep){listFilter='';campaignFilter='';contactPage=0}
  selectedDesign=null;
  if(!Object.hasOwn(routes,key))key='overview';
  if(!fromHistory&&location.hash!=='#'+key)history.pushState(null,'','#'+key);
  route=key;render();window.scrollTo(0,0);
}
function changeMode(useSamples){
  example=useSamples;write('sessionStorage',MODE,useSamples?'sample':'own');
  data=activeData();visibleSeries=new Set([0,1]);listFilter='';contactPage=0;campaignFilter='';
}
function finish(msg,key=route,keep=false) {
  const stored=save();
  closeModal();
  if(keep)render();else go(key);
  toast(stored?msg:'Sin espacio para guardar. Los cambios solo durarán hasta recargar la página.');
}
function applyLook(){
  if(!Object.hasOwn(themes,theme))theme='lake';
  document.body.dataset.theme=theme;
  document.body.classList.toggle('compact',compact&&!mobile.matches);
}
function menu(isOpen){
  document.body.classList.toggle('nav-open',isOpen);
  $('#menuToggle')?.setAttribute('aria-expanded',String(isOpen));
  $('.main').inert=isOpen;
  if(isOpen)$('#sidebar .close-nav').focus();
}
function shell() {
  applyLook();
  const nav=Object.entries(routes).map(([key,[title,name]],i)=>
    (i===0?'<span class="nav-label">Principal</span>':i===5?'<span class="nav-label">Gestión</span>':'')+
    `<a href="#${key}" title="${title}" aria-label="${title}" ${route===key?'aria-current="page"':''}>
      ${icon(name)}<span>${title}</span>${key==='audiences'?`<em>${num(data.contacts.length)}</em>`:''}</a>`).join('');
  $('#sidebar').innerHTML=`<div class="brand-line">
    <a class="brand" href="#overview"><img src="assets/mark.svg" width="34" height="34" alt=""><span>AliceMail</span></a>
    ${iconBtn(compact?'PanelLeftOpen':'PanelLeftClose',compact?'Expandir menú':'Contraer menú','collapse','collapse')}
    ${iconBtn('X','Cerrar menú','menu','close-nav')}
    </div>
    <button class="workspace" data-action="workspace" aria-label="Cambiar espacio" title="Cambiar espacio">
      <span class="org">${icon('Building2',18)}</span><span><b>AliceLabs</b><small>Espacio de trabajo</small></span>${icon('ChevronsUpDown',15)}
    </button>
    <nav aria-label="Secciones">${nav}</nav>
    <div class="sidebar-end">
      <button data-action="theme" title="Apariencia" aria-label="Apariencia">${icon('Palette')}<span>Apariencia</span></button>
      <button data-action="help" title="Ayuda" aria-label="Ayuda">${icon('CircleHelp')}<span>Ayuda</span></button>
      <div class="mode-box"><b>${icon(example?'FlaskConical':'HardDrive',16)}${example?'Modo de ejemplo':'Sesión local'}</b>
        <p>${example?'Explora el panel con datos ficticios.':'Tus cambios se guardan en esta pestaña.'}</p>
        <button data-action="${example?'own':'sample'}">${example?'Usar mis datos':'Ver ejemplo'} ${icon('ArrowRight',15)}</button>
      </div>
    </div>`;
  $('#topbar').innerHTML=`<button class="round" id="menuToggle" aria-label="Abrir menú" aria-controls="sidebar" aria-expanded="false" data-action="menu">${icon('Menu')}</button>
    <button class="quick-search" data-action="search" aria-label="Buscar en AliceMail">${icon('Search',18)}<span>Buscar en AliceMail...</span><kbd>Ctrl K</kbd></button>
    <div class="top-right">
      <button class="mode" data-action="workspace" title="Cambiar espacio"><i></i><span>${example?'Datos de ejemplo':'Mi espacio'}</span>${icon('ChevronDown',14)}</button>
      <button class="round palette" aria-label="Cambiar tema" title="Cambiar tema" data-action="theme"><span></span></button>
      <button class="round bell" aria-label="Notificaciones" title="Notificaciones" data-action="alerts">${icon('Bell',18)}${openTasks().length?'<i></i>':''}</button>
      <button class="round profile" aria-label="Perfil de AliceLabs" title="Perfil de AliceLabs" data-action="profile">AL</button>
    </div>`;
}
function render(){
  shell();
  document.title='AliceMail · '+routes[route][0];
  $('#pageContent').innerHTML=selectedDesign&&route==='studio'?editor():routes[route][2]();
  bindChart();
  if($('#designHtml'))previewDesign();
}
function showModal(title,body,submit='',label='Guardar'){
  closeModal();
  modalSubmit=submit;
  modal.innerHTML=`<div class="modal-head"><h2 id="modalTitle">${esc(title)}</h2>${iconBtn('X','Cerrar','close')}</div>
    <div class="modal-body">${body}<div id="feedback" role="alert"></div></div>
    ${submit?`<div class="modal-end">${btn('Cancelar','close')}${btn(label,submit,'primary')}</div>`:''}`;
  modal.showModal();
  const target=$('input:not([type=file]),select,textarea',modal);
  if(target)target.focus({preventScroll:true});
}
function closeModal(){if(modal.open)modal.close();modal.innerHTML='';modalSubmit='';csvRows=null}
function workspace(){
  showModal('Espacio de trabajo',`<div class="choices">
    ${[['own','HardDrive','Mi espacio','Tus contactos y borradores de esta pestaña.'],['sample','FlaskConical','Datos de ejemplo','Una simulación independiente con registros ficticios.']].map(([key,name,title,desc])=>
    `<button data-action="${key}" aria-pressed="${(key==='sample')===example}">${icon(name,23)}<span><b>${title}</b><small>${desc}</small></span>${(key==='sample')===example?icon('Check'):''}</button>`).join('')}
    </div>${note('Los cambios duran hasta cerrar la pestaña. Los envíos están desactivados en ambos espacios.')}`);
}
function appearance(){
  showModal('Apariencia',`<div class="choices looks">${Object.entries(themes).map(([key,[label]])=>
    `<button class="${key}" data-action="look:${key}" aria-pressed="${theme===key}"><span></span>${label}${key===theme?icon('Check',17):''}</button>`).join('')}</div>`);
}
function alerts(){
  showModal('Revisitas pendientes',openTasks().map(t=>taskLine(t,true)).join('')||empty('CalendarCheck2','No tienes tareas pendientes.'));
}
function help(){
  showModal('Ayuda de AliceMail',`<h3>Prepara una campaña</h3>
    <ol><li>Selecciona <b>Mi espacio</b> y carga un CSV en Audiencias.</li><li>Registra un remitente y crea un correo en Studio.</li><li>Combina los elementos en un borrador de Campañas.</li><li>Organiza las revisitas en el CRM.</li></ol>
    <p>Usa <kbd>Ctrl K</kbd> para buscar. En los gráficos, selecciona las series y recorre las fechas con las flechas del teclado.</p>
    ${note('Esta versión funciona en la pestaña actual. Al cerrarla se pierden los cambios. No envía correos ni necesita claves.')}${btn('Elegir espacio','workspace','primary','ArrowRightLeft')}`);
}
function searchRows(q) {
  const items=Object.entries(routes).map(([route,[title,name]])=>[title,'Sección',name,'go:'+route]);
  items.push(['Nueva campaña','Acción','Plus','new-campaign'],['Importar CSV','Acción','Upload','import']);
  data.campaigns.forEach(c=>items.push([c.name,'Campaña','Send','edit-campaign:'+c.id]));
  data.designs.forEach(d=>items.push([d.name,'Studio','Paintbrush','edit-design:'+d.id]));
  data.opportunities.forEach(o=>items.push([o.title,o.contact,'ContactRound','stage:'+o.id]));
  data.contacts.forEach(c=>items.push([contactName(c),c.email,'Users','contact:'+c.id,c.company]));
  return items.filter(([title,sub,,,extra])=>matches(q,title,sub,extra)).slice(0,12).map(([title,sub,name,act])=>
    `<button data-action="${esc(act)}">${icon(name,18)}<span class="truncate">${esc(title)}<small>${esc(sub)}</small></span>${icon('ArrowUpRight',15)}</button>`).join('')||empty('Search','No se encontraron coincidencias');
}
function search(){
  showModal('Buscar en AliceMail',`<input id="globalSearch" type="search" aria-label="Buscar" placeholder="Contactos, campañas, diseños o secciones" autocomplete="off"><div id="matches" class="choices">${searchRows('')}</div>`);
}
function matches(q,...values){
  const normalize=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  return normalize(values.join(' ')).includes(normalize(q.trim()));
}

function field(label,key,value='',type='text',wide=false,hint='') {
  const input=type==='textarea'?`<textarea id="${key}" rows="3">${esc(value)}</textarea>`:
    `<input id="${key}" value="${esc(value)}" type="${type}" placeholder="${esc(hint)}" maxlength="180">`;
  return `<label class="field ${wide?'wide':''}">${label}${input}</label>`;
}
function options(items,selected,prompt){
  return (prompt?`<option value="">${prompt}</option>`:'')+
    items.map(item=>{
      const [v,name]=Array.isArray(item)?item:[item,item];
      return `<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(name)}</option>`;
    }).join('');
}
function selectField(label,key,items,selected='',prompt='Seleccionar',wide=false){
  return `<label class="field ${wide?'wide':''}">${label}<select id="${key}">${options(items,selected,prompt)}</select></label>`;
}
function localHint(){
  return `<p class="local-hint">${icon('Info',15)} ${example?'Guardarás en el ejemplo. Para trabajar con tus registros, elige Mi espacio.':'Guardado local en esta pestaña. Envíos desactivados.'}</p>`;
}
const val=s=>$('#'+s).value.trim();
const find=(kind,key)=>data[kind].find(item=>item.id===key);
function audiences(){
  return head('Audiencias',btn('Plantilla CSV','csv-template','','Download')+btn('Importar CSV','import','primary','Upload'))+
    `<section class="card"><div class="toolbar"><label class="search-field">${icon('Search',17)}
    <input id="contactSearch" aria-label="Buscar contactos" type="search" placeholder="Nombre, empresa o correo"></label>
    <select id="listFilter" aria-label="Filtrar por lista">${options(contactLists(),listFilter,'Todas las listas')}</select>
    <span class="badge green">${num(data.contacts.filter(eligible).length)} con permiso</span></div>
    <div id="contactTable">${contactTable('')}</div></section>`;
}
function contactTable(q){
  const matchesFilter=data.contacts.filter(c=>(!listFilter||(c.list||'General')===listFilter)&&matches(q,c.email,contactName(c),c.company));
  const start=contactPage*15;
  const rows=matchesFilter.slice(start,start+15);
  if(!rows.length)return empty('Users',data.contacts.length?'Sin coincidencias':'Aún no hay contactos',data.contacts.length?'':btn('Importar CSV','import'));
  return `<div class="scroll"><table><thead><tr><th>Contacto</th><th>Empresa</th><th>Origen del permiso</th><th>Estado</th><th>Lista</th></tr></thead>
    <tbody>${rows.map((c,i)=>`<tr><td><button class="person" data-action="contact:${esc(c.id)}">
    <span class="tile tone${i%4}">${esc(contactName(c)[0])}</span><span><b>${esc(contactName(c))}</b><small>${esc(c.email)}</small></span></button></td>
    <td>${esc(c.company||'—')}</td><td>${esc(c.permission_source||'Sin evidencia')}<small>${dateText(c.permission_date,true)}</small></td>
    <td><span class="badge ${eligible(c)?'green':'amber'}">${eligible(c)?'Elegible':'No enviar'}</span></td>
    <td>${esc(c.list||'General')}</td></tr>`).join('')}</tbody></table></div>
    <div class="pager"><span>${num(start+1)}–${num(start+rows.length)} de ${num(matchesFilter.length)}</span>
    ${start>0?iconBtn('ChevronLeft','Anterior','prev'):''}${start+15<matchesFilter.length?iconBtn('ChevronRight','Siguiente','next'):''}</div>`;
}
function contactView(c){
  showModal(contactName(c),`<div class="facts">${[['Correo',c.email],['Empresa',c.company],['Lista',c.list],['Permiso',eligible(c)?'Documentado':'No enviar'],['Fuente',c.permission_source],['Fecha',dateText(c.permission_date,true)]].map(([k,v])=>`<div>${k}<b>${esc(v||'—')}</b></div>`).join('')}</div>`,'new-opportunity:'+c.id,'Nueva oportunidad');
}
const csvHeaders=['email','first_name','last_name','company','job_title','permission_status','permission_source','permission_date'];
function downloadCsv(name,rows){
  const quote=value=>{
    let cell=String(value??'');
    if(/^[\s]*[=+\-@]/.test(cell))cell="'"+cell;
    return '"'+cell.replaceAll('"','""')+'"';
  };
  const csv=rows.map(row=>row.map(quote).join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function openImport(){
  showModal('Importar audiencia',`${note((example?'Al importar pasarás a <b>Mi espacio</b>. ':'')+'El archivo se procesa en esta pestaña. Incluye email, permission_status (granted), permission_source y permission_date (AAAA-MM-DD).')}
    <div class="dropzone" id="dropCsv">${icon('FileSpreadsheet',28)}<b>Arrastra tu CSV aquí</b>
    <div class="actions">${btn('Elegir archivo','pick-csv','small','Upload')}${btn('Plantilla','csv-template','small','Download')}</div></div>
    <div id="csvPreview"></div>${field('Nombre de la lista','listName','','text',true,'Ej. Clientes de enero')}`,'import-save','Importar');
}
function csvRecords(text){
  const sep=text.split(/\r?\n/,1)[0].includes(';')?';':',';
  const records=[]; let row=[],v='',q=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'&&text[i+1]==='"'&&q){v+='"';i++}
    else if(c==='"')q=!q;
    else if(c===sep&&!q){row.push(v.trim());v=''}
    else if((c==='\n'||c==='\r')&&!q){
      row.push(v.trim());if(row.some(Boolean))records.push(row);
      row=[];v='';
    }else v+=c;
  }
  if(q)throw Error('El CSV contiene comillas sin cerrar.');
  row.push(v.trim());if(row.some(Boolean))records.push(row);
  return records;
}
function parseCSV(text){
  const [first,...lines]=csvRecords(text.replace(/^\uFEFF/,''));
  const headers=first?.map(h=>h.toLowerCase())||[];
  for(const k of ['email','permission_status','permission_source','permission_date']){
    if(!headers.includes(k))throw Error('Falta la columna '+k+'.');
  }
  const accepted=[],rejected=[],seen=new Set(own.contacts.map(c=>c.email.toLowerCase()));
  lines.forEach((row,i)=>{
    const item=Object.fromEntries(csvHeaders.map(k=>[k,row[headers.indexOf(k)]||'']));
    const email=item.email.toLowerCase(), date=item.permission_date;
    let reason='';
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))reason='Correo inválido';
    else if(seen.has(email))reason='Correo duplicado';
    else if(item.permission_status.toLowerCase()!=='granted'||!item.permission_source||!date)reason='Falta evidencia de permiso';
    else if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||dayKey(date+'T12:00:00')!==date||date>dayKey())reason='Fecha de permiso inválida';
    if(reason)rejected.push({row:i+2,reason});
    else{
      seen.add(email);
      accepted.push({...item,id:id(),email,permission_status:'granted',suppressed:false,created:new Date().toISOString()});
    }
  });
  return {accepted,rejected};
}
async function previewFile(file){
  const output=$('#csvPreview');if(!file||!output)return;
  csvRows=null;output.textContent='Leyendo archivo…';$('#feedback').textContent='';
  const ticket=++previewFile.count;
  try{
    const rows=parseCSV(await file.text());
    if(!output.isConnected||ticket!==previewFile.count)return;
    csvRows=rows;
    output.innerHTML=`<b>${esc(file.name)}</b><p>${rows.accepted.length} elegibles · ${rows.rejected.length} rechazadas</p>
      ${rows.rejected.slice(0,4).map(x=>`<small>Fila ${x.row} · ${x.reason}</small>`).join('')}`;
  }catch(err){if(ticket===previewFile.count)output.textContent=err.message}
}
previewFile.count=0;
function importSave(){
  const accepted=csvRows?.accepted;
  if(!accepted?.length)return toast('Selecciona un archivo con al menos una fila elegible.');
  const name=val('listName')||'Audiencia importada';
  const updated={...own,contacts:own.contacts.concat(accepted.map(c=>({...c,list:name}))),
    lists:own.lists.map(l=>({...l})),events:[{text:'Importaste '+accepted.length+' contactos',time:new Date().toISOString()},...own.events]};
  const list=updated.lists.find(l=>l.name===name);
  if(list)list.count=updated.contacts.filter(c=>c.list===name).length;
  else updated.lists.push({id:id(),name,count:accepted.length});
  if(!write('sessionStorage',KEY,JSON.stringify(updated)))return toast('El archivo supera el espacio disponible. Reduce el número de filas.');
  Object.assign(own,updated);changeMode(false);go('audiences');
  toast(num(accepted.length)+' contactos importados a Mi espacio.');
}
function senders(){
  return head('Remitentes',btn('Añadir remitente','add-sender','primary','Plus'),
    'Registra únicamente identidades de envío. La conexión al proveedor está desactivada y nunca se solicitan claves.')+
    `<div class="tiles">${data.senders.map((s,i)=>`<article class="card"><div class="panel-title"><span class="tile tone${i%4}">${icon('Mail')}</span>
    ${badge(s.sample?'Ejemplo':'Pendiente')}</div><h2>${esc(s.name)}</h2><p>${esc(s.email)}</p><small>${esc(s.provider)}</small></article>`).join('')||empty('MailPlus','Registra tu primera cuenta',btn('Añadir remitente','add-sender'))}</div>
    <article class="card details"><h2>Antes del envío</h2><p>Verifica la identidad y el dominio con tu proveedor. Revisa SPF, DKIM y DMARC, los límites de envío y la gestión de bajas y rebotes.</p></article>`;
}
function addSender(){
  showModal('Registrar remitente',`<div class="fields">${field('Nombre visible','senderName')}
    ${selectField('Proveedor','senderProvider',['Proveedor de campañas','Resend','Mailgun','Postmark','Otro proveedor'],'','')}
    ${field('Correo del remitente','senderEmail','','email',true,'equipo@tudominio.com')}</div>${localHint()}`,'sender-save');
}
function saveSender(){
  const name=val('senderName'),email=val('senderEmail').toLowerCase();
  if(!name||!email||!$('#senderEmail').checkValidity()||!email.split('@')[1]?.includes('.'))return toast('Completa el nombre y un correo válido.');
  if(data.senders.some(s=>s.email.toLowerCase()===email))return toast('Esa cuenta ya existe.');
  data.senders.push({id:id(),name,email,provider:val('senderProvider')});finish('Remitente pendiente de conexión.','senders');
}

function studio(){
  return head('Studio',btn('Nuevo diseño','new-design','primary','Plus'))+
    `<div class="tiles">${[...data.designs].reverse().map((d,i)=>`<article class="card">
      <div class="panel-title"><span class="tile tone${i%4}">${icon(d.kind==='email'?'Mail':'PanelsTopLeft')}</span>
      <span class="badge blue">${d.kind==='email'?'Correo':'Página de destino'} · v${d.version}</span></div>
      <h2>${esc(d.name)}</h2><p>Actualizado el ${dateText(d.updated,true)}</p>
      ${btn('Editar diseño','edit-design:'+d.id,'small','SquarePen')}</article>`).join('')||empty('Paintbrush','Tu biblioteca está vacía',btn('Crear diseño','new-design'))}</div>`;
}
function newDesign(){
  showModal('Nuevo diseño',field('Nombre','designName')+
    selectField('Tipo','designKind',[['email','Correo electrónico'],['landing_page','Página de destino']],'email','')+
    localHint(),'design-create','Crear diseño');
}
function createDesign(){
  const name=val('designName'),kind=val('designKind');
  if(!name)return toast('Escribe un nombre para el diseño.');
  const created=new Date().toISOString();
  const d={id:id(),name,kind,version:1,created,updated:created,html:kind==='email'?blankEmail:
    blankEmail.replace('Hola, {{first_name}}','Bienvenido').replace(/<p><a.*?<\/p>/,'')};
  data.designs.push(d);
  const ok=save();editDesign(d.id);
  if(!ok)toast('No queda espacio en la sesión. Los cambios se perderán al recargar.');
}
function editDesign(key){
  go('studio'); selectedDesign=key;render();
}
function editor(){
  const d=find('designs',selectedDesign);if(!d)return studio();
  return head(esc(d.name),btn('Volver','back-studio','','ArrowLeft')+btn('Guardar versión','design-save','primary','Save'))+
    `<div class="columns"><section class="card"><div class="panel-title"><h2>Editor HTML</h2><span id="version" class="badge blue">v${d.version}</span></div>
    <textarea id="designHtml" aria-label="Editor HTML" spellcheck="false">${esc(d.html)}</textarea>
    <small>{{first_name}} · {{company}} · {{unsubscribe_url}}</small></section>
    <section class="card"><div class="panel-title"><h2>Vista previa</h2>
    ${iconBtn('Smartphone','Alternar ancho móvil','mobile-preview')}</div><iframe tabindex="-1" id="designPreview" title="Vista previa del diseño" sandbox=""></iframe>
    <small>Vista aislada. Los enlaces y los recursos externos están desactivados.</small></section></div>`;
}
function previewDesign(){
  const f=$('#designPreview'),t=$('#designHtml');if(!f||!t)return;
  const source=t.value.replace(/<script[\s\S]*?<\/script>/gi,'').replace(/<meta\b[^>]*>/gi,'').replace(/<base\b[^>]*>/gi,'');
  f.srcdoc=`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">${source}`;
}
function saveDesign(){
  const d=find('designs',selectedDesign);
  d.html=$('#designHtml').value;d.updated=new Date().toISOString();d.version++;
  $('#version').textContent='v'+d.version;
  toast(save()?'Versión '+d.version+' guardada.':'Sin espacio en la sesión. No se guardó la versión.');
}
function campaigns(){
  const states=['','Borrador',...(example?['En curso','Finalizada']:[])];
  const filtered=sortedCampaigns().filter(c=>!campaignFilter||c.status===campaignFilter);
  return head('Campañas',btn('Nueva campaña','new-campaign','primary','Plus'))+
    `<div class="filters">${states.map(s=>`<button data-action="filter:${s}" aria-pressed="${s===campaignFilter}">${s||'Todas'} <span>${data.campaigns.filter(c=>!s||c.status===s).length}</span></button>`).join('')}</div>
    <div class="tiles">${filtered.map((c,i)=>`<article class="card">
    <div class="panel-title">${campaignIcon(c,i)}${badge(c.status)}</div><h2>${esc(c.name)}</h2>
    <p>${esc(c.goal||'Sin objetivo definido')}</p>
    <small>${esc(c.audience||'Sin audiencia')} · ${dateText(c.updated,true)}</small>
    <div class="actions">${btn(c.example!=null?'Ver resultados':'Editar borrador','edit-campaign:'+c.id,'small',c.example!=null?'ChartLine':'SquarePen')}
    ${iconBtn('Copy','Duplicar como borrador','duplicate:'+c.id)}</div></article>`).join('')||empty('Megaphone','Sin campañas en esta vista',btn('Crear borrador','new-campaign'))}</div>`;
}
function campaignDialog(c={},duplicate=false){
  if(c.example!=null&&!duplicate){
    const totals=campaignStats(c,period);
    showModal(c.name,`<p>${esc(c.goal)}</p>${note('Ejemplo · Últimos '+period+' días · '+esc(c.audience))}
      <div class="facts">${demoMetrics.map((s,i)=>`<div>${s}<b>${num(totals[i])}</b></div>`).join('')}</div>`,'duplicate:'+c.id,'Duplicar como borrador');
    return;
  }
  editingId=duplicate?null:c.id;
  const designs=kind=>data.designs.filter(d=>d.kind===kind).map(d=>[d.id,d.name]);
  showModal(editingId?'Editar campaña':'Nueva campaña',`<div class="fields">
    ${field('Nombre de la campaña','campaignName',duplicate?c.name+' (copia)':c.name,'text',true,'Ej. Boletín de enero')}
    ${selectField('Audiencia','campaignAudience',contactLists(),c.audience,'Sin asignar')}
    ${selectField('Remitente','campaignSender',data.senders.map(s=>s.email),c.sender,'Sin asignar')}
    ${selectField('Diseño de correo','campaignEmail',designs('email'),c.emailDesign,'Sin asignar')}
    ${selectField('Página de destino','campaignLanding',designs('landing_page'),c.landingDesign,'Opcional')}
    ${field('Objetivo','campaignGoal',c.goal,'textarea',true)}
    </div>${localHint()}`,'campaign-save','Guardar borrador');
}
function saveCampaign(){
  const name=val('campaignName');if(!name)return toast('Escribe un nombre para la campaña.');
  const c=find('campaigns',editingId);
  const updated=new Date().toISOString();
  const draft={name,audience:val('campaignAudience'),sender:val('campaignSender'),emailDesign:val('campaignEmail'),
    landingDesign:val('campaignLanding'),goal:val('campaignGoal'),status:'Borrador',updated};
  if(c)Object.assign(c,draft);else data.campaigns.push({id:id(),created:updated,...draft});
  finish('Borrador guardado. No se enviaron correos.','campaigns');
}
function crm(){
  const stats=[['Oportunidades',data.opportunities.length,'Target'],['Ganadas',data.opportunities.filter(o=>o.stage==='ganado').length,'Trophy'],
    ['Revisitas pendientes',openTasks().length,'CalendarDays'],['Contactos',data.contacts.length,'Users']];
  return head('CRM y revisitas',btn('Nueva oportunidad','new-opportunity','primary','Plus'))+
    `<div class="metrics">${stats.map(([label,n,name],i)=>`<article class="card tone${i}"><div class="kpi-name"><span class="tile">${icon(name,17)}</span>${label}</div><strong>${num(n)}</strong></article>`).join('')}</div>
    <div class="split"><section class="card"><div class="panel-title"><h2>Oportunidades</h2></div>
    ${data.opportunities.length?`<div class="scroll"><table class="crm-table"><thead><tr><th>Oportunidad</th><th>Etapa</th><th>Revisita</th><th>Editar</th></tr></thead><tbody>
    ${data.opportunities.map(o=>`<tr><td><b>${esc(o.title)}</b><small>${esc(o.contact)}</small></td>
    <td><span class="badge ${o.stage==='ganado'?'green':'blue'}">${esc(o.stage)}</span></td><td>${dateText(o.revisit)}</td>
    <td>${iconBtn('SquarePen','Actualizar oportunidad','stage:'+esc(o.id))}</td></tr>`).join('')}</tbody></table></div>`:empty('Target','Aún no tienes oportunidades',btn('Crear oportunidad','new-opportunity'))}
    </section><section class="card"><div class="panel-title"><h2>Agenda de revisitas</h2></div>
    ${[...openTasks(),...data.tasks.filter(t=>t.status!=='open')].map(t=>taskLine(t,true)).join('')||empty('CalendarDays','Sin tareas programadas')}</section></div>`;
}
function opportunityDialog(o={},contactId){
  if(!data.contacts.length)return showModal('Nueva oportunidad',empty('Users','Primero importa tus contactos',btn('Importar CSV','import','primary','Upload')));
  editingId=o.id;
  const t=data.tasks.find(t=>t.opportunity===o.id&&o.id&&t.status==='open');
  const email=contactId?find('contacts',contactId)?.email:o.contact;
  showModal(o.id?'Actualizar oportunidad':'Nueva oportunidad',`<div class="fields">
    ${field('Contacto','oppContact',email,'email',true,'Busca un correo de Audiencias')}
    <datalist id="emails">${data.contacts.map(c=>`<option value="${esc(c.email)}">${esc(contactName(c))}</option>`).join('')}</datalist>
    ${field('Oportunidad','oppTitle',o.title,'text',true)}
    ${selectField('Etapa','oppStage',stageNames,o.stage||'nuevo','')}
    ${field('Próxima revisita','oppDate',o.revisit,'date')}
    ${field('Próxima tarea','oppTask',t?.title,'text',true,'Ej. Revisar propuesta')}
    </div>${localHint()}`,'opp-save');
  $('#oppContact').setAttribute('list','emails');
}
function saveOpportunity(){
  const contact=val('oppContact').toLowerCase(),title=val('oppTitle'),revisit=val('oppDate'),stage=val('oppStage');
  if(!title||!data.contacts.some(c=>c.email.toLowerCase()===contact))return toast('Indica un contacto de Audiencias y un título.');
  if(!revisit&&val('oppTask'))return toast('Elige una fecha para la tarea.');
  const old=find('opportunities',editingId),o=old||{id:id(),created:new Date().toISOString()};
  const t=data.tasks.find(t=>t.opportunity===o.id&&t.status==='open');
  Object.assign(o,{title,contact,revisit,stage});if(!old)data.opportunities.push(o);
  if(revisit){
    const task={opportunity:o.id,contact,title:val('oppTask')||'Revisar oportunidad',due_at:revisit,status:'open'};
    if(t)Object.assign(t,task);else data.tasks.push({id:id(),...task});
  }else if(t)t.status='done';
  finish('Oportunidad guardada.','crm');
}
function toggleTask(key){
  const t=find('tasks',key),o=find('opportunities',t.opportunity);
  const done=t.status==='open';
  if(!done&&o&&data.tasks.some(other=>other.opportunity===o.id&&other.status==='open'))return toast('Ya hay una revisita activa para esta oportunidad.');
  t.status=done?'done':'open';
  if(o)o.revisit=done?'':t.due_at;
  const popup=modal.open;
  finish(done?'Revisita completada.':'Revisita reabierta.',route,true);
  if(popup)alerts();
}
function agents(){
  const agents=[
    ['ChartLine','Analista de resultados','Interpreta entregas, respuestas y conversiones.','reports'],
    ['Users','Analista de audiencia','Revisa el origen, los duplicados y la calidad de los datos.','audiences'],
    ['Send','Planificador de campañas','Organiza objetivos y segmentos en borradores.','campaigns'],
    ['Paintbrush','Diseñador','Prepara correos y páginas de destino.','studio'],
    ['ShieldCheck','Revisor de permisos','Revisa bajas y exclusiones antes del envío.','audiences'],
    ['ContactRound','Asistente de CRM','Organiza tareas a partir de las oportunidades.','crm']
  ];
  return head('Agentes')+`<section class="card details"><div class="panel-title"><h2> Alice Orchestrator</h2>
    <span class="badge amber">Backend no desplegado</span></div><p>El coordinador en Rust aún no está conectado a esta interfaz. Puedes trabajar en cada sección de forma manual. Los agentes no realizan acciones externas.</p></section>
    <div class="tiles">${agents.map(([name,title,text,key],i)=>`<article class="card"><span class="tile tone${i%4}">${icon(name)}</span>
    <h2>${title}</h2><p>${text}</p>${moreLink(key,'Ir a '+routes[key][0])}</article>`).join('')}</div>`;
}
function reports(){
  const series=analytics(data,example,period);
  return head('Resultados',periodPicker()+btn('Exportar CSV','export','primary','Download'),
    example?'Simulación de campañas. Todos los valores son de ejemplo.':'El informe cuenta registros creados en tu sesión. Para medir entregas y respuestas se necesita un proveedor conectado.')+
    metrics(series)+`<div class="split">${performanceCard(series)}${audienceCard()}</div>
    <section class="card details"><h2>Detalle por día</h2><div class="scroll"><table class="daily-table"><thead><tr><th>Fecha</th>${labels().map(l=>`<th>${l}</th>`).join('')}</tr></thead>
    <tbody>${series.dates.map((d,i)=>`<tr><td>${dateText(d,true)}</td>${series.current[i].map(v=>`<td>${num(v)}</td>`).join('')}</tr>`).reverse().join('')}</tbody></table></div></section>`;
}
function exportReport(){
  const s=analytics(data,example,period);
  downloadCsv('AliceMail-'+(example?'ejemplo':'local')+'-'+period+'d',[['Origen','Fecha',...labels()],...s.dates.map((d,i)=>[example?'Ejemplo':'Local',d,...s.current[i]])]);
}

function updateContacts(){
  $('#contactTable').innerHTML=contactTable(val('contactSearch'));
}
function action(raw){
  const [act,key]=raw.split(':');
  switch(act){
    case 'go':return go(key);
    case 'close':return closeModal();
    case 'collapse':compact=!compact;write('localStorage','alicemail-mini',compact?'1':'0');return shell();
    case 'menu':return menu(!document.body.classList.contains('nav-open'));
    case 'profile':return showModal('AliceLabs LLC',`<div class="facts"><div>Perfil<b>Administrador</b></div><div>Espacio<b>${example?'Datos de ejemplo':'Mi espacio'}</b></div>
      <div>Almacenamiento<b>Esta pestaña</b></div></div>${btn('Cambiar espacio','workspace','','ArrowRightLeft')}`);
    case 'workspace':return workspace();
    case 'own':case 'sample':
      changeMode(act==='sample');go('overview');
      return toast(example?'Viendo datos de ejemplo.':'Mi espacio · Los datos duran hasta cerrar esta pestaña.');
    case 'theme':return appearance();
    case 'look':theme=key;write('localStorage','alicemail-look',theme);applyLook();return closeModal();
    case 'help':return help();
    case 'alerts':return alerts();
    case 'search':return search();
    case 'chart':chartType=key;break;
    case 'series':{
      const i=Number(key);
      if(!visibleSeries.has(i))visibleSeries.add(i);
      else if(visibleSeries.size>1)visibleSeries.delete(i);
      else return toast('Activa otra serie antes de ocultar esta.');
      break;
    }
    case 'graph':
      visibleSeries=new Set([Number(key)]);closeModal();render();
      return $('.performance').scrollIntoView({block:'nearest'});
    case 'metric':return metricDetails(Number(key));
    case 'list':{
      const group=audienceGroups(data.contacts)[Number(key)];
      listFilter=group[2]?'':group[0];contactPage=0;return go('audiences',true);
    }
    case 'prev':case 'next':contactPage+=act==='next'?1:-1;return updateContacts();
    case 'contact':return contactView(find('contacts',key));
    case 'import':return openImport();
    case 'pick-csv':return $('#csvFile').click();
    case 'csv-template':return downloadCsv('AliceMail-plantilla',[csvHeaders]);
    case 'import-save':return importSave();
    case 'add-sender':return addSender();
    case 'sender-save':return saveSender();
    case 'new-design':return newDesign();
    case 'design-create':return createDesign();
    case 'design-save':return saveDesign();
    case 'back-studio':return go('studio');
    case 'edit-design':return editDesign(key);
    case 'mobile-preview':$('#designPreview').classList.toggle('narrow');return;
    case 'new-campaign':return campaignDialog();
    case 'edit-campaign':return campaignDialog(find('campaigns',key));
    case 'duplicate':return campaignDialog(find('campaigns',key),true);
    case 'campaign-save':return saveCampaign();
    case 'filter':campaignFilter=key;break;
    case 'new-opportunity':return opportunityDialog({},key);
    case 'stage':return opportunityDialog(find('opportunities',key));
    case 'opp-save':return saveOpportunity();
    case 'task':return toggleTask(key);
    case 'export':return exportReport();
    default:return;
  }
  render();
  if(act==='filter'||act==='series'||act==='chart'){
    const button=$$('[data-action]').find(b=>b.dataset.action===raw);
    button?.focus({preventScroll:true});
  }
}
document.addEventListener('click',e=>{
  const a=e.target.closest('[data-action]');
  if(a){
    if(a.closest('#sidebar')&&mobile.matches&&a.dataset.action!=='menu')menu(false);
    return action(a.dataset.action);
  }
  const link=e.target.closest('a[href^="#"]');
  if(link&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
    e.preventDefault();const key=link.hash.slice(1);
    if(key==='pageContent')$('#pageContent').focus();else go(key);
  }
  if(e.target===modal){
    const r=modal.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();
  }
});
document.addEventListener('input',e=>{
  if(e.target.id==='globalSearch')$('#matches').innerHTML=searchRows(e.target.value);
  if(e.target.id==='contactSearch'){contactPage=0;updateContacts()}
  if(e.target.id==='designHtml')previewDesign();
});
document.addEventListener('change',e=>{
  if(e.target.id==='listFilter'){listFilter=e.target.value;contactPage=0;updateContacts()}
  if(e.target.id==='period'){period=Number(e.target.value);render();$('#period').focus({preventScroll:true})}
  if(e.target.id==='csvFile'){previewFile(e.target.files[0]);e.target.value=''}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!modal.open)menu(false);
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
    e.preventDefault();if(!modal.open){menu(false);search()}
  }
  if(modal.open&&e.key==='Enter'&&e.target.tagName==='INPUT'&&!e.isComposing){
    e.preventDefault();
    if(e.target.id==='globalSearch')$('#matches button')?.click();
    else if(modalSubmit)action(modalSubmit);
  }
});
modal.addEventListener('cancel',e=>{e.preventDefault();closeModal()});
modal.addEventListener('dragover',e=>{if($('#dropCsv'))e.preventDefault()});
modal.addEventListener('drop',e=>{if($('#dropCsv')){e.preventDefault();previewFile(e.dataTransfer.files[0])}});
window.addEventListener('hashchange',()=>{go(currentRoute(),false,true)});
mobile.addEventListener('change',()=>{menu(false);shell()});
render();
