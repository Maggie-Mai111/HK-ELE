import test from 'node:test';
import assert from 'node:assert/strict';
import policy from '../reader_highlight_policy.js';

test('word-list underlines and year boxes coexist and use independent evidence',()=>{
 const settings={...policy.layerDefaults,list:'95',yearSource:'hk',hkYear:'P5'};
 const both=policy.layerMarks(settings,{rank:933,inList:true,cpb:false,firstSeen:'P5'});
 assert.equal(both.rank.value,'rank1');assert.equal(both.list,true);assert.equal(both.year,true);
 assert.deepEqual(policy.layerMarks({...settings,rank:'off'},{inList:false,firstSeen:'P5'}),{rank:null,list:false,year:true});
 assert.equal(policy.layerMarks(settings,{inList:true,firstSeen:'P6'}).year,false);
 assert.equal(policy.layerMarks({...settings,yearMatch:'later'},{inList:true,firstSeen:'P6'}).year,true);
});
test('CPB100 is the default single list and replacing it does not keep sight-word underlines',()=>{
 assert.equal(policy.layerMarks(policy.layerDefaults,{cpb:true,inList:false}).list,true);
 assert.equal(policy.layerMarks({...policy.layerDefaults,list:'awl'},{cpb:true,awl:0}).list,false);
 assert.equal(policy.layerMarks({...policy.layerDefaults,list:'msvl'},{cpb:false,msvl:'Health'}).list,true);
 assert.deepEqual(policy.layerMarks(policy.layerPlain,{rank:1,cpb:true,firstSeen:'P5',usGrade:'Grade 3'}),{rank:null,list:false,year:false});
});
test('only the chosen year source is matched and missing US references remain unmatched',()=>{
 const settings={...policy.layerDefaults,yearSource:'us',usGrade:'3',hkYear:'P5'};
 assert.equal(policy.layerMarks(settings,{firstSeen:'P5',usGrade:null}).year,false);
 assert.equal(policy.layerMarks(settings,{firstSeen:'P2',usGrade:'Grades 2–3'}).year,true);
 assert.equal(policy.layerMarks({...settings,yearSource:'none'},{firstSeen:'P5',usGrade:'Grade 3'}).year,false);
});

test('US only and or later use inclusive grade ranges without changing other layers',()=>{
 const ranges=[['Kindergarten',0,0],['Kindergarten–Grade 1',0,1],['Grade 3',3,3],['Grades 2–3',2,3],['Grades 3–4',3,4],['Grades 4–5',4,5],['Grade 12–College',12,12]];
 for(let grade=0;grade<=12;grade++)for(const [label,start,end] of ranges){
  assert.equal(policy.includesUsGrade(label,String(grade),'only'),grade>=start&&grade<=end);
  assert.equal(policy.includesUsGrade(label,String(grade),'later'),grade<=end);
 }
 for(const label of [null,'','—','P3','Grades 5–2','Grade 30'])assert.equal(policy.includesUsGrade(label,'3','later'),false);
 for(const grade of ['',null,'-1','13','x'])assert.equal(policy.includesUsGrade('Grade 12–College',grade,'later'),false);
 const s={...policy.layerDefaults,list:'95',yearSource:'us',usGrade:'3',yearMatch:'only'};
 const facts={rank:100,inList:true,cpb:true,usGrade:'Grades 4–5'};
 const only=policy.layerMarks(s,facts),later=policy.layerMarks({...s,yearMatch:'later'},facts);
 assert.equal(only.year,false);assert.equal(later.year,true);assert.equal(only.rank,later.rank);assert.equal(only.list,later.list);
 assert.equal(policy.layerYearLabel({...s,yearMatch:'later'}),'US grade reference: Grade 3 or later');
 assert.equal(policy.layerYearLabel(s),'US grade reference: Grade 3 only');
});
