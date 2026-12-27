import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUrl, normalizeBookmark, normalizeTags, filterBookmarks, planImport, safeHref } from '../src/lib/model.js';
import { parseJson, exportJson, exportHtml } from '../src/lib/transfer.js';
const rows = [{ id:'1', ...normalizeBookmark({ url:'example.com', title:'Example', favorite:true, tags:'Dev, dev, Work', collectionId:'c' }) }, {id:'2', ...normalizeBookmark({url:'https://example.org/docs', title:'Docs', collectionId:'deleted'})}];
const collections = [{id:'c',name:'Projects'}];
test('normalizes URLs and blocks unsafe schemes, credentials, whitespace', () => {
  assert.equal(normalizeUrl('example.com'), 'https://example.com/');
  for (const url of ['javascript:alert(1)','data:text/html,x','file:///tmp/a','https://user:secret@example.com','https://exa mple.com','https://example.com/\nfoo','']) assert.throws(() => normalizeUrl(url));
  assert.equal(safeHref('javascript:alert(1)'), undefined);
});
test('normalizes tags and bookmark fields without copying private arbitrary fields', () => {
  assert.deepEqual(normalizeTags([' Dev ','dev',{},'Work']), ['Dev','Work']);
  const b = normalizeBookmark({url:'example.com', owner:'someone', token:'secret',title:'',favorite:'yes'});
  assert.equal(b.title,'example.com'); assert.equal(b.favorite,false); assert.equal(b.token,undefined); assert.equal(b.owner,undefined);
});
test('search, favorite, tags and collection filters compose; deleted collection is unfiled', () => {
  assert.deepEqual(filterBookmarks(rows,collections,{search:'projects work',favorite:true,tag:'DEV',collection:'c'}).map(x=>x.id),['1']);
  assert.deepEqual(filterBookmarks(rows,collections,{collection:''}).map(x=>x.id),['2']);
  assert.deepEqual(filterBookmarks(rows,collections,{sort:'title'}).map(x=>x.id),['2','1']);
});
test('import deduplicates existing and incoming URLs, strips foreign collection IDs and invalid URL', () => {
  const p = planImport([{url:'https://example.com/'},{url:'fresh.example',title:'New',collection:'projects'},{url:'https://fresh.example'},{url:'javascript:alert(1)'},{url:'other.example',collection:'Personal',collectionId:'foreign'}],rows,collections);
  assert.equal(p.duplicates,2); assert.equal(p.invalid,1); assert.equal(p.accepted.length,2); assert.equal(p.accepted[0].bookmark.collectionId,'c'); assert.equal(p.accepted[1].bookmark.collectionId,''); assert.deepEqual(p.collections,['Personal']);
});
test('JSON round-trip preserves collection names, tags, favorites and empty collections without IDs', () => {
  const e=exportJson(rows,[...collections,{id:'empty',name:'Empty'}]); const p=parseJson(e);
  assert.deepEqual(p.collections,['Projects','Empty']); assert.equal(p.rows[0].collection,'Projects'); assert.equal(p.rows[0].favorite,true); assert.deepEqual(p.rows[0].tags,['Dev','Work']); assert.equal(p.rows[0].collectionId,undefined);
  assert.throws(()=>parseJson('{"wrong":[]}'));
});
test('HTML export escapes user-controlled markup in titles, descriptions, tags and URLs',()=>{
  const b=normalizeBookmark({url:'https://example.com/?a=1&b=2',title:'<script>alert(1)</script>',description:'" onmouseover="bad',tags:['<tag>']});
  const html=exportHtml([b],[]); assert.ok(html.includes('&lt;script&gt;')); assert.ok(html.includes('&quot;')); assert.ok(html.includes('&amp;')); assert.ok(!html.includes('<script>'));
});
