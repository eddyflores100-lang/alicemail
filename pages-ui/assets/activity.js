'use strict';
// All dates displayed by the workspace are local calendar days.

function dayKey(value = Date.now()) {
  const date = new Date(value);
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
function offsetDate(delta, date = Date.now()) {
  const d = new Date(date);
  d.setHours(12,0,0,0);
  d.setDate(d.getDate()+delta);
  return d;
}
function createdDay(item) {
  const date = item.created || item.updated;
  return date ? dayKey(date) : '';
}
function makeWorkspace() {
  return {contacts:[], lists:[], senders:[], designs:[], campaigns:[], opportunities:[], tasks:[], events:[]};
}
const blankEmail = '<!doctype html><html lang="es"><body style="font:16px/1.55 Arial,sans-serif;padding:28px;color:#183439"><h1>Hola, {{first_name}}</h1><p>Escribe aquí tu mensaje.</p><p><a href="{{unsubscribe_url}}">Darme de baja</a></p></body></html>';
const sampleGroups = [['Clientes',1120],['Prospectos',720],['Suscriptores',480],['Socios',160]];
const sampleCampaigns = [
  ['Boletín mensual','Megaphone', 'Suscriptores','Compartir los nuevos productos y recursos del mes.'],
  ['Bienvenida a AliceLabs','Hand','Clientes','Acompañar a los nuevos clientes en sus primeros pasos.'],
  ['Lanzamiento de producto','Rocket','Prospectos','Presentar las funciones de la nueva versión.'],
  ['Programa de socios','HeartHandshake','Socios','Compartir las novedades del programa de colaboración.'],
  ['Recursos para tu equipo','BookOpen','Clientes','Compartir una guía de inicio para los equipos.']
];
// Sample records never enter the user's session or a network request.
function makeSamples() {
  const w = makeWorkspace();
  const names = ['Lucía Vera','Mateo Ortiz','Camila Vega','Lucas Pérez','Elena Silva','Marcos Díaz','Daniela Ruiz','Laura Mora','Andrés León','Ana Torres','Sofía Luna','Nicolás Arias'];
  const companies = ['Nube Estudio','Grupo Norte','Solaria','Prisma','Litoral','Cobalto'];
  sampleGroups.forEach(([name,count],i)=>{
    w.lists.push({name,count,id:'s-list-'+i});
    for(let j=0;j<count;j++) {
      const n = w.contacts.length, [first_name,last_name] = names[n%names.length].split(' ');
      w.contacts.push({id:'s-'+n,first_name,last_name,email:'contacto'+(n+1)+'@example.com',
        company:companies[(n+i)%6],permission_source:'Formulario de ejemplo',
        permission_status:'granted',permission_date:dayKey(offsetDate(-205-n%90)),list:name});
    }
  });
  w.senders.push({id:'s-sender',name:'AliceLabs',email:'equipo@example.com',provider:'Simulación',sample:true});
  ['Boletín mensual','Correo de bienvenida','Página del producto'].forEach((name,i)=>{
    w.designs.push({id:'s-d'+i,name,kind:i===2?'landing_page':'email',version:1,
      updated:offsetDate(-i-2).toISOString(), html:blankEmail.replace('Escribe aquí tu mensaje.',name+'. Descubre los recursos que preparamos para tu equipo.')});
  });
  sampleCampaigns.forEach(([name,icon,audience,goal],i)=>{
    w.campaigns.push({id:'s-c'+i,name,icon,audience,goal,example:i,sender:'equipo@example.com',
      emailDesign:'s-d'+(i%2),status:i<2?'En curso':'Finalizada',updated:offsetDate(-i).toISOString()});
  });
  ['Revisar propuesta','Enviar información','Confirmar próximos pasos','Preparar presupuesto'].forEach((title,i)=>{
    const contact=w.contacts[i].email;
    w.opportunities.push({id:'s-o'+i,title:['Plan de automatización','Diseño web','Integración de CRM','Tienda digital'][i],
      contact,stage:['propuesta','contactado','calificado','nuevo'][i],revisit:dayKey(offsetDate(i)),created:offsetDate(-i-2).toISOString()});
    w.tasks.push({id:'s-t'+i,opportunity:'s-o'+i,contact,title,due_at:dayKey(offsetDate(i)),status:'open'});
  });
  return w;
}
// Example analytics use a stable series. Totals, comparison periods, drill-downs
// and the report export all read the same values.
function samplePoint(age) {
  const x=179-age, factor=1+0.003*x;
  const signal = 0.51 + 0.20*Math.sin(x*0.88+1.5) + 0.125*Math.sin(x*0.42+2) + 0.10*Math.cos(x*1.89);
  const sent=Math.round((172+signal*745)*factor);
  const opened=Math.round(sent*(.32+.11*Math.sin(x*.51+1)+x*.00089));
  const clicks=Math.round(opened*(.15+.07*Math.sin(x*.76-1)+x*.00035));
  const replies=Math.round(clicks*(.15+.055*Math.cos(x*1.31)+x*.0006));
  return [sent,opened,clicks,replies];
}
function sumValues(items) {
  return items.reduce((acc,v)=>v.map((n,i)=>n+acc[i]),[0,0,0,0]);
}
function analytics(work,example,days) {
  const local = new Map();
  function add(d,metric,n=1) {
    if(!d)return;
    if(!local.has(d))local.set(d,[0,0,0,0]);
    local.get(d)[metric]+=n;
  }
  if(!example) {
    work.contacts.forEach(c=>add(createdDay(c),0));
    work.campaigns.forEach(c=>add(createdDay(c),1));
    work.designs.forEach(d=>add(createdDay(d),2));
    work.opportunities.forEach(o=>add(createdDay(o),3));
  }
  const dates=[], current=[], previous=[];
  for(let age=days*2-1;age>=0;age--) {
    const date=dayKey(offsetDate(-age));
    const point=example?samplePoint(age):(local.get(date)||[0,0,0,0]);
    if(age<days){dates.push(date);current.push(point)}else previous.push(point);
  }
  return {dates,current,totals:sumValues(current),previous:sumValues(previous)};
}
function campaignStats(c,days) {
  if(c.example==null)return null;
  const points=[];
  // One simulated batch per day, attributed to a single campaign.
  for(let age=c.example;age<days;age+=sampleCampaigns.length) points.push(samplePoint(age));
  return sumValues(points);
}
function audienceGroups(contacts) {
  const groups = new Map();
  contacts.forEach(c=>{
    const list = c.list || 'General';
    groups.set(list, (groups.get(list)||0)+1);
  });
  const sorted = Array.from(groups).sort((a,b)=>b[1]-a[1]);
  if(sorted.length<=4)return sorted;
  return [...sorted.slice(0,3),['Otras listas',sorted.slice(3).reduce((n,g)=>n+g[1],0),true]];
}
