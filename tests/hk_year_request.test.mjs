import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {interpret}=require('../hk_year_request.js');
const contract=require('../ai_filter_contract.js');
require('../ai_form_filter.js');
test('complete textbook requests distinguish inclusive, exclusive and exact bounds for all twelve years',()=>{
  const years=contract.GRADES;
  for(const [i,year] of years.entries()){
    for(const [operator,lo,hi] of [['in',i,i],['by',0,i],['before',0,i-1],['after',i+1,11],['from',i,11]]){
      const result=interpret(`words first observed ${operator} ${year}`);
      if(lo>11||hi<0){assert.equal(result,null);continue;}
      const validated=contract.validateResult(result);
      for(const [n,stage] of years.entries())assert.equal(globalThis.HKELE_AI_WORD_FILTER.matches({first_seen_hk_textbooks:stage},validated.filters,new Set()),n>=lo&&n<=hi);
      assert.equal(globalThis.HKELE_AI_WORD_FILTER.matches({first_seen_hk_textbooks:null},validated.filters,new Set()),false);
    }
  }
});
test('normalizes HK year names and preserves the current list choice',()=>{
  for(const year of ['S5','s 5','Form 5','F.5','Secondary 5']){
    const r=interpret(`Please find words first seen in HK English textbooks by ${year}.`);
    assert.equal(r.filters.earliestObservedTo,'S5');assert.equal(r.requestedScope,null);
  }
  assert.equal(interpret('words in textbooks by P2').filters.earliestObservedTo,'P2');
  assert.deepEqual(interpret('word forms first recorded from P6 to S5').filters,{scope:'full',limit:25,sort:'overall',earliestObservedFrom:'P6',earliestObservedTo:'S5'});
  assert.equal(interpret('words first seen in S5 or later').filters.earliestObservedFrom,'S5');
});
test('never drops extra conditions, invents a year or confuses US grades and class suitability',()=>{
  for(const q of ['words first observed by S7','words for my S5 class','words first seen by Grade 11','words first observed by S5 with root act','words first seen by S5 sorted by HK rank','words first seen in S5 except external','words first seen after S6','words first seen before P1','words first seen from S5 to S1','words first seen by S5 or later','find 50 words first seen in S5','words in chemistry textbooks by S5','words in textbooks in S5'])assert.equal(interpret(q),null,q);
});
