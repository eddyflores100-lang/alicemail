import test from 'node:test';
import assert from 'node:assert/strict';
import {providers, inventory, transition, metadataCheck} from '../workers/private/integration-registry.mjs';
test('five design and text candidates',()=>{assert(providers.filter(p=>p.role==='Diseño').length>=5);assert(providers.filter(p=>p.role==='Redacción').length>=5)});
test('approval required and revoke enforced',()=>{assert.throws(()=>transition(null,'approve'));const pending=transition(null,'request',1);const yes=transition(pending,'approve',2);assert.equal(yes.budgetUsd,0);assert.equal(transition(yes,'revoke',3).status,'revoked');assert.throws(()=>transition(yes,'approve'))});
test('no secrets in inventory',()=>{const out=inventory({}, {GROQ_API_KEY:'test-secret'});assert.equal(out.find(p=>p.id==='groq').configured,true);assert(!JSON.stringify(out).includes('test-secret'));assert(out.every(p=>p.quota===null&&!p.automaticGeneration))});
test('check without approval never reaches network',async()=>{let calls=0;await assert.rejects(metadataCheck('groq',{status:'pending'},{GROQ_API_KEY:'x'},async()=>{calls++}));assert.equal(calls,0)});
test('metadata check, no generation',async()=>{let calls=0;const result=await metadataCheck('groq',{status:'approved'},{GROQ_API_KEY:'mock'},async(url,opts)=>{calls++;assert.equal(url,'https://api.groq.com/openai/v1/models');assert.equal(opts.method,'GET');return {ok:true}});assert.equal(calls,1);assert.equal(result.status,'catalog_reachable')});
test('no key means no request',async()=>{assert.equal((await metadataCheck('groq',{status:'approved'},{},async()=>{throw Error('unexpected')})).status,'not_configured')});
