'use strict';
const demoMetrics=['Correos enviados','Aperturas','Clics en enlaces','Respuestas'];
const ownMetrics=['Contactos nuevos','Campañas creadas','Diseños creados','Oportunidades'];
const metricIcons=['Send','MailOpen','MousePointerClick','MessageSquareReply'];
const ownIcons=['Users','Megaphone','Paintbrush','Target'];
let period=30, chartType='line', visibleSeries=new Set([0,1]);
const labels=()=>example?demoMetrics:ownMetrics;
function periodPicker() {
  return `<label class="picker">${icon('CalendarDays',17)}<select id="period" aria-label="Período de actividad">
    ${[7,30,90].map(n=>`<option value="${n}" ${period===n?'selected':''}>Últimos ${n} días</option>`).join('')}
  </select>${icon('ChevronDown',15)}</label>`;
}
function agentBar(){
  return `<section class="agent-bar" aria-label="Centro de outreach">
    <div class="agent-strip">
      <button class="agent-intro" data-action="desk-tab:home">
        <b>Centro de outreach</b>
        <span>Ver los ${deskAgents.length} agentes ${icon('ArrowRight',16)}</span>
        <svg class="flight" aria-hidden="true" viewBox="0 0 128 90" fill="none">
          <path d="M0 92C49 63 45 32 23 46C4 59 42 95 80 42" stroke="currentColor" stroke-dasharray="4 5" stroke-linecap="round" stroke-width="1.5" opacity=".7"/>
          <g class="fold">
            <path d="M51 33L119 10L72 44Z" fill="#fff"/>
            <path d="M72 44L119 10L78 63Z" fill="currentColor"/>
            <path d="M78 63L82 46L94 48Z" fill="#164541"/>
            <path d="M77 44L119 10L102 65Z" fill="currentColor"/>
            <path d="M77 44L119 10L102 65Z" fill="#fff" fill-opacity=".5"/>
          </g>
        </svg>
      </button>
      <nav class="quick-agents" aria-label="Accesos a los agentes">${[4,3,1,5,0,2].map(i=>{
        const [ic,name,,act,,label]=deskAgents[i];
        return `<button data-action="${act}" title="${name}">${icon(ic,22)}${label}</button>`;
      }).join('')}</nav>
    </div>
    ${isPrivate&&!example?'<div id="mailPulse" aria-live="polite">Consultando la última revisión de los buzones…</div>':''}
  </section>`;
}
async function refreshMailPulse(node){
  try{
    await queue;
    const snapshot=await deskCall('status');
    if(!node.isConnected)return;
    const readings=mailReadings(snapshot);
    const count=data.senders.filter(s=>readings.get(s.id)?.status==='Lectura verificada').length;
    const pending=data.senders.length-count;
    const follow=snapshot.followups.filter(x=>x.action==='Revisar hoy'||x.action==='Revisar CRM').length;
    node.innerHTML=`<div class="pulse-state">
      ${icon('Clock',17)}<div><b>${snapshot.monitor?'Buzones · Monitor cada 4 h':'Buzones · Monitor en pausa'}</b>
      <small>${snapshot.at?'Última revisión · '+esc(deskDate(snapshot.at))+' (Quito)':'Sin revisiones registradas'}</small></div>
      ${iconBtn('RefreshCw','Actualizar estado guardado','pulse-reload')}</div>
      <div class="pulse-links"><button data-action="mail-filter:read">${icon('CheckCheck',18)}<strong>${num(count)}</strong> Con lectura verificada</button>
      <button data-action="mail-filter:review">${icon('CircleDashed',17)}<strong>${num(pending)}</strong> Por revisar</button>
      <button data-action="desk-tab:inbox">${icon('CalendarClock',17)}<strong>${num(follow)}</strong> Seguimientos pendientes</button></div>`;
  }catch{
    if(node.isConnected)node.innerHTML=`<span>No se pudo consultar el estado de los buzones.</span>${btn('Reintentar','pulse-reload','small','RefreshCw')}`;
  }
}
function overview(){
  const header=head('Resumen general',(example?periodPicker():btn('Ver resultados','go:reports','','ChartLine'))+btn('Nueva campaña','new-campaign','primary','Plus'))+agentBar();
  if(isPrivate&&!example)return header+'<div id="operationalDashboard">Cargando actividad comercial…</div>';
  const series=analytics(data,example,period);
  return header+
    commercialHistory()+metrics(series)+`<div class="split">
    ${performanceCard(series)}${audienceCard()}
    ${recentCampaigns()}${taskCard()}
    </div>`;
}
function grouped(values,size) {
  const points=[];
  for(let i=0;i<values.length;i+=size)points.push(sumValues(values.slice(i,i+size)));
  return points;
}
// Monotone cubic segments keep curves inside adjacent measurements.
function curve(values,max,width,height) {
  const step=width/(values.length-1), ys=values.map(v=>height-(v/max)*height);
  const slopes=ys.map((v,i)=>{
    const a=v-ys[i-1],b=ys[i+1]-v;
    if(i===0)return b;
    if(i===ys.length-1)return a;
    return a*b>0?2*a*b/(a+b):0;
  });
  const n=v=>+v.toFixed(2);
  return ys.reduce((d,y,i)=> i===0?`M 0 ${n(y)}`:d+` C${n(step*(i-.667))} ${n(ys[i-1]+slopes[i-1]/3)} ${n(step*(i-.333))} ${n(y-slopes[i]/3)} ${n(i*step)} ${n(y)}`,'');
}
function gradient(id,color,opacity) {
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="${opacity}"/><stop offset="100%" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>`;
}
function miniGraph(series,i) {
  const values=grouped(series.current,period===90?6:period===30?2:1).map(p=>p[i]);
  const line=curve(values,Math.max(1,...values)*1.08,100,41);
  return `<svg class="spark" viewBox="0 0 100 43" preserveAspectRatio="none" aria-hidden="true">
    ${gradient('mini'+i,'currentColor',.34)}<path fill="url(#mini${i})" d="${line} L100 43 H0Z"/>
    <path d="${line}" class="trend" stroke="currentColor" stroke-width="2.1"/></svg>`;
}
function change(now,old) {
  if(!old)return `<span class="muted">${now?'Sin base anterior':'Sin actividad'}</span>`;
  const delta=(now-old)*100/old;
  return `<span class="delta ${delta<0?'down':''}">${icon(delta<0?'ArrowDownRight':'ArrowUpRight',14)}${pct(Math.abs(delta))}</span>`;
}
function metrics(series) {
  return `<div class="metrics">${labels().map((label,i)=>`
    <button class="card kpi tone${i}" data-action="metric:${i}" title="${label} · Comparar con los ${period} días anteriores">
      <span class="kpi-name"><span class="tile">${icon((example?metricIcons:ownIcons)[i],17)}</span>${label}</span>
      <strong>${num(series.totals[i])}</strong>
      <span class="comp">${change(series.totals[i],series.previous[i])}</span>
      ${miniGraph(series,i)}
    </button>`).join('')}</div>`;
}
function metricDetails(i) {
  const series=analytics(data,example,period);
  const prev=series.previous[i],value=series.totals[i];
  showModal(labels()[i],`<p>${example?'Estas cifras son de ejemplo.':'Se cuentan altas registradas en tu espacio privado.'}</p>
    <div class="facts">
      <div>Últimos ${period} días<b>${num(value)}</b></div>
      <div>${period} días anteriores<b>${num(prev)}</b></div>
      <div>Variación ${change(value,prev)}</div>
      ${example&&i>0?`<div>Porcentaje sobre enviados<b>${pct(value*100/series.totals[0])}</b></div>`:''}
    </div>`,'graph:'+i,'Ver en el gráfico');
}
function performanceCard(series){
  return `<section class="card performance"><div class="panel-title">
    <h2>${example?'Rendimiento de campañas':'Actividad de mi espacio'}</h2>
    <div class="segmented">${['line','bar'].map((t,i)=>`<button data-action="chart:${t}" aria-label="Gráfico de ${i?'barras':'líneas'}" title="${i?'Barras':'Líneas'}" aria-pressed="${chartType===t}">${icon(i?'ChartColumn':'ChartSpline',17)}</button>`).join('')}</div></div>
    <div class="legend">${(example?['Enviados','Aperturas','Clics','Respuestas']:['Contactos','Campañas','Diseños','Oportunidades']).map((label,i)=>`<button class="tone${i}" data-action="series:${i}" aria-pressed="${visibleSeries.has(i)}"><i class="dot"></i>${label}</button>`).join('')}</div>
    ${graph(series)}</section>`;
}
function axisMax(raw) {
  if(raw<=4)return 4;
  const power=10**Math.floor(Math.log10(raw/4));
  return 4*Math.ceil(raw/4/power)*power;
}
function graph(series) {
  const size=period===90?3:1,values=grouped(series.current,size),indices=[...visibleSeries].sort();
  const high=Math.max(...indices.flatMap(i=>values.map(v=>v[i])));
  const max=axisMax(high),last=values.length-1, width=900,height=200;
  const rows=Array.from({length:5},(_,i)=>`<div class="tick" style="top:${i*25}%"><span>${num(max*(4-i)/4)}</span></div>`).join('');
  const xlabels=Array.from({length:period===7?7:6},(_,i)=>{
    const v=Math.round(last*i/(period===7?6:5));
    const fraction=chartType==='bar'?(v+.5)/(last+1):v/last;
    return `<span style="left:${100*fraction}%">${dateText(series.dates[v*size])}</span>`;
  }).join('');
  const paths = indices.map((idx,j)=>{
    const line=curve(values.map(v=>v[idx]),max,width,height), color=`var(--c${idx})`;
    if(chartType==='bar') {
      const col=width/(last+1)*.78/indices.length;
      return values.map((item,i)=>{
        const h=height*item[idx]/max;
        return `<rect x="${(i+.5)*width/(last+1)+(j-indices.length/2)*col}" y="${height-h}" width="${col*.9}" height="${h}" rx="${Math.min(4,col/2)}" fill="${color}"/>`;
      }).join('');
    }
    return `${gradient('area'+idx,color,.26)}<path fill="url(#area${idx})" d="${line} L${width} ${height} H0Z"/>
      <path class="trend" stroke="${color}" d="${line}" stroke-width="2.8"/>`;
  }).join('');
  return `<div class="plot-space"><div id="plot" tabindex="0" role="group" aria-label="Actividad por fecha. Usa las flechas para explorar los valores.${size>1?' Agrupación cada tres días.':''}">
    ${rows}<svg class="graph" aria-hidden="true" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">${paths}</svg>
    <div class="x-axis">${xlabels}</div>
    ${!high?'<span class="no-points">Sin registros en este período</span>':''}
    <div id="guide" hidden></div><div id="tip" role="status" hidden></div>
  </div></div>`;
}
function bindChart() {
  const plot=$('#plot');
  if(!plot)return;
  const series=analytics(data,example,period), size=period===90?3:1;
  const values=grouped(series.current,size),last=values.length-1;
  const max=axisMax(Math.max(...[...visibleSeries].flatMap(i=>values.map(v=>v[i]))));
  const tip=$('#tip'), guide=$('#guide');
  let pos=last;
  function draw(n) {
    pos=Math.min(last,Math.max(0,n));
    const x=chartType==='bar'?(pos+.5)/(last+1):pos/last;
    const date=series.dates[pos*size];
    tip.innerHTML=`<b>${dateText(date)}${size>1?' – '+dateText(series.dates[pos*size+size-1]):''}</b>`+
      [...visibleSeries].sort().map(i=>`<div class="tone${i}"><i class="dot"></i>${labels()[i]}<b>${num(values[pos][i])}</b></div>`).join('');
    guide.hidden=tip.hidden=false;
    guide.innerHTML=chartType==='line'?[...visibleSeries].map(i=>`<i class="tone${i}" style="top:${100-values[pos][i]*100/max}%"></i>`).join(''):'';
    guide.style.left=x*100+'%';
    const px=x*plot.clientWidth;
    tip.style.left=Math.max(-28,Math.min(plot.clientWidth-tip.offsetWidth+6,
      x>.51?px-tip.offsetWidth-12:px+12))+'px';
  }
  function hide(){tip.hidden=guide.hidden=true}
  function onPoint(e){
    const rect=plot.getBoundingClientRect();
    draw(Math.round((e.clientX-rect.left)/rect.width*(chartType==='bar'?last+1:last)-(chartType==='bar'?.5:0)));
  }
  plot.onpointermove=plot.onpointerdown=onPoint;
  plot.onpointerleave=e=>{if(e.pointerType!=='touch')hide()};
  plot.onfocus=()=>{if(plot.matches(':focus-visible'))draw(pos)};
  plot.onblur=hide;
  plot.onkeydown=e=>{
    if(e.key==='Escape')hide();
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();draw(pos+(e.key==='ArrowLeft'?-1:1))}
  };
}
function audienceCard(){
  const groups=audienceGroups(data.contacts),total=data.contacts.length;
  return distributionCard(groups,total);
}
function distributionCard(groups,total,crm=false){
  const target=crm?'crm-open:crm':'go:audiences',label=crm?'Fichas CRM':'Contactos';
  let offset=0;
  const unit=2*Math.PI*76/100;
  const arcs=groups.map(([name,count],i)=>{
    const len=count*100/Math.max(1,total), gap=groups.length>1?Math.min(len*.14,.95):0;
    const arc=`<circle class="tone${i%4}" cx="90" cy="90" r="76" fill="none" stroke="var(--color)" stroke-width="20" stroke-dasharray="${(len-gap)*unit} ${(100-len+gap)*unit}" stroke-dashoffset="${(-offset-gap/2)*unit}" transform="rotate(-90 90 90)"><title>${esc(name)} · ${num(count)}</title></circle>`;
    offset+=len;
    return arc;
  }).join('');
  return `<section class="card audience-panel"><div class="panel-title"><h2>${crm?'Audiencia comercial':'Audiencia'}</h2>${crm?iconBtn('ArrowUpRight','Abrir fichas del CRM',target):linkIcon('audiences','Ver audiencias')}</div>
    <div class="audience-info"><button class="donut" data-action="${target}" aria-label="Ver ${num(total)} ${label.toLowerCase()}">
      <svg aria-hidden="true" viewBox="0 0 180 180"><circle cx="90" cy="90" r="76" stroke="var(--line)" stroke-width="20" fill="none"/>${arcs}</svg>
      <span><b>${num(total)}</b>${label}</span></button>
      <div class="breakdown">${groups.map(([name,n],i)=>`<button class="tone${i%4}" title="${esc(name)}" data-action="${crm?'crm-audience:'+encodeURIComponent(name):'list:'+i}">
        <i class="dot"></i><span class="truncate">${esc(name)}</span><b>${num(n)}</b><small>${pct(100*n/Math.max(total,1))}</small></button>`).join('')||(crm?'Sin fichas comerciales':btn('Importar CSV','import','','Upload'))}</div>
    </div></section>`;
}
function sortedCampaigns(){
  return [...data.campaigns].sort((a,b)=>new Date(b.updated)-new Date(a.updated));
}
function campaignIcon(c,i) {
  return `<span class="tile tone${(c.example??i)%4}">${icon(c.icon||'Mail',17)}</span>`;
}
function badge(status) {
  return `<span class="badge ${status==='En curso'?'green':status==='Finalizada'?'blue':'amber'}">${esc(status)}</span>`;
}
function recentCampaigns(){
  return `<section class="card recent"><div class="panel-title"><h2>Campañas recientes</h2>${moreLink('campaigns','Ver todas')}</div>
    <div class="recent-rows">${sortedCampaigns().slice(0,3).map((c,i)=>{
      const results=campaignStats(c,period);
      return `<button class="recent-item" data-action="edit-campaign:${esc(c.id)}">
        ${campaignIcon(c,i)}<span class="truncate"><b>${esc(c.name)}</b><small>${esc(c.audience||'Sin audiencia')} · ${dateText(c.updated)}</small></span>
        ${badge(c.status)}<span class="recent-stat">${results?`<b>${pct(results[1]*100/results[0])}</b><small>Aperturas</small>`:dateText(c.updated)}</span>
        ${icon('ChevronRight',15)}</button>`;
    }).join('')||empty('Megaphone','Aún no hay campañas',btn('Crear borrador','new-campaign','small','Plus'))}</div>
    </section>`;
}
function openTasks(){
  return data.tasks.filter(t=>t.status==='open').sort((a,b)=>a.due_at.localeCompare(b.due_at));
}
function taskLine(t,full=false) {
  const c=data.contacts.find(c=>c.email===t.contact);
  const done=t.status!=='open';
  const label=t.due_at===dayKey()?'Hoy':t.due_at===dayKey(offsetDate(1))?'Mañana':dateText(t.due_at);
  return `<div class="task ${done?'done':''}"><button class="check" data-action="task:${esc(t.id)}" aria-label="${done?'Reabrir':'Completar'} ${esc(t.title)}">${icon(done?'CircleCheck':'Circle',19)}</button>
    <span class="truncate"><b>${esc(t.title)}</b><small>${esc(c?contactName(c):t.contact)}${full?' · '+dateText(t.due_at,true):''}</small></span>
    <span class="due ${!done&&t.due_at<=dayKey()?'today':''}">${done?'Hecha':label}</span></div>`;
}
function taskCard(){
  return `<section class="card agenda"><div class="panel-title"><h2>Próximas revisitas</h2>${linkIcon('crm','Ver agenda de CRM')}</div>
    ${openTasks().slice(0,3).map(t=>taskLine(t)).join('')||empty('CalendarCheck2','Sin revisitas pendientes',moreLink('crm','Ir al CRM'))}</section>`;
}
