import { CURRENT_RELEASE_VERSION } from "./current-release.mjs";
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname,join } from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
const root=join(dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(import.meta.url);
const contract=require(join(root,'ai_filter_contract.js'));
function api(failFullIndexOnce = false) {
  const context=vm.createContext({window:{HKELE_AI_FILTER_CONTRACT:contract},location:{href:'https://fixture.invalid/'},URL,crypto:globalThis.crypto,TextDecoder,TextEncoder,Blob,Response,DecompressionStream,fetch:async path=>{
      path=String(path).split("?")[0];
    if (failFullIndexOnce && path === `data/releases/${CURRENT_RELEASE_VERSION}/ai_full_projection.json.gz`) { failFullIndexOnce=false;return new Response('unavailable',{status:503}); }
    return new Response(new Uint8Array(readFileSync(join(root,path))));
  }});
  context.HKELE_AI_FILTER_CONTRACT=contract;
  context.HKELE_EDUCATION_FILTERS=globalThis.HKELE_EDUCATION_FILTERS;
  vm.runInContext(readFileSync(join(root,'cpb100.js'),'utf8'),context);
  context.window.HKELE_CPB100=context.HKELE_CPB100;
  vm.runInContext(readFileSync(join(root,'ai_form_release.js'),'utf8'),context);
  vm.runInContext(readFileSync(join(root,'ai_form_filter.js'),'utf8'),context);
  context.window.HKELE_AI_FORM_RELEASE=context.HKELE_AI_FORM_RELEASE;
  context.window.HKELE_AI_WORD_FILTER=context.HKELE_AI_WORD_FILTER;
  vm.runInContext(readFileSync(join(root,'static_api.js'),'utf8'),context);
  return context.window.HKELE_STATIC_API;
}
test('default Full and Core scopes retain exact populations and the former Reference-only word fabric',async()=>{
  const repository=api();
  assert.equal((await repository.request('/families')).available_items,167784);
  assert.equal((await repository.request('/families?scope=core')).available_items,1625);
  const result=await repository.request('/search?q=fabric');
  assert.equal(result.status,'RESOLVED');
  assert.equal(Number(result.owners[0].candidate_member),0);
  assert.equal(Number(result.owners[0].reference_member),0);
});
test('full AI failure is explicit, with retry rather than a smaller-list fallback',async()=>{
  const repository=api(true);
  const query='/families?ai_filters='+encodeURIComponent(JSON.stringify({scope:'full',root:'act',limit:100,sort:'overall'}));
  await assert.rejects(repository.request(query),/503/);
  assert.ok((await repository.request(query)).matched_before_limit>69);
});
test('teacher AI review defaults to Full, with an explicit Core option',()=>{
  const raw={status:'ready',summary:'Candidate and Reference',filters:{scope:'inclusive_reference',limit:10,sort:'overall'},clarifyingQuestion:null,warnings:[]};
  const reviewed=contract.teacherResult(raw);
  assert.equal(reviewed.filters.scope,'full');
  assert.equal(raw.filters.scope,'inclusive_reference');
  const rows=[{baseword_key:'core',candidate_member:1,reference_member:1,overall_frequency_order:1},{baseword_key:'extra',candidate_member:0,reference_member:1,overall_frequency_order:2}];
  const result=contract.applyToRows(rows,reviewed.filters,{});
  assert.deepEqual(result.families.map(f=>f.baseword_key),['core','extra']);
  assert.deepEqual(contract.applyToRows(rows,contract.teacherResult(raw,'core').filters,{}).families.map(f=>f.baseword_key),['core']);
  assert.doesNotMatch([reviewed.summary,...contract.describeConditions(reviewed.filters)].join(' '),/Candidate|Reference/);
});
test('one column filter and independent downloads offer the four list choices',()=>{
  assert.equal(contract.teacherScope('Find HK-ELE Word List words with root act','full'),'core');
  assert.equal(contract.interpreterQuery('HK-ELE Word List root act'),'HK-ELE Word List root act');

  const html=readFileSync(join(root,'index.html'),'utf8');
  assert.doesNotMatch(html,/class="scope(?: active)?"/);
  const columns=readFileSync(join(root,'browse_column_filters.js'),'utf8');
  for (const [value,label] of [['full','All entries'],['core','HK-ELE 90% list'],['core95','HK-ELE 95% list'],['core98','HK-ELE 98% list']]) {
    assert.ok(columns.includes('"'+value+'","'+label+'"'));
    assert.ok(html.includes('<option value="'+value+'">'+label+'</option>'));
  }
  assert.match(html,/<table id="family-table">/);
});
test('actual full AI filtering reaches non-Core and non-reference families with all-member morphology',async()=>{
  const repository=api();
  const filters={scope:'full',root:'act',limit:100,sort:'overall'};
  const full=await repository.request('/families?ai_filters='+encodeURIComponent(JSON.stringify(filters)));
  const core=await repository.request('/families?ai_filters='+encodeURIComponent(JSON.stringify({...filters,scope:'candidate'})));
  assert.equal(full.scope,'full');
  assert.ok(full.matched_before_limit>69);
  assert.ok(full.families.every(f=>String(f.browse_root).split(/[|/]/).map(s=>s.trim()).includes("act")));
  assert.ok(!full.families.some(f=>["age","aged","ageing"].includes(f.ai_match_form)));
  assert.ok(core.matched_before_limit<full.matched_before_limit);
  const nonCore=await repository.request('/families?ai_filters='+encodeURIComponent(JSON.stringify({...filters,overallRankMin:5000,limit:10})));
  assert.ok(nonCore.families.length>0);
  assert.ok(nonCore.families.every(f=>!f.candidate_member&&!f.reference_member));
  for(const [field,value,count] of [['earliestObservedTo','P2',1697],['hkBands',['HK Top 1k'],1000]]){
    const result=await repository.request('/families?ai_filters='+encodeURIComponent(JSON.stringify({scope:'full',[field]:value,limit:10,sort:'overall'})));
    if(field==='hkBands')assert.equal(result.matched_before_limit,count);else { assert.ok(result.matched_before_limit>0);assert.ok(result.families.every(f=>['P1','P2'].includes(f.textbook_first_seen_level))); }
  }
});
