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
