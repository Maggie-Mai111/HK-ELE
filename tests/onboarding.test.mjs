import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url),sandbox={};sandbox.globalThis=sandbox;
vm.runInNewContext(readFileSync(new URL('onboarding_contract.js',root),'utf8'),sandbox);
const guide=sandbox.HKELE_ONBOARDING_CONTRACT;
const fresh=()=>({ready:true,view:'browse',hasSavedWords:false,hasSelectedWords:false,hasDraft:false,hasCheckedText:false});
const memory=initial=>{const values=new Map(Object.entries(initial||{}));return {values,getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};};

test('first consent can open the illustrated guide before the database is ready',()=>{
 const choice=guide.storageState(memory());
 for (const view of ['home','browse','check']) {
  assert.equal(guide.openAfterConsent({...fresh(),view,ready:false},choice),true);
 }
 for(const patch of [{hasLookupInput:true},{hasSavedWords:true},{hasDraft:true},{hasPreviousText:true},{hasCheckedText:true}]) {
  assert.equal(guide.openAfterConsent({...fresh(),...patch},choice),false);
 }
 assert.equal(guide.openAfterConsent(null,choice),false);
});
test('dismissed guides and existing users can replay without reopening automatically',()=>{
 const storage=memory(),choice=guide.storageState(storage);choice.remember();
 assert.equal(guide.openAfterConsent(fresh(),choice),false);
 assert.equal(guide.openAfterConsent(fresh(),guide.storageState(storage)),false);
 const returning=guide.storageState(memory({'hkele.web.local-preview.privacy.v1':'existing consent'}));
 assert.equal(guide.openAfterConsent(fresh(),returning),false);
 assert.equal(guide.start(fresh()).useExample,true);
});
test('example planning preserves teacher input and an already checked passage',()=>{
 assert.equal(guide.start(fresh()).useExample,true);
 for(const patch of [{hasDraft:true},{hasCheckedText:true},{hasPreviousText:true},{hasDraft:true,hasCheckedText:true}])assert.equal(guide.start({...fresh(),...patch}).useExample,false);
 assert.equal(guide.start({...fresh(),hasCheckedText:true}).step,'explore');
 assert.equal(guide.start({...fresh(),hasDraft:true}).step,'check');
});
test('practice ends at the word card without guiding teachers to saved words',()=>{
 assert.equal(guide.advance({...fresh(),view:'check',hasCheckedText:false}),'check');
 assert.equal(guide.advance({...fresh(),view:'check',hasCheckedText:true}),'explore');
 assert.equal(guide.advance({...fresh(),view:'check',hasCheckedText:true,inlineWordFromText:true}),null);
 assert.equal(guide.advance({...fresh(),view:'list',hasSelectedWords:true}),null);
 assert.equal(guide.lookupStage({...fresh(),view:'browse',lookupReady:true}),'lookup-results');
 assert.equal(guide.lookupStage({...fresh(),view:'word'}),null);
 assert.equal(guide.lookupStage({...fresh(),view:'list'}),null);
});
test('remembering the welcome guide writes only its own flag and retains consent, selected forms and notes',()=>{
 const original={'hkele-web-lessons-v1':'{"selected_forms":["stresslessness"],"notes":"keep me"}','hkele.web.local-preview.privacy.v1':'existing consent'};
 const storage=memory(original);guide.storageState(storage).remember();
 for(const [key,value] of Object.entries(original))assert.equal(storage.getItem(key),value);
 assert.equal(storage.values.size,3);assert.equal(storage.getItem(guide.KEY),'seen');
});
test('denied browser storage leaves replay usable and remembers dismissal for this page',()=>{
 const choice=guide.storageState({getItem(){throw Error('denied');},setItem(){throw Error('denied');}});
 assert.doesNotThrow(()=>choice.remember());assert.equal(choice.seen(),true);
 assert.equal(guide.start(fresh()).useExample,true);
});
