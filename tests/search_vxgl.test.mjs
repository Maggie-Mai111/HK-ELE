import { CURRENT_RELEASE_VERSION } from "./current-release.mjs";
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import test from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
test('selected-word annotations agree with actual form records instead of inheriting family summaries',async()=>{
 const app=readFileSync(join(root,'app.js'),'utf8'),context=vm.createContext({HKELE_STATIC_API:webApi().api});
 vm.runInContext(readFileSync(join(root,'evidence_tokens.js'),'utf8'),context);
 vm.runInContext(app.slice(app.indexOf('  const {badge, chips,'),app.indexOf('  const teacherBandLabel')),context);
 const detail=await webApi().api.request('/families/stress');
 const stressed=detail.forms.find(x=>x.form==='stressed'),stressors=detail.forms.find(x=>x.form==='stressors');
 assert.notEqual(stressed.msvl,detail.family.msvl);
 const stressedBadges=context.wordFormBadges(stressed);
 assert.match(stressedBadges.msvl, /token-health/);
 assert.doesNotMatch(stressedBadges.msvl, /token-science/);
 assert.equal(context.wordFormBadges(stressors).awl,'—');
 assert.match(context.wordFormBadges(stressors).suffix, /<strong>or<[/]strong>/);
 assert.equal(context.wordFormBadges(null).msvl,'—');
 assert.equal(context.wordFormBadges({...stressors,phase1c_evidence_withheld_fields:'suffix'}).suffix,'—');
 assert.equal(context.wordFormBadges({...stressed,root_meaning_alignment_status:'AMBIGUOUS'}).meaning,'—');
});
function webApi({lineEndings, corruptIntegrity = false, corruptShard = false} = {}) {
  let failPath = '';
  const context = vm.createContext({window: {}, location: {href: 'https://fixture.invalid/'},
    URL, crypto:globalThis.crypto, TextDecoder, TextEncoder, Blob, Response, DecompressionStream,
    fetch: async path => {
      path=String(path).split("?")[0];
      if (path === failPath) { failPath = ''; return new Response('unavailable', {status: 503}); }
      let bytes = readFileSync(join(root, path));
      if (path.endsWith('/integrity.json')) {
        let text = bytes.toString('utf8').replace(/\r\n/g, '\n');
        if (corruptIntegrity) text = text.replace(CURRENT_RELEASE_VERSION, '2026-10-20-a-main-vX');
        if (lineEndings === 'crlf') text = text.replace(/\n/g, '\r\n');
        bytes = Buffer.from(text);
      } else if (corruptShard && path.endsWith('/manifest.json.gz')) {
        bytes = Buffer.from(bytes); bytes[bytes.length - 1] ^= 1;
      }
      return new Response(new Uint8Array(bytes));
    }});
  vm.runInContext(readFileSync(join(root, 'static_api.js'), 'utf8'), context);
  return {api: context.window.HKELE_STATIC_API, fail: path => { failPath = path; }};
}

test('word-form subject filters use the exact form, including negative and absent records', async () => {
  const source=readFileSync(join(root,'app.js'),'utf8');
  const ctx=vm.createContext({
    blank:value=>value===null||value===undefined||value==='',
    normalized:value=>String(value||'').normalize('NFKC').trim().toLowerCase(),
  });
  vm.runInContext(readFileSync(join(root,'evidence_tokens.js'),'utf8'),ctx);
  vm.runInContext('const MSVL_ORDER = HKELE_EVIDENCE_TOKENS.subjectLabels;',ctx);
  for (const [start,end] of [
    ['  const {badge, chips,', '  const teacherBandLabel'],
    ['  function academicTags(', '  let detailRequest'],
  ]) vm.runInContext(source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start))),ctx);
  const {family,forms}=await webApi().api.request('/families/stress');
  const stressed=forms.find(form=>form.form==='stressed'),stressors=forms.find(form=>form.form==='stressors');
  assert.equal(ctx.selectedAcademicMatches(stressed,family,new Set(['Science'])),false);
  assert.equal(ctx.selectedAcademicMatches(stressed,family,new Set(['Health'])),true);
  assert.equal(ctx.selectedAcademicMatches(stressors,family,new Set(['AWL'])),false);
  assert.equal(ctx.selectedAcademicMatches(null,family,new Set(['No record'])),true);

});

test('Web defaults to the full database and recovers failed manifest and letter loads', async () => {
  const {api, fail} = webApi();
  fail(`data/releases/${CURRENT_RELEASE_VERSION}/manifest.json.gz`);
  await assert.rejects(api.request('/families'), /503/);
  const page = await api.request('/families');
  assert.equal(page.scope, 'full');
  assert.equal(page.available_items, 167784);
  fail(`data/releases/${CURRENT_RELEASE_VERSION}/search/n.json.gz`);
  await assert.rejects(api.request('/search?q=NASA'), /503/);
  assert.equal((await api.request('/search?q=NASA')).status, 'RESOLVED');
});

test('Web uses registered grades and does not display raw VXGL decimals or ranges', () => {
  const {api} = webApi();
  assert.equal(api.teacherRecord({external_level_reference: '5.825',
    external_level_reference_teacher_display: 'Grades 5–6'}).external_level_reference, 'Grades 5–6');
  assert.equal(api.teacherRecord({external_level_reference_display: '0.1851851852–10.20383956',
    external_level_reference_teacher_display: 'Kindergarten–Grade 1',
    browse_external_level_reference: '0.1851851852–10.20383956'}).browse_external_level_reference, 'Kindergarten–Grade 1');
  assert.equal(api.teacherRecord({external_level_reference: '5.825'}).external_level_reference, null);
});

test('Web loads the same pinned database after Git converts CRLF text to LF', async () => {
  for (const lineEndings of ['lf', 'crlf']) {
    const {api} = webApi({lineEndings});
    assert.equal((await api.request('/families?scope=full')).available_items, 167784);
    assert.equal((await api.request('/families?scope=core')).available_items, 1625);
    assert.equal((await api.request('/search?q=reusable')).owners[0].baseword_key, 'use');
  }
});

test('line-ending normalization still rejects changed manifest contents and changed binary shards', async () => {
  await assert.rejects(webApi({lineEndings:'lf', corruptIntegrity:true}).api.manifest(), /reload/);
  await assert.rejects(webApi({lineEndings:'lf', corruptShard:true}).api.manifest(), /changed/);
});

test('Web matches the displayed form rather than the family grade union or its minimum', async () => {
  const {api} = webApi();
  const {family, forms} = await api.request('/families/stress');
  assert.equal(family.external_level_reference_display, 'Grades 6–7');
  for (const [word, expected] of [['stress', 'Grades 6–7'], ['DESTRESS', 'Grades 10–11'],
    ['beinghood', null], ['unregistered-form', null]]) {
    const row = api.displayedWordEvidence(family, forms, word);
    assert.equal(row.browse_external_level_reference, expected, word);
    assert.equal(row.external_level_reference_display, family.external_level_reference_display);
  }
});

test('every browse row can use exact spelling evidence instead of a family aggregate', async () => {
  const {api} = webApi();
  const {families} = await api.request('/families?scope=full&sort=overall&page_size=25');
  for (const key of ['the', 'be', 'to', 'in']) {
    const oldRow = families.find(family => family.baseword_key === key);
    const {forms} = await api.request('/families/' + key);
    assert.ok(oldRow.browse_root || oldRow.browse_prefix || oldRow.browse_suffix);
    const row = api.displayedWordEvidence(oldRow, forms);
    for (const field of ['browse_root', 'browse_root_meaning', 'browse_prefix', 'browse_suffix'])
      assert.equal(row[field], null, `${key} ${field}`);
    assert.equal(row.browse_first_seen_hk_textbooks, forms.find(form => form.form === key)?.first_seen_hk_textbooks);
  }
  const {family, forms} = await api.request('/families/stress');
  const stressed = api.displayedWordEvidence(family, forms, 'stressed');
  assert.equal(stressed.browse_root, 'string / strict');
  assert.equal(stressed.browse_root_meaning, 'tight, upright, stiff');
  assert.equal(stressed.browse_first_seen_hk_textbooks, 'P5');
  assert.equal(stressed.browse_external_level_reference, 'Grade 6');
  assert.equal(stressed.browse_awl, 1);
  const missing = api.displayedWordEvidence({...family, textbook_first_seen_level:'P1', awl:1, msvl:'Health'}, forms, 'no such spelling');
  for (const field of ['browse_first_seen_hk_textbooks','browse_awl','browse_msvl','browse_root'])
    assert.equal(missing[field], null);
  const variants = (await api.request('/families/met')).forms;
  assert.equal(api.wordParts(api.exactDisplayedForm(variants, 'MET')).root, null);
  assert.equal(api.wordParts(api.exactDisplayedForm(variants, 'met')).root, 'met / meta');
});
