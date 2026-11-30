import test from 'node:test';
import assert from 'node:assert/strict';
import policy from '../reader_highlight_policy.js';

test('reader defaults colour HK ranks and mark sight words',()=>{
  const input={rank:99,cpb:true,inList:true};
  assert.equal(policy.marks(policy.defaults,input).rank?.value,'rank1');
  assert.deepEqual(policy.marks(policy.plain,input),{rank:null,list:false,cpb:false});
  assert.equal(policy.marks(policy.defaults,input).cpb,true);
  assert.equal(policy.marks(policy.defaults,input).list,false);
});

test('rank backgrounds, list marks and sight-word marks remain independent',()=>{
  const settings={rank:'rank1',list:'90',cpb:true};
  const marks=policy.marks(settings,{rank:1000,cpb:true,inList:true});
  assert.equal(marks.rank?.value,'rank1');
  assert.equal(marks.list,true);
  assert.equal(marks.cpb,true);
  assert.equal(policy.marks(settings,{rank:1001,inList:true}).rank,null);
  assert.equal(policy.marks(policy.defaults,{rank:29888}).rank,null);
  assert.equal(policy.listForCoverage('90','98'),'90');
  assert.equal(policy.listForCoverage('outside','98'),'98');
  assert.equal(policy.marks({...settings,list:'outside'},{rank:1000,inList:false}).list,true);
});

test('class-year marking includes the selected year and only recorded textbook years',()=>{
  const settings={...policy.defaults,classYear:'S1'};
  for(const firstSeen of ['P6',null,'','—','Grade 7','S7']){
    assert.equal(policy.marks(settings,{firstSeen,inList:true,awl:true}).list,false,firstSeen);
  }
  for(const firstSeen of ['S1','S2','S6']){
    const marks=policy.marks(settings,{firstSeen,rank:99,cpb:true});
    assert.equal(marks.list,true,firstSeen);
    assert.equal(marks.rank?.value,'rank1');
    assert.equal(marks.cpb,true);
  }
  assert.equal(policy.markLabel(settings,'90'),'First seen in S1 or later');
  assert.equal(policy.classYearAction('S1',false),'Highlight words first seen in S1 or later');
  assert.equal(policy.classYears[7].label,'Secondary 1 (S1 / Form 1)');
  assert.equal(policy.marks({...settings,classYear:'P3'},{firstSeen:'P3'}).list,true);
});
