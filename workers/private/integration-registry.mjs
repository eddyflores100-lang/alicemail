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
    "endpoint": "https://openrouter.ai/api/v1/models",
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
].map(Object.freeze));
export const providers = CATALOG.map(({id,name,role,auth,docs,cost})=>Object.freeze({id,name,role,auth,docs,cost}));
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
      budgetUsd:0,configured: Boolean(spec.secret&&(r.credential||env[spec.secret])),connectable:Boolean(spec.endpoint&&spec.secret),alias:typeof r.alias==='string'?r.alias:p.name,avatar:['blue','violet','amber','mint','rose','slate'].includes(r.avatar)?r.avatar:null,
      check:r.check||null,quota:null,automaticGeneration:false};
  });
}
export async function metadataCheck(id, state, env, transport=fetch){
  const p=CATALOG.find(x=>x.id===id);
  if(!p||state?.status!=='approved')throw new Error('Requiere aprobación');
  if(!p.endpoint||!p.secret)return {status:'unsupported',at:Date.now()};
  const token=state.credential||env[p.secret];
  if(!token)return {status:'not_configured',at:Date.now()};
  try{
    const r=await transport(p.endpoint,{method:'GET',redirect:'error',headers:p.header?{[p.header]:token}:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
    return {status:r.ok?'catalog_reachable':r.status===401||r.status===403?'authorization_failed':'unavailable',at:Date.now()};
  }catch{return {status:'unavailable',at:Date.now()}}
}
