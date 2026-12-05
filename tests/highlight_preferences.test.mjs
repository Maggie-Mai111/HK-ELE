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
  assert.equal(policy.markLabel(settings,'90'),'First seen in HK English textbooks: S1 or later');
  assert.equal(policy.classYearAction('S1',false),'Highlight words first seen in S1 or later');
  assert.equal(policy.classYears[7].label,'Secondary 1 (S1 / Form 1)');
  assert.equal(policy.marks({...settings,classYear:'P3'},{firstSeen:'P3'}).list,true);
});

test('exact HK years exclude later years and missing or invalid records',()=>{
 const settings={...policy.defaults,classYear:'P4',yearMatch:'only'};
 assert.equal(policy.marks(settings,{firstSeen:'P4'}).list,true);
 for(const firstSeen of ['P3','P5','S1','',null,'P40']) assert.equal(policy.marks(settings,{firstSeen}).list,false);
 assert.equal(policy.markLabel(settings,'95'),'First seen in HK English textbooks: P4 only');
 assert.equal(policy.marks({...settings,yearMatch:'later'},{firstSeen:'P5'}).list,true);
});

test('US grade membership includes overlapping ranges without turning absent evidence into matches',()=>{
 for(const record of ['Grade 3','Grades 2–3','Grades 3–4','Grades 1–5']) assert.equal(policy.includesUsGrade(record,'3'),true,record);
 for(const record of ['Grade 2','Grades 4–5','',null,'—','P3','Grade 30','Grades 4–2']) assert.equal(policy.includesUsGrade(record,'3'),false,record);
 assert.equal(policy.includesUsGrade('Kindergarten–Grade 1','0'),true);
 assert.equal(policy.includesUsGrade('Kindergarten–Grade 1','1'),true);
 assert.equal(policy.includesUsGrade('Kindergarten–Grade 1','2'),false);
 assert.equal(policy.includesUsGrade('Grade 3',''),false);
 const marks=policy.marks({...policy.defaults,usGrade:'3'},{usGrade:'Grades 2–3',firstSeen:'P6',rank:50,cpb:true});
 assert.deepEqual({rank:marks.rank?.value,list:marks.list,cpb:marks.cpb},{rank:'rank1',list:true,cpb:true});
});
