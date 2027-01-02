import test from 'node:test';
import assert from 'node:assert/strict';
import {providers, inventory, transition, metadataCheck, normalizeCredential} from '../workers/private/integration-registry.mjs';
test('retained providers and removed cards',()=>{assert.equal(providers.length,9);assert(!providers.some(p=>['cerebras','qwenimage','zimage'].includes(p.id)));assert.equal(providers.filter(p=>p.role==='Diseño').length,4)});
test('approval required and revoke enforced',()=>{assert.throws(()=>transition(null,'approve'));const pending=transition(null,'request',1);const yes=transition(pending,'approve',2);assert.equal(yes.budgetUsd,0);assert.equal(transition(yes,'revoke',3).status,'revoked');assert.throws(()=>transition(yes,'approve'))});
test('no secrets in inventory',()=>{const out=inventory({}, {GROQ_API_KEY:'test-secret'});assert.equal(out.find(p=>p.id==='groq').configured,true);assert(!JSON.stringify(out).includes('test-secret'));assert(out.every(p=>p.quota===null&&!p.automaticGeneration))});
test('check without approval never reaches network',async()=>{let calls=0;await assert.rejects(metadataCheck('groq',{status:'pending'},{GROQ_API_KEY:'x'},async()=>{calls++}));assert.equal(calls,0)});
test('metadata check, no generation',async()=>{let calls=0;const result=await metadataCheck('groq',{status:'approved'},{GROQ_API_KEY:'mock'},async(url,opts)=>{calls++;assert.equal(url,'https://api.groq.com/openai/v1/models');assert.equal(opts.method,'GET');return {ok:true}});assert.equal(calls,1);assert.equal(result.status,'catalog_reachable')});
test('no key means no request',async()=>{assert.equal((await metadataCheck('groq',{status:'approved'},{},async()=>{throw Error('unexpected')})).status,'not_configured')});
test('all cards provide credential fields without leaking secrets',()=>{
 const rows=inventory({higgsfield:{status:'approved',credential:{keyId:'private-id',keySecret:'private-secret'}}});
 assert(rows.every(p=>p.connectable&&p.credentialFields.length>0));
 assert.equal(rows.find(p=>p.id==='higgsfield').configured,true);
 assert(!JSON.stringify(rows).includes('private-secret'));
});
test('Pollinations uses only balance endpoint',async()=>{
 const result=await metadataCheck('pollinations',{status:'approved',credential:'mock-key-123'},{},async(url,init)=>{
 assert.equal(url,'https://gen.pollinations.ai/account/balance');assert.equal(init.method,'GET');assert.equal(init.headers.Authorization,'Bearer mock-key-123');return {ok:true};
 });assert.equal(result.status,'catalog_reachable');
});
test('providers with no non-billable authenticated check stay unverified',async()=>{
 for(const id of ['ollama','higgsfield','flux','sdxl']){
 const result=await metadataCheck(id,{status:'approved',credential:'mock-key-123'},{},async()=>assert.fail('unexpected network'));
 assert.equal(result.status,'credential_saved_unverified');
 }
});
test('Hotmart exchanges application credentials then reads catalog',async()=>{
 let calls=0;
 const result=await metadataCheck('hotmart',{status:'approved',credential:{clientId:'test-id-123',clientSecret:'test-secret-123',basic:'test-basic-123'}},{},async(url,init)=>{
 calls++;if(calls===1){assert.equal(new URL(url).origin,'https://api-sec-vlc.hotmart.com');assert.equal(init.method,'POST');return {ok:true,json:async()=>({access_token:'test-token'})}}
 assert.equal(url,'https://developers.hotmart.com/products/api/v1/products');assert.equal(init.method,'GET');return {ok:true};
 });assert.equal(calls,2);assert.equal(result.status,'catalog_reachable');
});

test('Higgsfield supports single credential and existing paired format',()=>{assert.equal(normalizeCredential('higgsfield',{key:'test-key-1234'}),'test-key-1234');assert.equal(normalizeCredential('higgsfield',{key:'Key test-id:secret-value'}),'test-id:secret-value');assert.equal(normalizeCredential('higgsfield',{keyId:'test-id',keySecret:'secret-value'}),'test-id:secret-value')});
