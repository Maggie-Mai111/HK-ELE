import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root));
function setup(){const c={URL,TextEncoder,TextDecoder,Blob,Response,DecompressionStream,crypto:globalThis.crypto,location:{href:'http://fixture.invalid/'},fetch:async p=>new Response(new Uint8Array(read(String(p).split('?')[0])))};c.window=c;for(const f of ['coverage98_release.js','word_views.js','word_view_controller.js','coverage_lists.js','coverage_lists_release.js','ai_filter_contract.js','ai_form_filter.js','static_api.js'])vm.runInNewContext(read(f).toString(),c);return c;}
test('98% browsing exposes the complete sealed family sets in both views, with stable sort and pagination',async()=>{
 const c=setup();for(const [view,n]of [['all',5552],['familiar',6012]]){c.HKELE_WORD_VIEW.set(view);const keys=[];for(let page=1;page<=Math.ceil(n/100);page++){const r=await c.HKELE_STATIC_API.request(`/families?scope=core98&sort=overall&page_size=100&page=${page}`);assert.equal(r.total_items,n);keys.push(...r.families.map(f=>f.baseword_key));}assert.equal(keys.length,n);assert.deepEqual([...new Set(keys)].sort(),Object.keys(c.HKELE_COVERAGE_98.members[view]).sort());for(const sort of ['hk','az']){const r=await c.HKELE_STATIC_API.request(`/families?scope=core98&sort=${sort}&page_size=100&page=2`);assert.equal(r.families.length,100);assert.equal(r.total_items,n);assert.ok(r.families.every(f=>c.HKELE_COVERAGE_LISTS.inFamily(f,'98')));}}
});
test('98% counts exact qualified spellings, keeps repeated uses and unmatched denominator, and retains familiar I',async()=>{
 const c=setup(),text='I saw the guru. The ablest student saw the guru. xyzzy';const occurrences=Array.from(text.matchAll(/[A-Za-z]+/g),(m,i)=>({occurrence_id:String(i),surface:m[0],normalized_token:m[0].toLowerCase(),start_offset:m.index,end_offset:m.index+m[0].length,occurrence_order:i,token_status:'SUPPORTED_TOKEN'}));
 for(const view of ['all','familiar']){c.HKELE_WORD_VIEW.set(view);const r=await c.HKELE_STATIC_API.request('/occurrences/resolve',{body:JSON.stringify({source:text,occurrences})});const values=['90','95','98'].map(t=>c.HKELE_COVERAGE_LISTS.summarize(r.occurrences,t));assert.ok(values[0].included<=values[1].included&&values[1].included<=values[2].included);assert.ok(values.every(v=>v.total===occurrences.length&&Number.isFinite(v.percent)));assert.ok(c.HKELE_COVERAGE_LISTS.occurrenceInList(r.occurrences[0],'98'));const ablest=r.occurrences.find(v=>v.surface==='ablest');assert.equal(c.HKELE_COVERAGE_LISTS.occurrenceInList(ablest,'98'),view==='all');const repeated=r.occurrences.filter(v=>v.surface==='guru');assert.equal(c.HKELE_COVERAGE_LISTS.summarize(repeated,'98').included,view==='familiar'?2:0);}
});
test('98% local AI scope filters before limits and never falls back to 90%',async()=>{
 const c=setup();assert.equal(c.HKELE_AI_FILTER_CONTRACT.teacherScope('root act','core98',{requestedScope:null}),'core98');assert.equal(c.HKELE_AI_FILTER_CONTRACT.teacherScope('98% words','full',{requestedScope:'core98'}),'core98');const filters={scope:'full',overallRankMin:2768,sort:'overall',limit:3};const r=await c.HKELE_STATIC_API.request('/families?scope=core98&ai_filters='+encodeURIComponent(JSON.stringify(filters)));assert.equal(r.families.length,3);assert.ok(r.families.every(f=>f.overall_frequency_order>2767&&c.HKELE_COVERAGE_LISTS.inFamily(f,'98')));
});

test('family badges reflect every registered membership in either word view', async () => {
 const c=setup();
 for(const view of ['all','familiar']){
   c.HKELE_WORD_VIEW.set(view);
   const api=c.HKELE_STATIC_API, memberships=family=>Array.from(c.HKELE_COVERAGE_LISTS.familyMemberships(family));
   const {family}=await api.request('/families/stress');
   assert.deepEqual(memberships(family),['90','95','98']);
   const at=async rank=>(await api.request(`/families?scope=core98&sort=overall&page_size=100&page=${Math.ceil(rank / 100)}`)).families.find(row=>row.overall_frequency_order===rank);
   const counts=c.HKELE_WORD_VIEW.counts();
   assert.deepEqual(memberships(await at(counts['90']+1)),['95','98']);
   assert.deepEqual(memberships(await at(counts['95']+1)),['98']);
   assert.deepEqual(memberships({baseword_key:'missing',overall_frequency_order:null}),[]);
 }
});
