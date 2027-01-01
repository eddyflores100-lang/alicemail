// Run with node --test scripts/alicemail-activity.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const ctx = vm.createContext({});
vm.runInContext(readFileSync(join(__dirname, '../pages-ui/assets/activity.js'),'utf8'),ctx);
const { makeWorkspace, makeSamples, dayKey, offsetDate, analytics,
  campaignStats, audienceGroups, sumValues } = ctx;

test('The example address book is separate from the personal workspace', () => {
  const own=makeWorkspace(), demo=makeSamples();
  assert.equal(own.contacts.length, 0);
  assert.equal(own.campaigns.length, 0);
  assert.ok(demo.contacts.every(c=>c.email.endsWith('@example.com')));
  assert.equal(new Set(demo.contacts.map(c=>c.email)).size,demo.contacts.length);
  assert.equal(audienceGroups(demo.contacts).reduce((n,g)=>n+g[1],0),demo.contacts.length);
  assert.ok(analytics(own,false,30).totals.every(n=>n===0));
});

test('Summary, daily reports and sample campaign drilldowns agree', () => {
  const demo=makeSamples();
  for(const period of [7,30,90]){
    const result=analytics(demo,true,period);
    assert.equal(result.dates.length,period);
    assert.equal(result.dates.at(-1),dayKey());
    assert.equal(new Set(result.dates).size,period);
    const byCampaign=demo.campaigns.map(c=>campaignStats(c,period));
    assert.deepEqual(result.totals,sumValues(byCampaign));
    assert.deepEqual(result.totals,sumValues(result.current));
    for(const [sent,opened,clicks,replies] of result.current){
      assert.ok(sent>=opened && opened>=clicks && clicks>=replies && replies>=0);
    }
  }
  assert.equal(campaignStats({status:'Borrador'},7),null);
});

test('Local reports use dated records only and keep adjacent periods separate',()=>{
  const w=makeWorkspace(), date=i=>offsetDate(i).toISOString();
  w.contacts.push({created:date(0)},{created:date(-6)},{created:date(-7)},{created:date(-14)},{});
  w.campaigns.push({created:date(-13),updated:date(0)});
  w.designs.push({updated:date(-1)});
  w.opportunities.push({created:date(-8)});
  const report=analytics(w,false,7);
  assert.deepEqual([...report.totals],[2,0,1,0]);
  assert.deepEqual([...report.previous],[1,1,0,1]);
});

test('Additional lists retain their contacts in the grouped donut slice',()=>{
  const groups=audienceGroups('AABBBCDEEFF'.split('').map(list=>({list})));
  assert.equal(groups.length,4);
  assert.equal(groups[0][0],'B');
  assert.equal(groups[3][1],4);
  assert.ok(groups[3][2]);
});
