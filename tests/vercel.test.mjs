import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchVercelProjects } from '../src/lib/vercel.js';
test('Vercel fetch uses fixed API, bearer header and pagination; only known production links',async()=>{
  const calls=[]; const fetcher=async(url, options)=>{calls.push({url,options}); return {ok:true,json:async()=>calls.length===1?{projects:[{name:'one',targets:{production:{alias:['one.example.com']}}},{name:'unsafe',targets:{production:{url:'javascript:alert(1)'}}},{name:'missing'}],pagination:{next:123}}:{projects:[{name:'two',targets:{production:{url:'two.example.com'}}}],pagination:{next:null}}};};
  const rows=await fetchVercelProjects({token:'test-token',teamId:'team_123',fetcher}); assert.equal(rows.length,2); assert.equal(rows[1].url,'https://two.example.com/'); assert.equal(new URL(calls[0].url).hostname,'api.vercel.com'); assert.equal(new URL(calls[1].url).searchParams.get('until'),'123'); assert.equal(calls[0].options.headers.Authorization,'Bearer test-token'); assert.equal(calls[0].options.redirect,'error'); assert.ok(!JSON.stringify(rows).includes('test-token'));
});
test('missing token never calls API; API errors are explicit',async()=>{
  await assert.rejects(fetchVercelProjects({token:'',fetcher:()=>{throw new Error('called');}}),/token is required/); await assert.rejects(fetchVercelProjects({token:'test',fetcher:async()=>({ok:false,status:401})}),/401/);
});
