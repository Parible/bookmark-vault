import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchGithubLinks, readmeLinks, readSyncSettings, writeSyncSettings, syncUrl, smartImportPlan } from '../src/lib/smart-sync.js';

test('public GitHub scan fetches homepage, README and optional stars; never sends credentials', async()=>{
  const urls=[];
  const markdown='[Demo](https://demo.vercel.app) [Docs](https://docs.mysite.dev/) [duplicate](https://project.mysite.dev/)';
  const fetcher=async(url,opts)=>{
    urls.push(url);
    assert.equal(new URL(url).origin,'https://api.github.com');
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,undefined);
    const path=new URL(url).pathname;
    const data=path.endsWith('/repos')?[
      {name:'Project',homepage:'https://project.mysite.dev',description:'A project'},
      {name:'Private',private:true,homepage:'https://private.mysite.dev'},
      {name:'Fork',fork:true,homepage:'https://fork.mysite.dev'},
      {name:'Archived',archived:true,homepage:'https://archive.mysite.dev'}
    ]:path.endsWith('/readme')?{encoding:'base64',content:Buffer.from(markdown).toString('base64')}:[{full_name:'someone/tool',html_url:'https://github.com/someone/tool'}];
    return {ok:true,json:async()=>data};
  };
  const {rows,warnings}=await fetchGithubLinks({username:'Parible',readmes:true,stars:true,fetcher});
  assert.deepEqual(rows.map(x=>x.url),['https://project.mysite.dev/','https://demo.vercel.app/','https://docs.mysite.dev/','https://github.com/someone/tool']);
  assert.ok(rows.every(x=>x.collection==='GitHub'));
  assert.equal(urls.length,3);assert.deepEqual(warnings,[]);
});
test('optional discovery can be disabled, missing readme is harmless, GitHub errors surface',async()=>{
  const fetcher=async url=>url.endsWith('/readme')?{ok:false,status:404}:{ok:true,json:async()=>[{name:'one',homepage:'https://one.vercel.app'}]};
  assert.equal((await fetchGithubLinks({username:'me',readmes:true,fetcher})).rows.length,1);
  let count=0;
  await fetchGithubLinks({username:'me',fetcher:async()=>{count++;return {ok:true,json:async()=>[]}}});
  assert.equal(count,1);
  await assert.rejects(fetchGithubLinks({username:'../../bad',fetcher}),/valid GitHub username/);
  await assert.rejects(fetchGithubLinks({username:'me',fetcher:async()=>({ok:false,status:429})}),/rate limit/);
});
test('unsafe and sensitive links are rejected; images, badges and code blocks are not imported',()=>{
  const md=['[Demo](https://demo.vercel.app)','![icon](https://icons.mysite.dev/x)','[![badge](https://img.mysite.dev/b)](https://badge.mysite.dev)','[key](https://site.mysite.dev/?key=123)','<https://docs.mysite.dev>','~~~','[code](https://code.mysite.dev)','~~~','<!-- [hidden](https://hidden.mysite.dev) -->'].join('\n');
  assert.deepEqual(readmeLinks(md).map(r=>r.url),['https://demo.vercel.app/','https://docs.mysite.dev/']);
  for(const raw of ['http://site.mysite.dev','https://localhost','https://172.16.0.1/a','https://[::1]/','https://a.internal','https://login:secret@site.mysite.dev/','https://site.mysite.dev/#private','javascript:alert(1)'])assert.equal(syncUrl(raw),null,raw);
});
test('sync plan skips saved URLs and does not overwrite manual bookmark details',()=>{
  const manual={url:'https://project.mysite.dev/',title:'My custom name',favorite:true,description:'Keep this'};
  const rows=[{url:manual.url,title:'Different',collection:'GitHub'},{url:'https://new.mysite.dev/',collection:'Vercel'},{url:'https://new.mysite.dev/',collection:'GitHub'}];
  const plan=smartImportPlan(rows,[manual],[]);
  assert.equal(plan.duplicates,2);assert.equal(plan.accepted.length,1);
  assert.equal(plan.accepted[0].collection,'Vercel');
  assert.deepEqual(manual,{url:'https://project.mysite.dev/',title:'My custom name',favorite:true,description:'Keep this'});
});
test('browser preferences are account scoped and contain no credentials',()=>{
  const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
  writeSyncSettings('a',{username:'Parible',github:true,readmes:true,stars:false,token:'secret'},storage);
  assert.deepEqual(readSyncSettings('a',storage),{username:'Parible',github:true,readmes:true,stars:false});
  assert.equal(readSyncSettings('b',storage).github,false);
  assert.ok(!JSON.stringify([...map]).includes('secret'));
});

test('unsync identifies smart imports by stable IDs, not user-defined tags or collections',async()=>{
  const {smartBookmarkId,syncedBookmarks}=await import('../src/lib/smart-sync.js');
  const id=await smartBookmarkId('https://docs.mysite.dev/');
  const github={id,url:'https://docs.mysite.dev/',tags:['github','readme'],collectionId:'moved'};
  const vercel={id:await smartBookmarkId('https://app.mysite.dev/'),tags:['vercel'],collectionId:'v'};
  const legacy={id:await smartBookmarkId('https://legacy.mysite.dev/'),tags:[],collectionId:'g'};
  const unknown={id:await smartBookmarkId('https://unknown.mysite.dev/'),tags:[],collectionId:'moved'};
  const manual={id:'manual-bookmark',tags:['github'],collectionId:'g'};
  const bookmarks=[github,vercel,legacy,unknown,manual], collections=[{id:'g',name:'GitHub'},{id:'v',name:'Vercel'},{id:'moved',name:'My Projects'}];
  assert.deepEqual(syncedBookmarks(bookmarks,collections,'github'),[github,legacy]);
  assert.deepEqual(syncedBookmarks(bookmarks,collections,'vercel'),[vercel]);
  assert.deepEqual(syncedBookmarks(bookmarks,collections,'all'),[github,vercel,legacy,unknown]);
});
test('removing one or many links prevents their reimport without suppressing other accounts',async()=>{
  const {smartBookmarkId,rememberRemovedLinks,readRemovedLinks,filterRemovedRows,clearRemovedLinks}=await import('../src/lib/smart-sync.js');
  const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const original='https://docs.mysite.dev/', edited='https://new.mysite.dev/', manual='https://manual.mysite.dev/';
  const rows=[{url:original},{url:edited},{url:manual},{url:'https://keep.mysite.dev/'}];
  await rememberRemovedLinks('a',[{id:await smartBookmarkId(original),url:edited},{id:'manual',url:manual}],storage);
  assert.equal(readRemovedLinks('a',storage).size,3);
  assert.deepEqual(await filterRemovedRows(rows,readRemovedLinks('a',storage)),{eligible:[rows[3]],skipped:3});
  assert.deepEqual(await filterRemovedRows(rows,readRemovedLinks('b',storage)),{eligible:rows,skipped:0});
  assert.ok(!JSON.stringify([...map]).includes('mysite.dev'));
  await rememberRemovedLinks('a',[{id:'manual',url:manual}],storage);
  assert.equal(readRemovedLinks('a',storage).size,3);
  clearRemovedLinks('a',storage);
  assert.deepEqual(await filterRemovedRows(rows,readRemovedLinks('a',storage)),{eligible:rows,skipped:0});
});
test('failed browser storage is not reported as a successful removal exclusion',async()=>{
  const {rememberRemovedLinks,readRemovedLinks}=await import('../src/lib/smart-sync.js');
  const storage={getItem:()=>null,setItem:()=>{throw new Error('storage full');}};
  await assert.rejects(rememberRemovedLinks('a',[{id:'manual',url:'https://docs.mysite.dev/'}],storage),/storage full/);
  assert.throws(()=>readRemovedLinks('a',{getItem:()=>'{'}));
});

test('unsync disconnects the chosen sources before optional cleanup',async()=>{
  const {runUnsync}=await import('../src/lib/smart-sync.js');
  const calls=[], handlers={
    disconnectGithub:async()=>calls.push('github'),
    disconnectVercel:async()=>calls.push('vercel'),
    removeImported:async(source)=>{calls.push('remove:'+source);return 4;}
  };
  assert.equal(await runUnsync({...handlers,source:'all',remove:true}),4);
  assert.deepEqual(calls,['github','vercel','remove:all']);
  calls.length=0;
  assert.equal(await runUnsync({...handlers,source:'github',remove:false}),0);
  assert.deepEqual(calls,['github']);
  calls.length=0;
  await assert.rejects(runUnsync({...handlers,source:'all',remove:true,disconnectVercel:async()=>{throw new Error('connection failed');}}),/connection failed/);
  assert.deepEqual(calls,['github']);
});
