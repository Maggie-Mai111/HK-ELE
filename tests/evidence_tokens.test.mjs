import assert from 'node:assert/strict';
import test from 'node:test';
import '../evidence_tokens.js';
const tokens=globalThis.HKELE_EVIDENCE_TOKENS;
test('root variants and gloss alternatives stay independent; phrases and punctuation within quotes are retained',()=>{
  assert.deepEqual(tokens.split('string / strict','root'),['string','strict']);
  assert.deepEqual(tokens.split('tight, upright, stiff','meaning'),['tight','upright','stiff']);
  assert.deepEqual(tokens.split('before, in front of, prior to; old','meaning'),['before','in front of','prior to','old']);
  assert.deepEqual(tokens.split('carry (bring, take), "go, move"','meaning'),['carry (bring, take)','"go, move"']);
  assert.deepEqual(tokens.split('"not to know, to be unacquainted; mistake, misunderstand','meaning'),['"not to know, to be unacquainted; mistake, misunderstand']);
});
test('whole subject names and text escaping survive badge rendering; absent evidence stays a dash',()=>{
  const html=tokens.chips(['English Grammar and Writing','Health','Science','Social Studies and History'],'subject');
  assert.equal((html.match(/class="evidence-token token-/g)||[]).length,4);
  assert.match(html,/Social Studies and History/);
  assert.doesNotMatch(tokens.chips('<script>','meaning'),/<script>/);
  assert.equal(tokens.chips(null,'root'),'—');
});

test('multiple prefixes and suffixes render as separate badges across shared record views',()=>{
  const word=tokens.recordBadges({prefix:'in | re',suffix:'able | ity'});
  for(const [field,values] of [['prefix',['in','re']],['suffix',['able','ity']]]) {
    assert.equal((word[field].match(/class="evidence-badge /g)||[]).length,2);
    for(const value of values) assert.ok(word[field].includes('>'+value+'</strong>'));
    assert.ok(!word[field].includes('|'));
  }
  assert.deepEqual(tokens.split('co- / con-; com-','affix'),['co-','con-','com-']);
  assert.deepEqual(tokens.split('re (again, back) | in','affix'),['re (again, back)','in']);
  assert.match(tokens.badge('Grades 3–4'),/Grades 3–4/);
  assert.match(tokens.badge('208 · HK Top 1,000'),/208 · HK Top 1,000/);
});

test('record badges keep the shared colours for real fields and leave missing fields unmarked',()=>{
  const word=tokens.recordBadges({firstSeen:'P2',external:'Grades 1–2',suffix:'ing',
    msvl:'health; science',root:'string / strict',meaning:'tight, upright',awl:true}, 'Listed');
  assert.match(word.firstSeen, /tone-textbook"><strong>P2</);
  assert.match(word.external, /tone-external"><strong>Grades 1–2</);
  assert.match(word.awl, /tone-subject"><strong>Listed</);
  assert.match(word.msvl, /token-health">Health/);
  assert.match(word.msvl, /token-science">Science/);
  assert.match(word.root, /token-root">strict/);
  assert.match(word.meaning, /token-meaning">upright/);
  assert.match(word.suffix,/tone-neutral"><strong>ing</);
  assert.equal(word.prefix,'—');
  assert.ok(Object.values(tokens.recordBadges({firstSeen:'—',suffix:' '})).every(value=>value==='—'));
  assert.match(tokens.badge('<b>'),/>&lt;b&gt;</);
});
