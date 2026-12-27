import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { exportHtml, parseHtml } from '../src/lib/transfer.js';
import { normalizeBookmark, planImport } from '../src/lib/model.js';
const doc = new JSDOM('').window.document;
test('Netscape HTML round-trips title, tags, group, favorite and empty collection',()=>{
  const c=[{id:'a',name:'Folder & links'},{id:'b',name:'Empty'}]; const b=[normalizeBookmark({url:'example.com',title:'<Example>',description:'"Notes"',tags:['alpha','beta'],favorite:true,collectionId:'a'}),normalizeBookmark({url:'example.org',title:'Unfiled'})];
  const data=parseHtml(exportHtml(b,c),doc); const plan=planImport(data.rows,[],[]);
  assert.equal(plan.accepted.length,2); assert.equal(plan.accepted.find(x=>x.bookmark.title==='<Example>').collection,'Folder & links'); assert.equal(plan.accepted.find(x=>x.bookmark.title==='<Example>').bookmark.favorite,true); assert.deepEqual(plan.accepted.find(x=>x.bookmark.title==='<Example>').bookmark.tags,['alpha','beta']); assert.ok(data.collections.includes('Empty'));
});
test('browser-export hierarchy flattens to named collection paths and ignores scripts/unsafe links',()=>{
  const html='<DL><p><DT><H3>Work</H3><DL><p><DT><H3>Docs</H3><DL><p><DT><A HREF="https://example.com">Example</A><DT><A HREF="javascript:alert(1)">Unsafe</A><script>bad()</script></DL><p></DL><p></DL><p>';
  const data=parseHtml(html,doc); const plan=planImport(data.rows,[],[]); assert.equal(plan.accepted.length,1); assert.equal(plan.accepted[0].collection,'Work / Docs'); assert.equal(plan.invalid,1);
});
