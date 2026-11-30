import test from 'node:test';
import assert from 'node:assert/strict';
import '../text_word_panel.js';
import '../onboarding_contract.js';
const panel=globalThis.HKELE_TEXT_WORD_PANEL;
const guide=globalThis.HKELE_ONBOARDING_CONTRACT;

test('spacing preference retains selected words, notes and highlight settings',()=>{
  const values=new Map([['hkele-web-lessons-v1','saved notes'],['hkele.web.reader-display.v1','{"hk":true,"common":true}']]);
  const storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
  assert.equal(panel.readSpacing(storage),'standard');
  assert.equal(panel.rememberSpacing(storage,'compact'),'compact');
  assert.equal(panel.readSpacing(storage),'compact');
  assert.equal(values.get('hkele-web-lessons-v1'),'saved notes');
  assert.equal(values.get('hkele.web.reader-display.v1'),'{"hk":true,"common":true}');
  assert.equal(panel.rememberSpacing(storage,'unexpected'),'standard');
  assert.equal(values.size,3);
});
test('denied or invalid spacing storage still leaves a usable standard view',()=>{
  const denied={getItem(){throw Error('denied');},setItem(){throw Error('denied');}};
  assert.equal(panel.readSpacing(denied),'standard');
  assert.equal(panel.rememberSpacing(denied,'compact'),'compact');
  assert.equal(panel.readSpacing({getItem:()=>'{broken'}),'standard');
});
test('a refreshed panel keeps the exact occurrence but uses its new range-specific owner',()=>{
  const old={occurrence_id:'a',surface:'stress',owners:[{baseword_key:'old'}]};
  const repeated={occurrence_id:'b',surface:'stress',owners:[{baseword_key:'second'}]};
  const updated={...old,status:'UNMATCHED',owners:[]};
  assert.equal(panel.retainedOccurrence([repeated,updated],old),updated);
  assert.equal(panel.retainedOccurrence([repeated],old),null);
  assert.equal(panel.retainedOccurrence([{...old,surface:'other'}],old),null);
  assert.equal(panel.retainedOccurrence([updated],null),null);
});
test('the guide advances inside the reading workspace and returns to exploration when the panel closes',()=>{
  const context={view:'check',hasCheckedText:true,inlineWordFromText:true};
  assert.equal(guide.advance('explore',context),'choose');
  assert.equal(guide.advance('choose',{...context,inlineWordFromText:false}),'explore');
  assert.equal(guide.advance('choose',{view:'check',hasCheckedText:false,inlineWordFromText:false}),'check');
});

import '../text_workspace.js';
test('side-card snippets distinguish repeated uses while full context stays unchanged',()=>{
  const text='The ablest student felt stressed. Some students felt stressed before the test.';
  const first={surface:'stressed',start_offset:24,end_offset:32};
  const second={surface:'stressed',start_offset:text.lastIndexOf('stressed'),end_offset:text.lastIndexOf('stressed')+8};
  const reader=globalThis.HKELE_TEXT_WORKSPACE;
  const a=reader.inlineExcerpt(text,first),b=reader.inlineExcerpt(text,second);
  assert.equal(a.before+a.word+a.after,'The ablest student felt stressed.');
  assert.equal(b.before+b.word+b.after,'Some students felt stressed before the test.');
  assert.equal(reader.occurrenceExcerpt(text,first).after.includes('Some students'),true);
});
