import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { handleVercelSync } from '../api/vercel-sync.js';
import { COOKIE_TTL_SECONDS, cookieName, openConnection, readKey, sealConnection } from '../server/vercel-cookie.js';
import { vercelSessionRequest } from '../src/lib/vercel-session-client.js';

const secret=randomBytes(32).toString('base64url'),project='demo-vault',now=1800000000000;
const token='synthetic-test-token-not-real';
const origin='https://vault.example.org';
const calls=[];
const mockProvider=async(url,options)=>{
  const u=new URL(url);
  calls.push({url,options});
  assert.equal(u.origin,'https://api.vercel.com');
  assert.equal(u.pathname,'/v9/projects');
  assert.equal(u.searchParams.get('teamId'),'team_demo');
  assert.equal(options.headers.Authorization,'Bearer '+token);
  assert.equal(options.redirect,'error');
  return Response.json({projects:[{name:'Demo',targets:{production:{alias:['demo.vercel.app']}}},{name:'Unsafe',targets:{production:{alias:['https://site.example.org/?secret=x']}}}],pagination:{next:null}});
};
const verify=async(auth,p)=>{
  if(p!==project||!['id-alice','id-bob'].includes(auth))throw Error('Unauthorized');
  return auth.slice(3);
};
const options={secret,project,now,verify,fetcher:mockProvider,allow:()=>true};
function req(action,{uid='alice',cookie='',body={},from=origin,method='POST',auth=true,contentType='application/json',site='same-origin'}={}){
  const headers={Origin:from,'Content-Type':contentType,'Sec-Fetch-Site':site};
  if(auth)headers.Authorization='Bearer id-'+uid;
  if(cookie)headers.Cookie=cookie;
  return new Request(origin+'/api/vercel-sync',{method,headers,...(method==='POST'?{body:JSON.stringify({action,...body})}:{})});
}
const connect=()=>handleVercelSync(req('connect',{body:{token,teamId:'team_demo'}}),options);
const cookiePair=r=>r.headers.get('set-cookie')?.split(';')[0];

test('remembered authorization survives independent requests; only ciphertext is stored, only links returned',async()=>{
  calls.length=0;
  const connected=await connect();assert.equal(connected.status,200);
  assert.deepEqual(await connected.json(),{connected:true});
  const cookie=connected.headers.get('set-cookie'),pair=cookiePair(connected);
  assert.match(cookie,/^__Host-vault-vercel-[a-f0-9]{32}=v1\./);
  assert.match(cookie,/; Path=\/; Max-Age=7776000; Secure; HttpOnly; SameSite=Strict$/);
  assert.ok(!cookie.includes(token));assert.ok(!cookie.includes('team_demo'));
  assert.equal(connected.headers.get('cache-control'),'private, no-store');
  assert.equal(calls.length,1);assert.equal(new URL(calls[0].url).searchParams.get('limit'),'1');
  const status=await handleVercelSync(req('status',{cookie:pair}),options);
  assert.deepEqual(await status.json(),{connected:true,expiresAt:now+COOKIE_TTL_SECONDS*1000});
  assert.equal(calls.length,1,'status does not contact Vercel');
  const afterReload=await handleVercelSync(req('sync',{cookie:pair}),options);
  const data=await afterReload.json();assert.equal(afterReload.status,200);assert.equal(data.rows.length,1);
  assert.equal(data.rows[0].url,'https://demo.vercel.app/');
  assert.ok(!JSON.stringify(data).includes(token));
  assert.equal(calls.length,2);assert.equal(new URL(calls[1].url).searchParams.get('limit'),'100');
  assert.equal(afterReload.headers.get('set-cookie'),null,'sync does not renew or resurrect a disconnected cookie');
});
test('owner account, Firebase project, key, tampering and expiry are enforced by AEAD',async()=>{
  const key=readKey(secret),alice=sealConnection({key,project,uid:'alice',token,teamId:'team_demo',now});
  const another=sealConnection({key,project,uid:'alice',token,teamId:'team_demo',now});
  assert.notEqual(alice,another);
  assert.equal(openConnection(alice,{key,project,uid:'alice',now}).token,token);
  assert.equal(openConnection(alice,{key,project,uid:'bob',now}),null);
  assert.equal(openConnection(alice,{key,project:'different',uid:'alice',now}),null);
  assert.equal(openConnection(alice,{key:randomBytes(32),project,uid:'alice',now}),null);
  const fields=alice.split('.');fields[2]=(fields[2][0]==='A'?'B':'A')+fields[2].slice(1);
  assert.equal(openConnection(fields.join('.'),{key,project,uid:'alice',now}),null);
  assert.equal(openConnection(alice,{key,project,uid:'alice',now:now+COOKIE_TTL_SECONDS*1000}),null);
  const pair=cookiePair(await connect());
  const wrong=await handleVercelSync(req('status',{uid:'bob',cookie:pair}),options);
  assert.deepEqual(await wrong.json(),{connected:false});
  const forged=cookieName(project,'bob')+'='+pair.split('=')[1];
  const cross=await handleVercelSync(req('sync',{uid:'bob',cookie:forged}),options);
  assert.equal(cross.status,409);assert.equal((await cross.json()).code,'reconnect');
});
test('disconnect clears only this account cookie; expired or rejected credentials require reconnect',async()=>{
  const pair=cookiePair(await connect());
  const dis=await handleVercelSync(req('disconnect',{cookie:pair}),options);
  assert.deepEqual(await dis.json(),{connected:false});
  assert.match(dis.headers.get('set-cookie'),new RegExp('^'+cookieName(project,'alice')+'=; Path=/; Max-Age=0'));
  const next=await handleVercelSync(req('status'),options);assert.deepEqual(await next.json(),{connected:false});
  const expired=await handleVercelSync(req('sync',{cookie:pair}),{...options,now:now+COOKIE_TTL_SECONDS*1000});
  assert.equal(expired.status,409);
  const rejected=await handleVercelSync(req('sync',{cookie:pair}),{...options,fetcher:async()=>new Response('',{status:401})});
  assert.equal(rejected.status,409);assert.match(rejected.headers.get('set-cookie'),/Max-Age=0/);
  const temporary=await handleVercelSync(req('sync',{cookie:pair}),{...options,fetcher:async()=>new Response('',{status:429})});
  assert.equal(temporary.status,429);assert.equal(temporary.headers.get('set-cookie'),null);
});
test('cannot read or set authorization without auth, correct origin and bounded valid request',async()=>{
  calls.length=0;
  for(const [request,code] of [
    [req('connect',{auth:false,body:{token,teamId:'team_demo'}}),401],
    [req('connect',{from:'https://evil.example.org',body:{token,teamId:'team_demo'}}),403],
    [req('connect',{site:'cross-site',body:{token,teamId:'team_demo'}}),403],
    [req('connect',{method:'GET'}),405],
    [req('connect',{contentType:'text/plain',body:{token,teamId:'team_demo'}}),400],
    [req('connect',{body:{token:'x'.repeat(5000),teamId:'team_demo'}}),400],
    [req('connect',{body:{token:token+'\nmalicious',teamId:'team_demo'}}),400],
    [req('connect',{body:{token,teamId:'bad&team=other'}}),400],
    [req('unexpected'),400]
  ]){const r=await handleVercelSync(request,options);assert.equal(r.status,code);assert.equal(r.headers.get('set-cookie'),null);}
  assert.equal(calls.length,0);
  const noKey=await handleVercelSync(req('status'),{...options,secret:'invalid'});
  assert.equal(noKey.status,503);
  const bad=await handleVercelSync(req('connect',{body:{token,teamId:'team_demo'}}),{...options,fetcher:async()=>new Response(token,{status:401})});
  assert.equal(bad.status,409);assert.equal(bad.headers.get('set-cookie'),null);assert.ok(!(await bad.text()).includes(token));
});
test('client uses same-origin only and never resends Vercel token except explicitly connecting',async()=>{
  const user={uid:'alice',getIdToken:async()=> 'synthetic-firebase-token'};
  const fetcher=async(url,opts)=>{
    assert.equal(url,'/api/vercel-sync');assert.equal(opts.credentials,'same-origin');assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,'Bearer synthetic-firebase-token');
    const b=JSON.parse(opts.body);
    if(b.action==='connect')assert.equal(b.token,token);else assert.equal(b.token,undefined);
    return Response.json({connected:true,rows:[]});
  };
  for(const action of ['status','connect','sync','disconnect'])await vercelSessionRequest({uid:'alice',getUser:()=>user,action,token,teamId:'team_demo',fetcher});
  await assert.rejects(vercelSessionRequest({uid:'bob',getUser:()=>user,action:'sync',fetcher}),/session changed/);
});
