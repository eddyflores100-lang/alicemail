const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');

function dashboard(example=false){
  const stub={addEventListener(){}};
  const ctx=vm.createContext({
    window:stub,document:stub,location:{origin:example?'https://alicemail.pages.dev':'https://alicemail.alicelabs.space',pathname:'/'},
    example, icon:()=>'',iconBtn:()=>'',btn:()=>'',empty:()=>'',num:String,esc:String,$:()=>null,
    data:{senders:[{id:'1',name:'A',email:'a@example.org',provider:'Gmail'},{id:'2',name:'B',email:'b@example.org',provider:'Microsoft'}]},
    node:{isConnected:true},requests:[]
  });
  const run=source=>vm.runInContext(source,ctx);
  for(const file of ['dashboard','private','outreach']){
    run(readFileSync(join(__dirname,'../pages-ui/assets/'+file+'.js'),'utf8'));
  }
  return {ctx,run};
}

test('Public agent shortcuts never display or request private readings',()=>{
  const {run}=dashboard(true),html=run('agentBar()');
  assert.doesNotMatch(html,/mailPulse|@example/);
  for(const label of ['Redacción','Seguimiento','Mercado','Prospección','Audiencias','Envíos'])assert.ok(html.includes(label));
});

test('Overview only reads saved status and excludes obsolete accounts from counts',async()=>{
  const {ctx,run}=dashboard();
  await run(`request=async(path,{op})=>{
    requests.push([path,op].join('/'));
    return {boxes:[{id:'1',status:'Lectura verificada'},{id:'removed',status:'Lectura verificada'}],
      monitor:true,followups:[{action:'Revisar CRM'},{action:'Esperar'}]};
  }; refreshMailPulse(node)`);
  assert.deepEqual(ctx.requests,['outreach/status']);
  assert.match(ctx.node.innerHTML,/mail-filter:read"><strong>1</);
  assert.match(ctx.node.innerHTML,/mail-filter:review"><strong>1</);
  assert.match(ctx.node.innerHTML,/inbox"><strong>1</);
  assert.doesNotMatch(ctx.node.innerHTML,/@example/);
});

test('Search combines provider, authorization and the last read without conflating states',()=>{
  const {run}=dashboard();
  run(`statusInfo={boxes:[{email:'b@example.org',linked:true}]};
    latestReadings=mailReadings({boxes:[{id:'1',status:'Lectura verificada'},{id:'2',status:'Reautorizar'}]})`);
  const review=run("mailState='review';senderCards()");
  assert.doesNotMatch(review,/a@example/);
  assert.match(review,/b@example/);
  assert.match(run("mailState='unlinked';senderCards()"),/a@example/);
  assert.equal(run("mailProvider='Microsoft';senderCards()"),'');
  assert.match(run("mailState='linked';mailSearch='B@Exa';senderCards()"),/b@example/);
  assert.match(run("resetMailboxFilters();senderCards()"),/a@example.*b@example/s);
});

test('Daily CRM chart keeps every date available even for an empty period',()=>{
  const {run}=dashboard();
  for(const days of [7,30,90]){
    const chart=run('period='+days+';activityChart({timeline:[]})');
    assert.match(chart,/Sin registros en este período/);
    assert.equal(new Set(chart.match(/crm-day:\d{4}-\d{2}-\d{2}/g)).size,days);
  }
});
