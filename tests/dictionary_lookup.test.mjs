import test from 'node:test';
import assert from 'node:assert/strict';
import '../dictionary_lookup.js';
const {url, link} = globalThis.HKELE_DICTIONARY_LOOKUP;

test('looks up the selected word form in the English section', () => {
  assert.equal(url('building'), 'https://en.wiktionary.org/wiki/building#English');
  assert.equal(url('stressed'), 'https://en.wiktionary.org/wiki/stressed#English');
  assert.notEqual(url('building'), url('build'));
});
test('encodes phrases, punctuation and Unicode without changing the word', () => {
  for (const word of ['ice cream', "can't", 'colour', 'café', 'a/b', 'a#b', '<script>']) {
    const result = new URL(url(word));
    assert.equal(result.origin, 'https://en.wiktionary.org');
    assert.equal(result.hash, '#English');
    assert.equal(decodeURIComponent(result.pathname.slice(6)), word.replace(/\s+/g, '_'));
  }
  assert.equal(url('  ice  cream  '), url('ice cream'));
});
test('omits a link without a usable word', () => {
  for (const word of ['', '   ', null, undefined, {}, '\uD800']) {
    assert.equal(url(word), '');
    assert.equal(link(word), '');
  }
});
test('new-tab link is labelled, escaped and cannot control the source page', () => {
  const html = link('building');
  assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /Meaning of building in Wiktionary \(opens in a new tab\)/);
  assert.match(html, /Meaning in Wiktionary/);
  const unsafe = link('"><img src=x onerror=alert(1)>');
  assert.ok(!unsafe.includes('<img'));
  assert.ok(unsafe.includes('&quot;&gt;&lt;img'));
});
