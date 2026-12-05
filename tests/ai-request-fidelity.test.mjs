import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const {guard}=require('../ai_request_guard.js');
const {teacherScope}=require('../ai_filter_contract.js');
const ready=(extra={},warnings=[])=>({status:'ready',summary:'Requested words',requestedScope:null,filters:{scope:'full',limit:25,sort:'overall',...extra},clarifyingQuestion:null,warnings});
test('Explicit list intent overrides incidental or negated percentages',()=>{
 for(const pct of [90,95,98])assert.equal(teacherScope(`all entries, not just ${pct}%`,'core98',{requestedScope:'full'}),'full');
 assert.equal(teacherScope('９８％ list','full'),'core98');
 assert.equal(teacherScope('root act','core98',{requestedScope:null}),'core98');
});
test('Ready responses cannot acknowledge silently omitted constraints',()=>{
 for(const warning of ['B2 levels are not supported; searching by root act only.','Subject AND cannot be applied.','不支持 B2，按词根搜索。']){
  const checked=guard('B2 words with root act',ready({root:'act'},[warning]));
  assert.equal(checked.status,'unsupported');assert.equal(checked.filters,null);
 }
 assert.equal(guard('B2 words with root act',ready({root:'act'})).status,'unsupported');
 for(const pct of [90,95,98])assert.equal(guard(`root act outside the ${pct}% list`,ready({root:'act'})).filters,null);
 const unrestricted=ready({root:'act'});assert.equal(guard('full database, do not restrict to 98%',unrestricted),unrestricted);
 assert.equal(guard('words listed in BOTH MSVL Science AND Health',ready({msvlSubjects:['Science','Health']})).status,'unsupported');
 const valid=ready({msvlSubjects:['Science','Health']});assert.equal(guard('MSVL Science or Health',valid),valid);
});
test('Retired textbook-stage requests cannot silently become partial searches',()=>{
 for(const stage of ['P1','P2','P3','P4','P5','P6','S1','S2','S3','S4','S5','S6'])for(const op of ['by','in','before','after']){
  const result=guard(`words with root act first seen ${op} ${stage}`,ready({root:'act',earliestObservedTo:stage}));
  assert.equal(result.status,'unsupported');assert.equal(result.filters,null);
 }
 assert.equal(guard('words with root act',ready({root:'act'})).status,'ready');
 assert.equal(guard('US Grade 3 words',ready({externalLevel:'Grade 3'})).status,'ready');
});

test('The guard preserves non-ready results and valid semantic qualifications',()=>{
 const result={status:'unsupported',filters:null};assert.equal(guard('something unsupported',result),result);
 const topic=ready({semanticQuery:'music',candidateWords:['music']},['Suggestions are not exhaustive.']);assert.equal(guard('music words',topic),topic);
});
test('Web and APP use byte-identical request guards',()=>{
 assert.equal(readFileSync(new URL('../ai_request_guard.js',import.meta.url),'utf8'),readFileSync(new URL('../../../hkele_app_requirements_audit_20261204_v1/app-work/src/services/ai_request_guard.js',import.meta.url),'utf8'));
});
