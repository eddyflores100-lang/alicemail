'use strict';
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const routes = {
  overview:['Resumen','LayoutDashboard',overview],outreach:['Outreach','Target',outreach],campaigns:['Campañas','Send',campaigns],
  audiences:['Audiencias','Users',audiences],inbox:['Bandeja','Inbox',inbox],senders:['Buzones','Mail',senders],
  studio:['Studio','Paintbrush',studio],crm:['CRM y revisitas','ContactRound',crm],
  catalog:['Productos','Tag',catalog],agents:['Agentes IA','Sparkles',agents],tools:['Conexiones','Link',connections],reports:['Resultados','ChartNoAxesCombined',reports]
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
const own=makeWorkspace();
let example=!isPrivate;
function activeData(){
  if(isPrivate)return own;
  const demo=makeSamples();
  demo.products=[{name:'Agenda digital',brand:'Nube Estudio',source:'Ejemplo',url:'https://example.com',sales:0}];
  demo.contacts.forEach((c,i)=>c.kind=i%3?'corporate':'personal');
  return demo;
}
let data=activeData(),route=currentRoute(),theme=read('localStorage','alicemail-look')||'lake';
let selectedDesign=null,editingId=null,csvRows=null,contactPage=0,listFilter='',campaignFilter='',modalSubmit='';
let compact=read('localStorage','alicemail-mini')==='1';
const mobile=matchMedia('(max-width: 900px)');
function save(){
  if(!example)queueSave();
  return true;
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
function contactName(c){return [c.first_name,c.last_name].filter(Boolean).join(' ')||c.email||c.company||'Registro incompleto'}
function eligible(c){
  const d=c.permission_date||'';
  return validMail(c.email)&&['corporate','personal'].includes(c.kind)&&c.permission_status==='granted'&&!!c.permission_source?.trim()
    &&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
    &&d<=new Date().toISOString().slice(0,10)&&!c.suppressed&&!c.unsubscribed&&!c.hard_bounce&&!c.complaint;
}
function contactLists(){return [...new Set(data.contacts.map(c=>c.list||'General'))]}
function icon(name,size=19){return `<svg class="ico" aria-hidden="true" width="${size}" height="${size}"><use href="/assets/icons.svg#${name}"/></svg>`}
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
  const [key,tab]=location.hash.slice(1).split('/');
  if(key==='outreach')deskTab=deskTabs.some(([k])=>k===tab)?tab:'home';
  return Object.hasOwn(routes,key)?key:'overview';
}
function routeFragment(key=route){
  return key==='outreach'&&deskTab!=='home'?key+'/'+deskTab:key;
}
function go(key,keep=false,fromHistory=false){
  closeModal();menu(false);if(key==='crm'&&!keep)resetCRM();
  if(!keep){listFilter='';campaignFilter='';contactPage=0}
  selectedDesign=null;
  if(!Object.hasOwn(routes,key))key='overview';
  if(key!=='senders')resetMailboxFilters();
  const hash='#'+routeFragment(key);
  if(!fromHistory&&location.hash!==hash)history.pushState(null,'',hash);
  route=key;render();window.scrollTo(0,0);
}
function finish(msg,key=route,keep=false) {
  save();
  closeModal();
  if(keep)render();else go(key);
  if(example)toast(msg);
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
      ${icon(name)}<span>${title}</span>${navigationCounter(key)}</a>`).join('');
  $('#sidebar').innerHTML=`<div class="brand-line">
    <a class="brand" href="#overview"><img src="/assets/mark.svg" width="34" height="34" alt=""><span>AliceMail</span></a>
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
      <div class="mode-box"><b>${icon(example?'FlaskConical':'HardDrive',16)}${example?'Modo de ejemplo':'Espacio privado'}</b>
        <p>${example?'Explora el panel con datos ficticios.':'Guardado en Cloudflare'}</p>
        <button data-action="${example?'own':'logout'}">${example?'Usar mis datos':'Cerrar sesión'} ${icon('ArrowRight',15)}</button>
      </div>
    </div>`;
  $('#topbar').innerHTML=`<button class="round" id="menuToggle" aria-label="Abrir menú" aria-controls="sidebar" aria-expanded="false" data-action="menu">${icon('Menu')}</button>
    <button class="quick-search" data-action="search" aria-label="Buscar en AliceMail">${icon('Search',18)}<span>Buscar en AliceMail...</span><kbd>Ctrl K</kbd></button>
    <div class="top-right">
      <button class="mode" data-action="workspace" title="Cambiar espacio" aria-label="${example?'Datos de ejemplo':'Mi espacio'} · Cambiar espacio"><i></i><span>${example?'Demo':'Mi espacio'}</span>${icon('ChevronDown',14)}</button>
      ${example?`<a class="login-link" href="${privateOrigin}/#${routeFragment()}" aria-label="Entrar a mi espacio">Entrar<span> a mi espacio</span> ${icon('ArrowUpRight',15)}</a>`:''}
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
  afterRender();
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
    ${[['own','HardDrive','Mi espacio','Tus buzones, contactos y borradores privados.'],['sample','FlaskConical','Datos de ejemplo','Una simulación independiente con registros ficticios.']].map(([key,name,title,desc])=>
    `<button data-action="${key}" aria-pressed="${(key==='sample')===example}">${icon(name,23)}<span><b>${title}</b><small>${desc}</small></span>${(key==='sample')===example?icon('Check'):''}</button>`).join('')}
    </div>${note('El ejemplo se reinicia al recargar. Mi espacio conserva los datos en Cloudflare. Cada envío de campaña requiere aprobación.') }${example?'':btn('Cerrar sesión','logout')}`);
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
    ${note('Mi espacio requiere identificación. La demo se reinicia al recargar. Revisa y aprueba campañas en Outreach.')}${btn('Elegir espacio','workspace','primary','ArrowRightLeft')}`);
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
  return `<p class="local-hint">${icon('Info',15)} ${example?'Guardarás en el ejemplo. Para trabajar con tus registros, elige Mi espacio.':'Guardado privado en Cloudflare. El envío se aprueba en Outreach.'}</p>`;
}
const val=s=>$('#'+s).value.trim();
const find=(kind,key)=>data[kind].find(item=>item.id===key);
function audiences(){
  return head('Audiencias',btn('Plantilla CSV','csv-template','','Download')+btn('Importar CSV','import','primary','Upload'))+
    (isPrivate?'<section class="card" id="recoveryAudit" aria-label="Inventario de cuarentena"><h2>Archivos recuperados · cuarentena</h2><p>Consultando inventario privado…</p></section>':'')+
    `<section class="card"><div class="toolbar"><label class="search-field">${icon('Search',17)}
    <input id="contactSearch" aria-label="Buscar contactos" type="search" placeholder="Nombre, empresa o correo"></label>
    <select id="typeFilter" aria-label="Filtrar por público">${options(kinds,kindFilter,'Todos los públicos')}</select>
    <select id="listFilter"  aria-label="Filtrar por lista">${options(contactLists(),listFilter,'Todas las listas')}</select>
    <span class="badge green">${num(data.contacts.filter(eligible).length)} con permiso</span></div>
    <div id="contactTable">${contactTable('')}</div></section>`;
}
function contactTable(q){
  const matchesFilter=data.contacts.filter(c=>(!kindFilter||c.kind===kindFilter)&&(!listFilter||(c.list||'General')===listFilter)&&matches(q,c.email,contactName(c),c.company));
  const start=contactPage*15;
  const rows=matchesFilter.slice(start,start+15);
  if(!rows.length)return empty('Users',data.contacts.length?'Sin coincidencias':'Aún no hay contactos',data.contacts.length?'':btn('Importar CSV','import'));
  return `<div class="scroll"><table><thead><tr><th>Contacto</th><th>Empresa</th><th>Origen del permiso</th><th>Estado</th><th>Lista</th></tr></thead>
    <tbody>${rows.map((c,i)=>`<tr><td><button class="person" data-action="contact:${esc(c.id)}">
    <span class="tile tone${i%4}">${esc(contactName(c)[0])}</span><span><b>${esc(contactName(c))}</b><small>${esc(c.email)}</small></span></button></td>
    <td>${esc(c.company||'—')}<small>${typeName(c.kind)}</small></td><td>${esc(c.permission_source||'Sin evidencia')}<small>${dateText(c.permission_date,true)}</small></td>
    <td><span class="badge ${eligible(c)?'green':'amber'}">${eligible(c)?'Elegible':'No enviar'}</span></td>
    <td>${esc(c.list||'General')}</td></tr>`).join('')}</tbody></table></div>
    <div class="pager"><span>${num(start+1)}–${num(start+rows.length)} de ${num(matchesFilter.length)}</span>
    ${start>0?iconBtn('ChevronLeft','Anterior','prev'):''}${start+15<matchesFilter.length?iconBtn('ChevronRight','Siguiente','next'):''}</div>`;
}
function contactView(c){
  showModal(contactName(c),`<div class="facts">${[['Correo',c.email],['Público',typeName(c.kind)],['Procedencia',c.origin],['Importación',dateText(c.created,true)],['Empresa',c.company],['Lista',c.list],['Permiso',eligible(c)?'Documentado':'No enviar'],['Fuente',c.permission_source],['Fecha',dateText(c.permission_date,true)]].map(([k,v])=>`<div>${k}<b>${esc(v||'—')}</b></div>`).join('')}</div>${btn('Revisar registro','revise:'+c.id)}`,'new-opportunity:'+c.id,'Nueva oportunidad');
}
const csvHeaders=['email','first_name','last_name','company','job_title','permission_status','permission_source','permission_date','audience_type','source','suppressed','unsubscribed','hard_bounce','complaint'];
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
  if(example)return workspace();
  showModal('Importar audiencia',`${note('Aceptamos registros incompletos. Falta evidencia de permiso si no consta granted, fuente y fecha válida. Solo se habilitan correos válidos y sin exclusiones.')}
    ${selectField('Público si falta audience_type','csvKind',kinds,'personal','',true)}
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
function parseCSV(text,fileName){
  const [first,...lines]=csvRecords(text.replace(/^\uFEFF/,''));
  const aliases={correo:'email',nombre:'first_name',apellido:'last_name',empresa:'company',origen:'source',tipo:'audience_type'};
  const headers=(first||[]).map(h=>h.trim().toLowerCase()).map(h=>Object.hasOwn(aliases,h)?aliases[h]:h);
  if(!headers.some(x=>csvHeaders.includes(x))||new Set(headers).size!==headers.length)throw Error('Revisa los encabezados de la plantilla.');
  const accepted=[],rejected=[],seen=new Set(own.contacts.map(c=>c.email)),blocks=new Set();
  lines.forEach((row,i)=>{
    const c=Object.fromEntries(csvHeaders.map(k=>[k,(row[headers.indexOf(k)]||'').trim()]));
    c.email=c.email.toLowerCase();
    for(const flag of ['suppressed','unsubscribed','hard_bounce','complaint'])c[flag]=!/^($|no|false|0)$/i.test(c[flag]);
    if(c.email&&(c.suppressed||c.unsubscribed||c.hard_bounce||c.complaint||/^(denied|revoked|unsubscribed)$/i.test(c.permission_status)))blocks.add(c.email);
    if(c.email&&seen.has(c.email))return rejected.push({row:i+2,reason:'Duplicado'});
    if(c.email)seen.add(c.email);
    c.kind=/^personal$/i.test(c.audience_type)?'personal':/^(corporate|corporativ[oa])$/i.test(c.audience_type)?'corporate':'';
    c.permission_status=c.permission_status.toLowerCase();
    c.origin=[c.source,fileName,'fila '+(i+2)].filter(Boolean).join(' · ');
    accepted.push({...c,id:id(),created:new Date().toISOString()});
  });
  for(const c of accepted)if(blocks.has(c.email))c.suppressed=true;
  return {accepted,rejected,blocks};
}
function csvCount(){
  const group=val('csvKind');
  for(const c of csvRows.accepted)if(!c.audience_type)c.kind=group;
  const ok=csvRows.accepted.filter(eligible).length;
  $('#counts').textContent=ok+' elegibles · '+(csvRows.accepted.length-ok)+' sin envío · '+csvRows.rejected.length+' duplicados · '+csvRows.blocks.size+' exclusiones';
}
async function previewFile(file){
  const output=$('#csvPreview');if(!file||!output)return;
  csvRows=null;output.textContent='Leyendo archivo…';$('#feedback').textContent='';
  const ticket=++previewFile.count;
  try{
    if(file.size>4000000)throw Error('Divide el archivo en partes más pequeñas.');
    const rows=parseCSV(await file.text(),file.name);
    if(!output.isConnected||ticket!==previewFile.count)return;
    csvRows=rows;
    output.innerHTML=`<b>${esc(file.name)}</b><p id="counts"></p>
      ${rows.rejected.slice(0,4).map(x=>`<small>Fila ${x.row} · ${x.reason}</small>`).join('')}`;
    csvCount();
  }catch(err){if(ticket===previewFile.count)output.textContent=err.message}
}
previewFile.count=0;
function importSave(){
  const accepted=csvRows?.accepted;
  if(!accepted?.length&&!csvRows?.blocks.size)return toast('No hay filas nuevas.');
  if(accepted.some(c=>c.email.length>256))return toast('Revisa los correos con más de 256 caracteres.');
  const name=val('listName')||'Audiencia importada';
  const updated={...own,contacts:own.contacts.map(c=>csvRows.blocks.has(c.email)?{...c,suppressed:true}:c).concat(accepted.map(c=>({...c,list:name,permission_status:eligible(c)?'granted':'pending'}))),
    lists:own.lists.map(l=>({...l})),events:[{text:'Importaste '+accepted.length+' contactos',time:new Date().toISOString()},...own.events]};
  const list=updated.lists.find(l=>l.name===name);
  if(list)list.count=updated.contacts.filter(c=>c.list===name).length;
  else if(accepted.length)updated.lists.push({id:id(),name,count:accepted.length});
  if(JSON.stringify(updated).length>5900000)return toast('La carga supera la capacidad del espacio.');
  Object.assign(own,updated);kindFilter='';finish('Audiencia actualizada.','audiences');
}
function studioPreview(html){
  const source=html.replace(/<script[\s\S]*?<\/script>/gi,'').replace(/<meta\b[^>]*>/gi,'').replace(/<base\b[^>]*>/gi,'');
  return '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+source;
}
function studio(){
  const rest=example?0:data.designs.filter(d=>!d.studioBackup&&studioProductFacts.some(p=>d.name.startsWith(p.match+' ·'))).length;
  return head('Studio', (rest?btn('Rediseñar '+rest+' piezas','studio-upgrade','','Sparkles'):'')+btn('Nuevo diseño','new-design','primary','Plus'))+
    `<div class="studio-gallery">${[...data.designs].reverse().map((d,i)=>`<article class="card studio-card"><div class="studio-thumbnail"><iframe loading="lazy" tabindex="-1" aria-hidden="true" sandbox title="Vista previa" srcdoc="${esc(studioPreview(d.html))}"></iframe></div><div class="panel-title"><span class="badge blue">${d.kind==='email'?'Correo':'Página de destino'} · v${d.version}</span></div><h2>${esc(d.name)}</h2><p>Actualizado el ${dateText(d.updated,true)}</p><div class="actions">${btn('Editar diseño','edit-design:'+d.id,'small primary','SquarePen')}${btn('Exportar','design-export:'+d.id,'small')}${d.studioBackup?btn('Restaurar','studio-restore:'+d.id,'small'):''}</div></article>`).join('')||empty('Paintbrush','Tu biblioteca está vacía',btn('Crear diseño','new-design'))}</div>`;
}
function upgradeStudio(){
  let n=0;
  for(const d of data.designs){
    if(!data.campaigns.some(c=>c.status==='Borrador'&&(c.landingDesign===d.id||c.emailDesign===d.id||c.sequence?.some(m=>m.designId===d.id))))continue;
    const html=upgradeEditorialDesign(d,studioProductFacts);if(!html)continue;
    d.studioBackup=d.html;d.html=html;d.version++;d.updated=new Date().toISOString();d.studioRevision='editorial-20270102';n++;
  }
  if(!n)return toast('No hay piezas originales compatibles.');
  save();render();toast(n+' piezas rediseñadas. Originales conservados.');
}
function exportDesign(key){
  const d=find('designs',key);if(!d)return;
  const a=document.createElement('a'),href=URL.createObjectURL(new Blob([d.html],{type:'text/html;charset=utf-8'}));a.href=href;a.download=d.name.replace(/[^a-zA-Z0-9._ -]/g,'-')+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(href),2000);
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
  save();editDesign(d.id);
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
  save();if(example)toast('Versión '+d.version+' guardada en la demo.');
}
function campaigns(){
  const states=['','Borrador',...(example?['En curso','Finalizada']:[])];
  const filtered=sortedCampaigns().filter(c=>!campaignFilter||c.status===campaignFilter);
  return head('Campañas',btn('Crear secuencia','go:agents','','Sparkles')+btn('Nueva campaña','new-campaign','primary','Plus'))+commercialHistory()+
    `<div class="filters">${states.map(s=>`<button data-action="filter:${s}" aria-pressed="${s===campaignFilter}">${s||'Todas'} <span>${data.campaigns.filter(c=>!s||c.status===s).length}</span></button>`).join('')}</div>
    <div class="tiles">${filtered.map((c,i)=>`<article class="card">
    <div class="panel-title">${campaignIcon(c,i)}${badge(c.status)}</div><h2>${esc(c.name)}</h2>
    <p>${esc(c.goal||'Sin objetivo definido')}</p>
    ${c.example==null?`<p>${c.sequence?.length||1} correo(s) · ${recipients(c).length} elegibles · ${typeName(c.kind)}</p>`:''}
    <small>${esc(c.audience||'Sin audiencia')} · ${dateText(c.updated,true)}</small>
    <div class="actions">${btn(c.example!=null?'Ver resultados':'Editar borrador','edit-campaign:'+c.id,'small',c.example!=null?'ChartLine':'SquarePen')}
    ${c.example==null?btn('Revisar envío','desk-plan:'+c.id,'small','Send'):''}${c.sequence?btn('Secuencia','sequence:'+c.id,'small'):''}${c.example==null?btn('Rehacer','redo:'+c.id,'small'):''}
    ${iconBtn('Copy','Duplicar como borrador','duplicate:'+c.id)}</div></article>`).join('')||empty('Megaphone','Sin campañas en esta vista',btn('Crear borrador','new-campaign'))}</div>`;
}
function campaignDialog(c={},duplicate=false){
  if(c.example!=null&&!duplicate){
    const totals=campaignStats(c,period);
    showModal(c.name,`<p>${esc(c.goal)}</p>${note('Ejemplo · Últimos '+period+' días · '+esc(c.audience))}
      <div class="facts">${demoMetrics.map((s,i)=>`<div>${s}<b>${num(totals[i])}</b></div>`).join('')}</div>`,'duplicate:'+c.id,'Duplicar como borrador');
    return;
  }
  editingId=duplicate?null:c.id;copyFrom=duplicate?c:null;
  const designs=kind=>data.designs.filter(d=>d.kind===kind).map(d=>[d.id,d.name]);
  showModal(editingId?'Editar campaña':'Nueva campaña',`<div class="fields">
    ${field('Nombre de la campaña','campaignName',duplicate?c.name+' (copia)':c.name,'text',true,'Ej. Boletín de enero')}
    ${selectField('Público','campaignKind',kinds,c.kind||'personal','')}
    <div id="reach" class="local-hint"></div>
    ${selectField('Audiencia','campaignAudience',contactLists(),c.audience,'Sin asignar')}
    ${selectField('Remitente','campaignSender',data.senders.map(s=>s.email),c.sender,'Sin asignar')}
    ${selectField('Diseño de correo','campaignEmail',designs('email'),c.emailDesign,'Sin asignar')}
    ${selectField('Página de destino','campaignLanding',designs('landing_page'),c.landingDesign,'Opcional')}
    ${field('Objetivo','campaignGoal',c.goal,'textarea',true)}
    </div>${localHint()}`,'campaign-save','Guardar borrador');reach();
}
function saveCampaign(){
  const name=val('campaignName');if(!name)return toast('Escribe un nombre para la campaña.');
  const c=find('campaigns',editingId);
  const updated=new Date().toISOString();
  const draft={name,kind:val('campaignKind'),audience:val('campaignAudience'),sender:val('campaignSender'),emailDesign:val('campaignEmail'),
    landingDesign:val('campaignLanding'),goal:val('campaignGoal'),status:'Borrador',updated};
  if((c||copyFrom)?.sequence){
    draft.sequence=structuredClone((c||copyFrom).sequence);
    Object.assign(draft.sequence[0],{sender:draft.sender,designId:draft.emailDesign});
    draft.productUrl=(c||copyFrom).productUrl;
  }
  if(c)Object.assign(c,draft);else data.campaigns.push({id:id(),created:updated,...draft});
  finish('Borrador guardado. No se enviaron correos.','campaigns');
}
function crm(){
  const stats=[['Oportunidades',data.opportunities.length,'Target'],['Ganadas',data.opportunities.filter(o=>o.stage==='ganado').length,'Trophy'],
    ['Revisitas pendientes',openTasks().length,'CalendarDays'],['Contactos',data.contacts.length,'Users']];
  return head('CRM y revisitas',btn('Nueva oportunidad','new-opportunity','primary','Plus'))+(isPrivate&&!example?'<section id="crmRegistry" class="card"><h2>Contactos y envíos</h2><p>Consultando CRM…</p></section>':'')+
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
// Backend no desplegado para envíos. Alice Orchestrator genera borradores en private.js.
function reports(){
  if(isPrivate&&!example)return head('Resultados',periodPicker())+'<div id="commercialResults">Cargando rendimiento real…</div>';
  const series=analytics(data,example,period);
  return head('Resultados',periodPicker()+btn('Exportar CSV','export','primary','Download'),
    example?'Simulación de campañas. Todos los valores son de ejemplo.':'El informe cuenta registros creados en tu espacio privado. Para medir entregas y respuestas se necesita un proveedor conectado.')+
    commercialHistory()+metrics(series)+`<div class="split">${performanceCard(series)}${audienceCard()}</div>
    <section class="card details"><h2>Detalle por día</h2><div class="scroll"><table class="daily-table"><thead><tr><th>Fecha</th>${labels().map(l=>`<th>${l}</th>`).join('')}</tr></thead>
    <tbody>${series.dates.map((d,i)=>`<tr><td>${dateText(d,true)}</td>${series.current[i].map(v=>`<td>${num(v)}</td>`).join('')}</tr>`).reverse().join('')}</tbody></table></div></section>`;
}
function exportReport(){
  const s=analytics(data,example,period);
  downloadCsv('AliceMail-'+(example?'ejemplo':'privado')+'-'+period+'d',[['Origen','Fecha',...labels()],...s.dates.map((d,i)=>[example?'Ejemplo':'Privado',d,...s.current[i]])]);
}

function updateContacts(){
  $('#contactTable').innerHTML=contactTable(val('contactSearch'));
}
function action(raw){
  if(!loaded)return;
  const [act,key]=raw.split(':');
  switch(act){
    case 'go':return go(key);
    case 'close':return closeModal();
    case 'collapse':compact=!compact;write('localStorage','alicemail-mini',compact?'1':'0');return shell();
    case 'menu':return menu(!document.body.classList.contains('nav-open'));
    case 'profile':return showModal('AliceLabs LLC',`<div class="facts"><div>Perfil<b>Administrador</b></div><div>Espacio<b>${example?'Datos de ejemplo':'Mi espacio'}</b></div>
      <div>Almacenamiento<b>${example?'Temporal':'Cloudflare'}</b></div></div>${btn('Cambiar espacio','workspace','','ArrowRightLeft')}`);
    case 'workspace':return workspace();
    case 'own':case 'sample':
      if((act==='sample')===example)return closeModal();
      return location.assign((example?privateOrigin:'https://alicemail.pages.dev')+'/#'+routeFragment());
    case 'logout':return location.assign('/cdn-cgi/access/logout');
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
    case 'studio-upgrade':return upgradeStudio();
    case 'design-export':return exportDesign(key);
    case 'studio-restore':{const d=find('designs',key);if(!d?.studioBackup)return;if(!confirm('¿Restaurar el diseño original?'))return;const old=d.html;d.html=d.studioBackup;d.studioBackup=old;d.updated=new Date().toISOString();d.version++;save();render();return}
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
    default:return (act.startsWith('desk-')?outreachAction(act.slice(5),key):privateAction(act,key)).catch(e=>toast(e.message));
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
    if(key==='pageContent')$('#pageContent').focus();
    else if(key==='outreach')deskMenu('home');
    else go(key);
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
  if(e.target.id==='csvKind'&&csvRows)csvCount();
  if(e.target.id==='typeFilter'){kindFilter=e.target.value;contactPage=0;updateContacts()}
  if(['campaignKind','campaignAudience'].includes(e.target.id))reach();
  if(e.target.id==='listFilter'){listFilter=e.target.value;contactPage=0;updateContacts()}
  if(e.target.id==='period'){
    period=Number(e.target.value);
    const chart=$('#activityPlot');
    if(chart&&navSummary)chart.innerHTML=activityChart(navSummary);
    else{render();$('#period')?.focus({preventScroll:true})}
  }
  if(e.target.id==='csvFile'){previewFile(e.target.files[0]);e.target.value=''}
});
document.addEventListener('keydown',e=>{
  if(!loaded)return;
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
window.addEventListener('hashchange',()=>{if(loaded)go(currentRoute(),false,true)});
mobile.addEventListener('change',()=>{if(loaded){menu(false);shell()}});
boot();
