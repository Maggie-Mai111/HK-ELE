import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import test from 'node:test';

const read=name=>readFileSync(new URL('../'+name,import.meta.url));
const contract=createRequire(import.meta.url)('../ai_filter_contract.js');
function repository(corruptOnce=false){
  const ctx=vm.createContext({window:{HKELE_AI_FILTER_CONTRACT:contract},HKELE_AI_FILTER_CONTRACT:contract,location:{href:'https://fixture.invalid/'},URL,crypto:globalThis.crypto,TextDecoder,TextEncoder,Blob,Response,DecompressionStream,
    fetch:async path=>{const raw=new Uint8Array(read(path));if(corruptOnce&&path.includes('ai-form-evidence')){raw[raw.length-1]^=1;corruptOnce=false;}return new Response(raw);}});
  ctx.HKELE_EDUCATION_FILTERS=globalThis.HKELE_EDUCATION_FILTERS;
  for(const file of ['cpb100.js','ai_form_release.js','ai_form_filter.js'])vm.runInContext(read(file).toString(),ctx);
  ctx.window.HKELE_CPB100=ctx.HKELE_CPB100;ctx.window.HKELE_AI_FORM_RELEASE=ctx.HKELE_AI_FORM_RELEASE;ctx.window.HKELE_AI_WORD_FILTER=ctx.HKELE_AI_WORD_FILTER;
  vm.runInContext(read('static_api.js').toString(),ctx);
  return ctx.window.HKELE_STATIC_API;
}
test('actual word evidence rejects corrupt AI projection, retries, and retains agency under its canonical age owner',async()=>{
  const repo=repository(true),filters={scope:'full',root:'act',overallRankMin:666,overallRankMax:666,sort:'overall',limit:100};
  const query='/families?ai_filters='+encodeURIComponent(JSON.stringify(filters));
  await assert.rejects(repo.request(query),/integrity|changed|hash/i);
  const result=await repo.request(query);
  const agency=result.families.find(row=>row.ai_match_form==='agency');
  assert.ok(agency);assert.equal(agency.baseword_key,'agent');assert.equal(agency.ai_source_family.baseword_key,'agent');
  assert.equal(agency.textbook_first_seen_level,"S2");
  assert.ok(!result.families.some(row=>['age','aged','ageing'].includes(row.ai_match_form)));
});
test('real AI and table-filter handlers open and add the matched spelling',()=>{
  const app=read('app.js').toString();
  const start=app.indexOf("    $$('[data-view-family]').forEach");
  const end=app.indexOf('\n  }',start);assert.ok(start>0&&end>start);
  const canonical={baseword_key:'age',textbook_first_seen_level:'P1'};
  const aiHit={...canonical,ai_match_form:'agency',ai_source_family:canonical,textbook_first_seen_level:'S2'};
  const manualHit={...canonical,column_match_form:'agency'};
  const helper=app.match(/  const matchedBrowseForm = .*;/)[0];
  for(const [hit,family] of [[aiHit,canonical],[manualHit,manualHit]]) {
    const callbacks={},opened=[],added=[];
    vm.runInNewContext(helper+'\n'+app.slice(start,end),{
      $$:selector=>[{dataset:{viewFamily:'age',addFamily:'age',browseRow:'0'},addEventListener:(_event,callback)=>{callbacks[selector]=callback;}}],
      state:{rows:[hit]},openFamily:(...args)=>opened.push(args),addToList:(...args)=>added.push(args),addFamilyByKey:()=>assert.fail('must retain the matched form'),
    });
    callbacks['[data-view-family]']();callbacks['[data-add-family]']();
    assert.deepEqual(opened,[['age','agency']]);
    assert.deepEqual(added,[[family,'agency','Find words']]);
  }
});
test('Web CPB100 filtering uses the fixed 100-word list rather than the legacy 52-word grouping',async()=>{
  const ctx={};vm.runInNewContext(read('cpb100.js').toString(),ctx);
  const tokens=new Set(ctx.HKELE_CPB100.tokens);
  assert.equal(tokens.size,100);assert.ok(tokens.has('our'));assert.ok(tokens.has('we'));
  const result=await repository().request('/families?ai_filters='+encodeURIComponent(JSON.stringify({scope:'full',cpb100:true,sort:'az',limit:100})));
  assert.ok(result.matched_before_limit>52);
  assert.ok(result.families.every(row=>tokens.has(row.ai_match_form.toLowerCase().replace(/[’‘ʼ＇]/g,"'"))));
  const oldTokens=new Set((await repository().request('/filters')).common_word_register.tokens);
  assert.ok(result.families.some(row=>!oldTokens.has(row.ai_match_form.toLowerCase())));
});
