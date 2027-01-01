'use strict';
// Editorial product detail layouts; no hidden tracking, false proof or external scripts.
function renderProductLanding({product, headline, copy, cta, look='ocean', image=''}) {
  const escape = x => String(x ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const url = x => { try { const u=new URL(x); return u.protocol==='https:'&&!u.username&&!u.password ? u.href : ''; } catch { return ''; } };
  const link=url(product.url);
  if(!link)throw Error('La ficha original debe tener una URL HTTPS.');
  const shot=url(image);
  const themes={ocean:['#163c92','#eaf2ff','#0a1d46','#7eb9ff'],plum:['#643483','#f5eefa','#291638','#cba6ea'],amber:['#88401e','#fff2e7','#412014','#ffc18c']};
  const [accent,soft,dark,light]=themes[look]||themes.ocean;
  const label=product.name+' '+(product.benefit||'');
  const kind=/desk\b|crm|api\b|mcp|cloud|software|workflow|automatiz|agente/i.test(label)?'software':/kit|studio|plantilla|curso|ebook|guía|academy|template/i.test(label)?'digital':'servicio';
  const variations={
    software:{tag:'Software y herramientas digitales',title:'Evalúa el flujo de trabajo',labels:['Compatibilidad','Funciones','Implementación'],details:['Consulta los requisitos y sistemas compatibles en la documentación original.','Revisa qué operaciones cubre el producto antes de decidir.','Verifica los pasos de instalación y el alcance de soporte en la ficha.']},
    digital:{tag:'Recursos digitales',title:'Explora el contenido',labels:['Contenido','Formato','Licencia'],details:['Comprueba qué archivos o recursos incluye la edición publicada.','Revisa los formatos y requisitos de apertura o edición.','Confirma las condiciones de uso y redistribución en la ficha oficial.']},
    servicio:{tag:'Soluciones y servicios',title:'Revisa el alcance',labels:['Objetivo','Entregables','Condiciones'],details:['Contrasta tu necesidad concreta con la descripción del servicio.','Consulta los entregables y límites indicados por el proveedor.','Verifica precio, condiciones y soporte antes de contratar.']}
  };
  const v=variations[kind],name=escape(product.name),brand=escape(product.brand||'AliceLabs'),h=escape(headline),text=escape(copy).replaceAll('\n','<br>'), action=escape(cta||'Ver ficha oficial');
  const illustration=shot?'<figure class="media"><img src="'+escape(shot)+'" alt="Imagen del producto proporcionada para esta página" referrerpolicy="no-referrer" decoding="async"><figcaption>Imagen proporcionada para la ficha</figcaption></figure>':
  '<figure class="media concept"><div class="art" aria-hidden="true"><div class="pattern"></div><div class="orb"></div><div class="product-mark">'+escape(String(product.name||'AL').split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase())+'</div><div class="rule"></div><span>'+name+'</span><small>'+escape(v.tag)+'</small></div><figcaption>Ilustración editorial, no captura de la interfaz</figcaption></figure>';
  const disclosure=product.source==='Afiliado'?'<p class="disclosure">AliceLabs puede recibir una comisión por compras realizadas mediante este enlace.</p>':'';
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${name} | ${brand}</title>
  <style>
  :root{--accent:${accent};--soft:${soft};--dark:${dark};--light:${light};--ink:#142037;--muted:#42546f}
  *{box-sizing:border-box}body{margin:0;font:16px/1.65 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:var(--ink);background:#f8fafc}
  a{color:inherit}a:focus-visible{outline:3px solid #1775d1;outline-offset:4px}header,main,footer{max-width:1120px;margin:auto;padding:0 clamp(20px,4vw,56px)}
  header{display:flex;align-items:center;justify-content:space-between;min-height:80px;font-weight:750;letter-spacing:-.03em}
  header small{font-weight:500;color:var(--muted)}main{padding-bottom:54px}.hero{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(24px,5vw,66px);align-items:center;padding:clamp(24px,5vw,60px) 0 44px}
  .kicker{display:inline-block;font-size:12px;font-weight:800;color:var(--accent);letter-spacing:.09em;text-transform:uppercase;background:var(--soft);border-radius:30px;padding:7px 13px}
  h1{font-size:clamp(2rem,4.8vw,4.1rem);line-height:1.04;letter-spacing:-.05em;margin:1rem 0 1.4rem;overflow-wrap:anywhere}h2{font-size:clamp(1.5rem,3vw,2.4rem);line-height:1.18;letter-spacing:-.035em;margin:0 0 12px}
  .lead{font-size:clamp(1rem,1.5vw,1.18rem);color:var(--muted);max-width:62ch;overflow-wrap:anywhere}
  .button{display:inline-flex;align-items:center;gap:12px;background:var(--accent);color:#fff;text-decoration:none;font-weight:750;padding:14px 23px;border-radius:12px;max-width:100%;overflow-wrap:anywhere}
  .actions{display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-top:28px}.sub{font-size:.82rem;color:var(--muted)}
  .media{margin:0;min-width:0}.media img{display:block;width:100%;height:auto;max-height:520px;object-fit:contain;background:var(--soft);padding:14px;border-radius:24px;border:1px solid #dce5ef}
  .media figcaption{font-size:.75rem;color:var(--muted);padding:9px 4px}.art{min-height:360px;display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-end;overflow:hidden;isolation:isolate;position:relative;padding:34px;border-radius:28px;background:linear-gradient(145deg,var(--dark),var(--accent));color:white;box-shadow:0 18px 48px #12344d26}
  .pattern{position:absolute;inset:-40px;opacity:.18;background:repeating-linear-gradient(45deg,transparent 0 26px,#fff 26px 27px);z-index:-2;transform:rotate(-7deg)}
  .orb{width:280px;height:280px;position:absolute;top:-55px;right:-55px;border:32px double var(--light);border-radius:50%;opacity:.44;z-index:-1}
  .product-mark{font-size:70px;font-weight:850;letter-spacing:-.09em;line-height:1.2}.rule{height:2px;width:36%;background:var(--light);margin:18px 0}.art span{font-size:clamp(1.4rem,3vw,2.2rem);font-weight:750;overflow-wrap:anywhere}.art small{color:#fff}
  .digital .art{background:linear-gradient(120deg,var(--soft),#fff);color:var(--dark);border:1px solid var(--light);box-shadow:0 20px 44px #12344d12}.digital .art small{color:var(--muted)}.digital .pattern{background:repeating-linear-gradient(90deg,transparent 0 32px,var(--accent) 33px 34px)}.digital .orb{border-radius:22px;transform:rotate(24deg)}
  .service .art{background:var(--dark)}.service .orb{border-radius:18px;transform:rotate(45deg);border-width:44px}
  .divider{height:1px;background:#dde5ef;margin:18px 0 46px}.details{padding:6px 0 48px}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:24px}
  .item{padding:24px;border:1px solid #dce5ef;background:white;border-radius:20px}.item span{font-weight:800;color:var(--accent);font-size:.8rem}.item h3{margin:8px 0 7px;letter-spacing:-.02em}.item p{margin:0;color:var(--muted);font-size:.92rem}
  .final{background:var(--soft);border:1px solid #dce5ef;border-radius:24px;padding:clamp(22px,4vw,44px);display:flex;justify-content:space-between;align-items:center;gap:24px;flex-wrap:wrap}
  .final p{margin:0;color:var(--muted)}footer{color:var(--muted);font-size:.82rem;padding-bottom:45px}.disclosure{max-width:68ch}
  @media(max-width:760px){header{min-height:66px}header small{display:none}.hero{grid-template-columns:1fr;padding-top:20px}.grid{grid-template-columns:1fr}.art{min-height:280px}.divider{margin-bottom:32px}.button{width:100%;justify-content:center}}
  </style></head><body class="${kind}"><header><span>${brand}</span><small>Ficha de producto</small></header><main>
  <section class="hero"><div><span class="kicker">${escape(v.tag)}</span><h1>${h}</h1><p class="lead">${text}</p><div class="actions"><a class="button" href="${escape(link)}" rel="noopener noreferrer">${action}<span aria-hidden="true">→</span></a><span class="sub">Consulta la ficha original</span></div></div>${illustration}</section>
  <div class="divider"></div><section class="details"><h2>${escape(v.title)}</h2><p class="lead">Comprueba estos puntos directamente en la información publicada.</p><div class="grid">${v.labels.map((s,i)=>'<article class="item"><span>0'+(i+1)+'</span><h3>'+escape(s)+'</h3><p>'+escape(v.details[i])+'</p></article>').join('')}</div></section>
  <section class="final"><div><h2>${name}</h2><p>Consulta detalles, condiciones y disponibilidad actual.</p></div><a class="button" href="${escape(link)}" rel="noopener noreferrer">Ver ficha oficial <span aria-hidden="true">→</span></a></section>
  </main><footer>${brand} · Información del producto${disclosure}</footer></body></html>`;
}
