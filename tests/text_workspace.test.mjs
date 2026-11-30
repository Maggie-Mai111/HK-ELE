import assert from "node:assert/strict";
import test from "node:test";
import "../text_workspace.js";
import "../lesson_contract.js";
const reader=globalThis.HKELE_TEXT_WORKSPACE;

test("reader retains punctuation and unmatched words without assigning a family",()=>{
  const text="cell, classroom.\ncell";
  const items=[{surface:"cell",start_offset:0,end_offset:4,status:"RESOLVED"},
    {surface:"classroom",start_offset:6,end_offset:15,status:"UNMATCHED"},
    {surface:"cell",start_offset:17,end_offset:21,status:"RESOLVED"}];
  const parts=reader.segments(text,items);
  assert.equal(parts.map(part=>part.text).join(""),text);
  assert.equal(parts.find(part=>part.item?.status==="UNMATCHED").text,"classroom");
  assert.equal(parts.find(part=>part.item?.status==="UNMATCHED").item.owners,undefined);
  assert.equal(reader.segments(text,[{surface:"wrong",start_offset:0,end_offset:4}]).filter(part=>part.item).length,0);
});
test("list count distinguishes selected words from family rows",()=>{
  assert.equal(globalThis.HKELE_LESSON.wordCount([{selected_forms:["reuse","reusable"]},{selected_forms:["plastic"]}]),3);
});

test("occurrence lookup uses the whole text and keeps distinct uses and their order",()=>{
  const first={surface:"Stress",owners:[{baseword_key:"one"}],context:"first"};
  const other={surface:"stressed",context:"different spelling"};
  const last={surface:"stress",owners:[{baseword_key:"two"}],context:"last"};
  assert.deepEqual(reader.wordOccurrences([first,other,last],"stress"),[first,last]);
  assert.equal(reader.wordOccurrences([first,other,last],"stress")[1],last);
  assert.deepEqual(reader.wordOccurrences([first,other,last],"absent"),[]);
});


test("occurrence excerpts use verified offsets in the teacher's original text",()=>{
  const text="Students discussed stress. A stressful lesson caused stress.";
  const item={surface:"stress",start_offset:19,end_offset:25};
  const excerpt=reader.occurrenceExcerpt(text,item);
  assert.equal(excerpt.word,"stress");
  assert.equal(excerpt.before+excerpt.word+excerpt.after,text);
  assert.deepEqual(reader.occurrenceExcerpt(text,{...item,surface:"wrong"}),{before:"",word:"wrong",after:""});
});
