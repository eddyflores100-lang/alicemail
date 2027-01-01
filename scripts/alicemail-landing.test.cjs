const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const ctx = vm.createContext({ URL });
vm.runInContext(fs.readFileSync('pages-ui/assets/landing-studio.js','utf8'),ctx);
const render=ctx.renderProductLanding;
const sample={product:{name:'VisitaDesk Pro',brand:'AliceLabs',url:'https://alicelabs.site/proyectos',source:'Propio'},headline:'VisitaDesk Pro',copy:'Consulta el catálogo.',cta:'Ver información',look:'ocean'};
test('software layout, responsive semantic markup and transparent illustration',()=>{
 const html=render(sample);
 assert.match(html,/class="software"/);assert.match(html,/Compatibilidad/);assert.match(html,/Ilustración editorial, no captura/);assert.match(html,/@media\(max-width:760px\)/);assert.match(html,/<main>/);assert.match(html,/<h1>VisitaDesk Pro<\/h1>/);assert.doesNotMatch(html,/<script|<form|data:text\/html/i);
});
test('digital and service layouts use distinct review sections',()=>{
 for(const [name,kind,marker] of [['Brand Content Studio','digital','Licencia'],['Diseño corporativo','servicio','Entregables']]){
  const h=render({...sample,product:{...sample.product,name}});
  assert.match(h,new RegExp('class="'+kind+'"'));assert.match(h,new RegExp(marker));
 }
});
test('real image input only accepts HTTPS and no fabricated image',()=>{
 const h=render({...sample,image:'https://alicelabs.site/product.png'});assert.match(h,/<img src="https:\/\/alicelabs.site\/product.png"/);assert.match(h,/referrerpolicy="no-referrer"/);assert.doesNotMatch(h,/Ilustración editorial/);
 const u=render({...sample,image:'javascript:alert(1)'});assert.doesNotMatch(u,/<img src=/);
});
test('unsafe URLs rejected, text escaped, affiliate disclosure preserved',()=>{
 assert.throws(()=>render({...sample,product:{...sample.product,url:'javascript:alert(1)'}}));
 const html=render({...sample,headline:'<img src=x onerror=alert(1)>',copy:'<script>alert(1)</script>',product:{...sample.product,source:'Afiliado'}});
 assert.doesNotMatch(html,/<script|<img src=x/);assert.match(html,/&lt;script&gt;/);assert.match(html,/puede recibir una comisión/);
});
