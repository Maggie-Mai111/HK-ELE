import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const context={};vm.runInNewContext(readFileSync(new URL('../word_family_results.js',import.meta.url),'utf8'),context);
const api=context.HKELE_WORD_FAMILY_RESULTS;
const owner=(key,classes=['ACCEPTED_RECORDED_FORM'])=>({baseword_key:key,match_classes:classes,matched_form_evidence:{form_key:key+'-form'}});
const detail=(key,word,lookup)=>({family:{baseword_key:key,display_family:key},forms:[{form_key:key+'-form',form:word,lookup_only:lookup}]});
test('full form flags identify see/cee even when the compact search evidence omits them',()=>{
 assert.equal(api.classifySearchGroup(owner('cee'),detail('cee','see',1),'see').otherUse,true);
 assert.equal(api.classifySearchGroup(owner('see'),detail('see','see',0),'see').otherUse,false);
});
test('all alternatives remain accessible and duplicate primary families are not demoted',()=>{
 const choices=api.searchCandidates({owners:[owner('see')],alternatives:[owner('see'),owner('cee'),{...owner('blocked'),blocked:true}]});
 assert.equal(choices.length,2);assert.equal(choices[0].searchAlternative,false);assert.equal(choices[1].searchAlternative,true);
 assert.equal(api.classifySearchGroup(choices[1],detail('cee','see',0),'see').otherUse,true);
});
test('recorded other meanings stay accessible while all ordinary primary candidates are retained',()=>{
 assert.equal(api.classifySearchGroup(owner('saw'),detail('saw','saw',1),'saw').otherUse,true);
 assert.equal(api.classifySearchGroup(owner('see'),detail('see','saw',0),'saw').otherUse,false);
 assert.equal(api.classifySearchGroup(owner('do'),detail('do','does',0),'does').otherUse,false);
 assert.equal(api.classifySearchGroup(owner('doe'),detail('doe','does',0),'does').otherUse,false);
});
test('a conditional spelling stays an other use even if it is the only result',()=>{
 assert.equal(api.classifySearchGroup(owner('rare',['CONDITIONAL_LOOKUP_ONLY']),detail('rare','rarish',1),'rarish').otherUse,true);
});
test('missing records and a low rank cannot alone turn a normal form into an other use',()=>{
 assert.equal(api.classifySearchGroup(owner('theatre'),detail('theatre','theater',0),'theater').otherUse,false);
 assert.equal(api.classifySearchGroup(owner('unknown'),{family:{display_family:'unknown'},forms:[]},'unknown').otherUse,false);
});
