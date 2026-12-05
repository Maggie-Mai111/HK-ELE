import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const p=createRequire(import.meta.url)('../reader_highlight_policy.js');
test('Multiple layers and list overlaps retain every matching membership',()=>{
 const s={ranks:['rank1','rank3'],lists:['cpb','awl','90','95','98','outside:95'],grades:['2','3','5']};
 const facts={rank:75,cpb:true,awl:1,usGrade:'Grades 2–3',membership:{90:true,95:true,98:true}};
 const m=p.multiMarks(s,facts);
 assert.equal(m.rank.value,'rank1');assert.equal(m.year,true);
 assert.deepEqual(m.lists.map(x=>x.value),['cpb','90','95','98','awl']);
 assert.equal(p.multiMarks({...s,grades:['5']},facts).year,false);
 assert.equal(p.multiMarks(s,{...facts,rank:1800}).rank,null);
 assert.ok(p.multiMarks(s,{...facts,membership:{}}).lists.some(x=>x.value==='outside:95'));
 assert.equal(p.multiMarks(s,{...facts,usGrade:null}).year,false);
 assert.deepEqual(p.multiMarks(p.multiPlain,facts),{rank:null,lists:[],year:false});
});
test('All supported grade ranges match their selected members, and missing records never match',()=>{
 for(let lo=1;lo<=12;lo++)for(let hi=lo;hi<=12;hi++)for(let g=0;g<=12;g++){
  assert.equal(p.multiMarks({ranks:[],lists:[],grades:[String(g)]},{usGrade:`Grades ${lo}–${hi}`}).year,g>=lo&&g<=hi);
 }
 for(const record of ['',null,'No record','Grades 4–2','Grade 13'])assert.equal(p.multiMarks({ranks:[],lists:[],grades:['0','3','12']},{usGrade:record}).year,false);
 assert.equal(p.multiMarks({ranks:[],lists:[],grades:['12']},{usGrade:'Grade 12–College'}).year,true);
 assert.equal(p.multiMarks({ranks:[],lists:[],grades:['0']},{usGrade:'Kindergarten–Grade 1'}).year,true);
});
