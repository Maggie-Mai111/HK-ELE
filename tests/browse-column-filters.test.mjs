import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file,root));
function setup() {
  const context={URL,TextEncoder,TextDecoder,Blob,Response,DecompressionStream,crypto:globalThis.crypto,
    location:{href:'http://fixture.invalid/'},fetch:async path=>new Response(read(String(path).split('?')[0]))};
  context.window=context;
  for(const name of ['coverage98_release','word_views','word_view_controller','coverage_lists','coverage_lists_release',
    'ai_filter_contract','ai_form_release','ai_form_filter','evidence_tokens','browse_column_filters','static_api']){
    vm.runInNewContext(read(name+'.js').toString('utf8'),context);
  }
  return context;
}
const url=(filters,args={})=>'/families?'+new URLSearchParams({
  scope:'full',sort:'overall',page:'1',page_size:'100',column_filters:JSON.stringify(filters),...args
});

test('column filters intersect on the exact same form and paginate the complete database', async ()=>{
  const c=setup(), api=c.HKELE_STATIC_API;
  const filters={first_seen:'P5',external:'Grades 6–7'};
  const first=await api.request(url(filters,{page_size:"25"}));
  const second=await api.request(url(filters,{page:'2',page_size:'25'}));
  assert.equal(first.result_unit,'word');
  assert.equal(first.total_items,first.available_items);
  assert.equal(first.total_items,35);
  assert.equal(first.families.length,25);
  assert.equal(second.families.length,10);
  assert.equal(second.total_items,first.total_items);
  const key=row=>row.baseword_key+'\u0000'+row.column_match_form;
  const seen=new Set(first.families.map(key));
  assert.ok(second.families.every(row=>!seen.has(key(row))));
  const stress=await api.request(url({...filters,family:'stress'}));
  assert.ok(stress.families.some(row=>row.baseword_key==='stress'&&row.column_match_form==='stress'));
  assert.ok(!stress.families.some(row=>row.column_match_form==='stressed'));
  for (const row of stress.families) {
    const detail=await api.request('/families/'+encodeURIComponent(row.baseword_key));
    const visible=api.displayedWordEvidence(row,detail.forms,row.column_match_form);
    assert.equal(visible.browse_first_seen_hk_textbooks,'P5');
    assert.equal(visible.browse_external_level_reference,'Grades 6–7');
  }
  const mismatch=await api.request(url({family:'energy',first_seen:'P4',subjects:'Science',external:'Grades 3–4'}));
  assert.ok(mismatch.families.some(row=>row.column_match_form==='energy'));
  assert.ok(!mismatch.families.some(row=>row.column_match_form==='energies'));
});

test('family ranks, familiar forms, the 98% list and morphology keep their existing evidence scope', async ()=>{
  const c=setup(), api=c.HKELE_STATIC_API;
  c.HKELE_WORD_VIEW.set('familiar');
  const data=await api.request(url({first_seen:'P5',external:'Grades 6–7',hk:{min:1,max:1000,band:'HK Top 1k'}},{scope:'core98',sort:'hk'}));
  assert.ok(data.families.length>0);
  assert.ok(data.families.every(row=>row.current_hk_frequency_rank <= 1000 && row.word_view==='familiar'
    && c.HKELE_WORD_VIEW.familiarForm(row.baseword_key,row.column_match_form) && c.HKELE_COVERAGE_LISTS.inFamily(row,'98')));
  const family=await api.request(url({overall:{min:1,max:2}},{view:'all'}));
  assert.equal(family.result_unit,'family');
  assert.deepEqual(Array.from(family.families,r=>r.display_family),['the','be']);
  const parts=await api.request(url({family:'stress',root:'strict',root_meaning:'upright',suffix:'or'},{view:'all'}));
  assert.ok(parts.families.some(row=>row.column_match_form==='stressors'));
  assert.ok(!parts.families.some(row=>row.column_match_form==='stress'));
  assert.throws(()=>c.HKELE_BROWSE_COLUMN_FILTERS.clean('overall',{min:12,max:2}),/Maximum rank/);
});
