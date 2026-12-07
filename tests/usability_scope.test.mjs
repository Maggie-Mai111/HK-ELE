import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const read=name=>readFileSync(new URL('../'+name,import.meta.url));
function context(){const p=vm.createContext({URL,crypto:globalThis.crypto,TextEncoder,TextDecoder,Blob,Response,DecompressionStream,location:{href:'https://fixture.invalid/'},fetch:async file=>new Response(new Uint8Array(read(file)))});p.window=p;for(const file of ['search_suggestions.js','compound_release.js','compound_data.js','static_api.js','tokenizer.js','text_workspace.js'])vm.runInContext(read(file).toString(),p);return p;}
test('teacher scope excludes non-Latin spans without deleting original context or English unknowns',async()=>{
 const p=context(),text='the 中文 cat 猫 stresssed café Ελληνικά русский';const scan=p.HKELE_TOKENIZER.scanTeacherText(text);
 assert.deepEqual(Array.from(scan.occurrences,x=>x.surface),['the','cat','stresssed','café']);
 assert.deepEqual(Array.from(scan.excluded_spans,x=>x.surface),['中文','猫','Ελληνικά','русский']);
 for(const x of [...scan.occurrences,...scan.excluded_spans])assert.equal(text.slice(x.start_offset,x.end_offset),x.surface);
 const result=await p.HKELE_STATIC_API.request('/occurrences/resolve',{body:JSON.stringify({occurrences:scan.occurrences})});assert.equal(result.occurrences.length,4);assert.equal(result.occurrences.find(x=>x.surface==='stresssed').status,'UNMATCHED');assert.equal(p.HKELE_TEXT_WORKSPACE.segments(text,result.occurrences).map(x=>x.text).join(''),text);
});
test('joined mixed-script words are flagged, pure non-Latin text excluded, Latin marks preserved',()=>{
 const p=context();assert.equal(p.HKELE_TOKENIZER.scanTeacherText('猫cat').excluded_spans[0].mixed_scripts,true);assert.equal(p.HKELE_TOKENIZER.scanTeacherText('cat猫').excluded_spans[0].mixed_scripts,true);assert.equal(p.HKELE_TOKENIZER.scanTeacherText('中文').occurrences.length,0);assert.equal(p.HKELE_TOKENIZER.scanTeacherText('café cafe\u0301 com\u200bputer').occurrences.length,3);
 const scan=p.HKELE_TOKENIZER.scanTeacherText('cat '.repeat(500)+'中文');assert.equal(scan.occurrences.length,500);assert.throws(()=>p.HKELE_TOKENIZER.scanTeacherText('中文 '+'cat '.repeat(501)),/500/);
 // Research/strict entry retains its original contract; only the teacher-input adapter changes.
 assert.equal(p.HKELE_TOKENIZER.tokenize('the 中文 cat').length,3);
});
test('suggestions accept one edit only and use real eligible dictionary records',async()=>{
 const p=context(),one=p.HKELE_SEARCH_SUGGESTIONS.oneEdit;
 for(const [a,b] of [['stresssed','stressed'],['stresed','stressed'],['strezsed','stressed'],['stresesd','stressed']])assert.equal(one(a,b),true);
 for(const [a,b] of [['stressed','stressed'],['stress','stressed'],['cat','dog']])assert.equal(one(a,b),false);
 const list=await p.HKELE_STATIC_API.suggestWords('stresssed');assert.ok(list.includes('stressed'));assert.ok(list.length<=3);
 for(const word of list){const match=await p.HKELE_STATIC_API.request('/search?q='+encodeURIComponent(word)+'&view=all');assert.ok(match.owners.some(x=>!x.blocked&&x.matched_form_evidence));}
 for(const word of ['中文','a','two words',"can't"])assert.equal((await p.HKELE_STATIC_API.suggestWords(word)).length,0);
});
