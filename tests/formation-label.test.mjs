import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import vm from 'node:vm';

test('formation labels retain technologies as a usable saved word and distinguish true compounds',()=>{
 const ctx=vm.createContext({});
 vm.runInContext(readFileSync(new URL('../compound_ui.js',import.meta.url),'utf8'),ctx);
 const record=word=>JSON.parse(gunzipSync(readFileSync(new URL(`../data/compounds/2026-11-27-closed-compounds-v1/${word[0]}.json.gz`,import.meta.url))))[word];
 assert.equal(ctx.HKELE_COMPOUND_UI.label(record('technologies')),'Word');
 assert.equal(ctx.HKELE_COMPOUND_UI.label(record('technology')),'Word');
 assert.equal(ctx.HKELE_COMPOUND_UI.label(record('classroom')),'Compound');
 assert.equal(ctx.HKELE_COMPOUND_UI.label(record('homework')),'Compound');
 const tech=record('technologies');assert.equal(tech.formationCategory,'LEARNED_COMBINING_FORM_RELATION');
 assert.equal(tech.useDisposition,'EXCLUDE_DIRECT_COMPOUND');
 ctx.HKELE_COMPOUND_TEACHING={key:expression=>expression.expressionId};
 const ui=ctx.HKELE_COMPOUND_UI.create({state:{selected:[]},esc:String});
 assert.doesNotMatch(ui.html(tech), /Word parts/);
 const rooftop=ui.html(record('rooftop'));
 assert.match(rooftop,/data-compound-form="roof"/);
 assert.match(rooftop,/data-compound-form="top"/);
});
