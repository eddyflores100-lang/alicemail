// Private integration inventory; never creates accounts or retrieves secrets from mail.
const CATALOG = Object.freeze([
  {
    "id": "gemini",
    "name": "Google Gemini",
    "role": "Redacción",
    "auth": "API oficial",
    "docs": "https://ai.google.dev/gemini-api/docs/api-key",
    "secret": "GEMINI_API_KEY",
    "endpoint": "https://generativelanguage.googleapis.com/v1beta/models",
    "header": "x-goog-api-key",
    "cost": "Nivel gratuito según modelo y región"
  },
  {
    "id": "groq",
    "name": "Groq",
    "role": "Redacción",
    "auth": "API oficial",
    "docs": "https://console.groq.com/docs/quickstart",
    "secret": "GROQ_API_KEY",
    "endpoint": "https://api.groq.com/openai/v1/models",
    "cost": "Cuota gratuita limitada"
  },
  {
    "id": "openrouter",
    "name": "OpenRouter",
    "role": "Redacción",
    "auth": "API oficial",
    "docs": "https://openrouter.ai/docs",
    "secret": "OPENROUTER_API_KEY",
    "endpoint": "https://openrouter.ai/api/v1/key",
    "cost": "Modelos gratuitos seleccionados"
  },
  {
    "id": "cerebras",
    "name": "Cerebras",
    "role": "Redacción",
    "auth": "API oficial",
    "docs": "https://inference-docs.cerebras.ai/quickstart",
    "secret": "CEREBRAS_API_KEY",
    "endpoint": "https://api.cerebras.ai/v1/models",
    "cost": "Prueba limitada; no asumir producción gratuita"
  },
  {
    "id": "ollama",
    "name": "Ollama",
    "role": "Redacción",
    "auth": "Motor local",
    "docs": "https://docs.ollama.com/api/introduction",
    "cost": "Sin tarifa API; requiere equipo"
  },
  {
    "id": "pollinations",
    "name": "Pollinations",
    "role": "Diseño",
    "auth": "API oficial",
    "docs": "https://gen.pollinations.ai/docs",
    "secret": "POLLINATIONS_API_KEY",
    "cost": "Modelos gratuitos limitados; comprobar saldo"
  },
  {
    "id": "higgsfield",
    "name": "Higgsfield",
    "role": "Diseño",
    "auth": "Integración pendiente",
    "docs": "https://higgsfield.ai/",
    "cost": "No confirmada API gratuita"
  },
  {
    "id": "flux",
    "name": "FLUX",
    "role": "Diseño",
    "auth": "Motor local",
    "docs": "https://github.com/black-forest-labs/flux",
    "cost": "Requiere GPU y licencia compatible"
  },
  {
    "id": "sdxl",
    "name": "Stable Diffusion XL",
    "role": "Diseño",
    "auth": "Motor local",
    "docs": "https://github.com/Stability-AI/generative-models",
    "cost": "Requiere GPU y licencia compatible"
  },
  {
    "id": "qwenimage",
    "name": "Qwen Image",
    "role": "Diseño",
    "auth": "Motor local",
    "docs": "https://github.com/QwenLM/Qwen-Image",
    "cost": "Requiere GPU y licencia compatible"
  },
  {
    "id": "zimage",
    "name": "Z-Image",
    "role": "Diseño",
    "auth": "Motor local",
    "docs": "https://github.com/Tongyi-MAI/Z-Image",
    "cost": "Requiere GPU y licencia compatible"
  },
  {
    "id": "hotmart",
    "name": "Hotmart",
    "role": "Catálogo",
    "auth": "API oficial",
    "docs": "https://developers.hotmart.com/docs/en/start/app-auth",
    "cost": "Credenciales de aplicación; conexión pendiente"
  }
].filter(p=>!['cerebras','qwenimage','zimage'].includes(p.id)).map(Object.freeze));
const KEY = [{id:'key',label:'Clave API'}];
const CONFIG = {
  gemini:{fields:KEY},groq:{fields:KEY},openrouter:{fields:KEY},cerebras:{fields:KEY},
  pollinations:{fields:KEY,endpoint:'https://gen.pollinations.ai/account/balance'},
  ollama:{fields:KEY,docs:'https://docs.ollama.com/cloud/api',auth:'API cloud · motor local opcional'},
  higgsfield:{fields:[{id:'key',label:'API Key de Higgsfield'}],docs:'https://docs.higgsfield.ai/docs/authentication',auth:'API oficial'},
  flux:{fields:KEY,docs:'https://docs.bfl.ai/',auth:'API Black Forest Labs · motor local opcional'},
  sdxl:{fields:KEY,docs:'https://platform.stability.ai/docs/api-reference/',auth:'API Stability AI · motor local opcional'},
  qwenimage:{fields:KEY,docs:'https://docs.modelstudio.console.alibabacloud.com/en/model-studio/qwen-image-generation-and-editing-api-reference',auth:'Alibaba Model Studio · motor local opcional'},
  zimage:{fields:KEY,docs:'https://docs.modelstudio.console.alibabacloud.com/en/model-studio/image-model',auth:'Alibaba Model Studio · motor local opcional'},
  hotmart:{fields:[{id:'clientId',label:'Client ID'},{id:'clientSecret',label:'Client Secret'},{id:'basic',label:'Basic (sin prefijo Basic)'}],auth:'OAuth de aplicación'}
};
export function normalizeCredential(id, input){
  const c=CONFIG[id];if(!c)throw Error('Proveedor no soportado');
  if(typeof input==='string')input={key:input};
  if(id==='higgsfield'&&input?.keyId&&input?.keySecret)input={key:input.keyId+':'+input.keySecret};
  const result={};
  for(const {id:field} of c.fields){
    let value=input?.[field];if(typeof value!=='string')throw Error('Completa todos los campos');
    value=value.trim();if(id==='higgsfield')value=value.replace(/^Key\s+/i,'');if(field==='basic')value=value.replace(/^Basic\s+/i,'');
    if(!/^[!-~]{8,1024}$/.test(value))throw Error('Credencial no válida');
    result[field]=value;
  }
  return c.fields.length===1?result.key:result;
}
export const providers = CATALOG.map(({id,name,role,auth,docs,cost})=>Object.freeze({id,name,role,auth:CONFIG[id].auth||auth,docs:CONFIG[id].docs||docs,cost,credentialFields:CONFIG[id].fields,verificationAvailable:Boolean(CATALOG.find(x=>x.id===id)?.endpoint||CONFIG[id].endpoint||id==='hotmart')}));
export function transition(previous, action, now=Date.now()){
  const row = previous || {status:'not_requested'};
  if(action==='request' && ['not_requested','rejected','revoked'].includes(row.status)) return {...row,status:'pending',requestedAt:now};
  if(action==='approve' && row.status==='pending') return {...row,status:'approved',approvedAt:now,budgetUsd:0};
  if(action==='reject' && row.status==='pending') return {...row,status:'rejected',rejectedAt:now};
  if(action==='revoke' && row.status==='approved'){const {credential,check,...rest}=row;return {...rest,status:'revoked',revokedAt:now};}
  throw new Error('Transición no permitida');
}
export function inventory(state={}, env={}){
  return providers.map(p=>{
    const spec=CATALOG.find(x=>x.id===p.id), r=state[p.id]||{status:'not_requested'};
    return {...p,approval:r.status,requestedAt:r.requestedAt??null,approvedAt:r.approvedAt??null,
      budgetUsd:0,configured: Boolean(r.credential||(spec.secret&&env[spec.secret])),connectable:true,alias:typeof r.alias==='string'?r.alias:p.name,avatar:['blue','violet','amber','mint','rose','slate'].includes(r.avatar)?r.avatar:null,
      check:r.check||null,quota:null,automaticGeneration:false};
  });
}
export async function metadataCheck(id, state, env, transport=fetch){
  const p=CATALOG.find(x=>x.id===id);
  if(!p||state?.status!=='approved')throw new Error('Requiere aprobación');
  const config=CONFIG[id],endpoint=config.endpoint||p.endpoint;
  const token=state.credential||(p.secret&&env[p.secret]);
  const result=status=>({status,at:Date.now()});
  if(!token)return result('not_configured');
  if(!endpoint&&id!=='hotmart')return result('credential_saved_unverified');
  try{
    const options={redirect:'error',signal:AbortSignal.timeout(10000)};
    const evaluate=r=>result(r.ok?'catalog_reachable':r.status===401||r.status===403?'authorization_failed':'unavailable');
    if(id==='hotmart'){
      const c=normalizeCredential(id,token);
      const authUrl=new URL('https://api-sec-vlc.hotmart.com/security/oauth/token');
      authUrl.searchParams.set('grant_type','client_credentials');
      authUrl.searchParams.set('client_id',c.clientId);
      authUrl.searchParams.set('client_secret',c.clientSecret);
      const auth=await transport(authUrl.href,{...options,method:'POST',headers:{Authorization:'Basic '+c.basic,'Content-Type':'application/json'}});
      if(!auth.ok)return evaluate(auth);
      const {access_token}=await auth.json();
      if(typeof access_token!=='string'||!access_token)return result('authorization_failed');
      const r=await transport('https://developers.hotmart.com/products/api/v1/products',{...options,method:'GET',headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'}});
      return evaluate(r);
    }
    const r=await transport(endpoint,{...options,method:'GET',headers:p.header?{[p.header]:token}:{Authorization:'Bearer '+token}});
    return evaluate(r);
  }catch{return result('unavailable')}
}
