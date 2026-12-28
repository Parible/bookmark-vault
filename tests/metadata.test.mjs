import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { generateKeyPairSync, sign } from 'node:crypto';
import { publicUrl, publicIPv4, resolvePublic, parseMetadata, fetchMetadata, imageData, getPublic } from '../server/link-metadata.js';
import { verifyIdToken } from '../server/preview-auth.js';
import { GET, POST } from '../api/metadata.js';

const png=Buffer.from([137,80,78,71,13,10,26,10,1,2,3]);
test('SSR fetch eligibility denies private/literal hosts, passwords, ports and query secrets',()=>{
  for (const v of ['http://example.com','https://127.0.0.1','https://2130706433','https://0x7f000001','https://[::1]','https://router.local','https://foo.internal','https://example.com:8080','https://x:y@example.com','https://example.com/?token=x','https://example.com/#secret','https://vault.example.com']) assert.throws(()=>publicUrl(v,{ownHost:'vault.example.com'}),v);
  assert.equal(publicUrl('https://example.com/article').href,'https://example.com/article');
  assert.equal(publicUrl('https://cdn.example.com/icon.png?version=1',{asset:true}).href,'https://cdn.example.com/icon.png?version=1');
});
test('rejects private, link-local, CGNAT, reserved, multicast and mixed DNS answers',async()=>{
  for (const ip of ['0.0.0.1','10.0.0.1','100.64.0.1','127.0.0.1','169.254.169.254','172.31.0.1','192.168.1.1','192.0.0.9','198.18.0.1','198.51.100.1','203.0.113.1','224.0.0.1','255.255.255.255','::1','::ffff:127.0.0.1']) assert.equal(publicIPv4(ip),false,ip);
  assert.equal(publicIPv4('8.8.8.8'),true);
  await assert.rejects(resolvePublic('example.com',async()=>['8.8.8.8','10.0.0.1']));
  assert.equal(await resolvePublic('example.com',async()=>['8.8.8.8']),'8.8.8.8');
});
test('metadata parser handles relative URLs, entities, attributes, OG precedence and ignores scripted markup',()=>{
  const html=`<!doctype html><html><head><title>Old &amp; title</title>
  <script>let html='<meta property="og:title" content="Fake">';</script>
  <!-- <meta name="description" content="Wrong"> -->
  <meta content="A &amp; B > C" property="og:title">
  <meta name='description' content='A &#x1F600; useful site'>
  <meta property="og:image" content="/cover.png"><meta property="og:site_name" content="Example">
  <link href="/favicon.png" rel="shortcut icon"></head><body><meta name="description" content="No"></body></html>`;
  assert.deepEqual(parseMetadata(html,'https://example.com/path'),{title:'A & B > C',description:'A 😀 useful site',siteName:'Example',imageUrl:'https://example.com/cover.png',iconUrls:['https://example.com/favicon.png','https://example.com/favicon.ico']});
  assert.equal(parseMetadata('<title>Plain &quot;title&quot;</title>','https://example.com').title,'Plain "title"');
});
test('preview data uses verified image signatures, rejects HTML and unsafe SVG',()=>{
  assert.match(imageData(png,'image/png'),/^data:image\/png;base64,/);
  assert.equal(imageData(Buffer.from('<html>error</html>'),'image/png'),'');
  assert.equal(imageData(Buffer.from('<svg><script>alert(1)</script></svg>'),'image/svg+xml'),'');
  assert.match(imageData(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'),'image/svg+xml'),/^data:image\/svg\+xml;base64,/);
});
test('fetch metadata makes bounded HTML and image requests and falls back to favicon only',async()=>{
  const calls=[];
  const fetcher=async (url,opts)=>{calls.push({url,opts});return opts.asset?{bytes:png,type:'image/png',url}:{bytes:Buffer.from('<head><meta property="og:title" content="Example"><meta name="description" content="Hello"><meta property="og:image" content="/cover.png"><link rel="icon" href="/ico.png"></head>'),url};};
  const result=await fetchMetadata('https://example.com','vault.example.com',fetcher);
  assert.equal(result.title,'Example');assert.equal(result.description,'Hello');assert.ok(result.icon);assert.ok(result.cover);assert.equal(calls.length,3);
  const fallback=await fetchMetadata('https://example.com','vault.example.com',async(url,opts)=>{if(!opts.asset)throw Error('blocked');return {bytes:png,type:'image/png',url};});
  assert.equal(fallback.title,'');assert.ok(fallback.icon);
});
test('network fetch pins validated address and revalidates every redirect before sending any request',async()=>{
  let count=0;
  const request=(url,opts,callback)=>{
    count++;assert.equal(opts.agent,false);assert.equal(opts.family,4);
    opts.lookup(url.hostname,{},(err,ip,family)=>{assert.equal(err,null);assert.equal(ip,'8.8.8.8');assert.equal(family,4);});
    assert.equal(opts.headers.Cookie,undefined);assert.equal(opts.headers.Authorization,undefined);
    const req=new EventEmitter();req.destroy=err=>req.emit('error',err);req.end=()=>queueMicrotask(()=>{const res=new EventEmitter();res.destroy=()=>{};res.statusCode=302;res.headers={location:'https://evil.example.com/'};callback(res);});return req;
  };
  await assert.rejects(getPublic('https://example.com',{request,resolver:async host=>host==='example.com'?['8.8.8.8']:['127.0.0.1']}));
  assert.equal(count,1);
});
test('Firebase token verifier checks real RSA signature, project, expiry, algorithm and provider',async()=>{
  const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const cert=async()=>publicKey.export({type:'spki',format:'pem'}),now=1700000000,project='test-project';
  const claims={sub:'owner',iss:`https://securetoken.google.com/${project}`,aud:project,exp:now+60,iat:now-10,auth_time:now-10,firebase:{sign_in_provider:'google.com'}};
  const make=(changes={},header={alg:'RS256',kid:'abc123'})=>{const input=[Buffer.from(JSON.stringify(header)).toString('base64url'),Buffer.from(JSON.stringify({...claims,...changes})).toString('base64url')].join('.');return input+'.'+sign('RSA-SHA256',Buffer.from(input),privateKey).toString('base64url');};
  assert.equal(await verifyIdToken(make(),project,cert,now),'owner');
  for(const token of [make({aud:'other'}),make({exp:now}),make({firebase:{sign_in_provider:'anonymous'}}),make({}, {alg:'none',kid:'abc123'}),make().replace(/\.[^.]+$/,'.fake')]) await assert.rejects(verifyIdToken(token,project,cert,now));
});
test('metadata endpoint requires auth and only accepts POST',async()=>{
  assert.equal(GET().status,405);
  const r=await POST(new Request('https://vault.example.com/api/metadata',{method:'POST',headers:{'content-type':'application/json'},body:'{"url":"https://example.com"}'}));
  assert.equal(r.status,401);assert.equal(r.headers.get('cache-control'),'private, no-store');
});

test('browser cache validates data image URLs, scopes by user and expires negative results sooner',async()=>{
  const {cleanMetadata,hasMetadata,keyFor,fresh,TTL,NEGATIVE_TTL,metadataTarget}=await import('../src/lib/metadata-model.js');
  assert.notEqual(keyFor('owner','https://example.com'),keyFor('other','https://example.com'));
  assert.equal(metadataTarget('https://example.com/?secret=x'),undefined);
  const valid=cleanMetadata({title:'  page ',description:'x'.repeat(1200),icon:'https://tracking.example.com/icon',cover:'data:text/html;base64,abc='});
  assert.equal(valid.title,'page');assert.equal(valid.description.length,1000);assert.equal(valid.icon,'');assert.equal(valid.cover,'');
  assert.equal(hasMetadata(valid),true);assert.equal(hasMetadata(cleanMetadata({})),false);
  assert.equal(fresh({time:Date.now()-TTL+1000,data:valid}),true);
  assert.equal(fresh({time:Date.now()-TTL-1000,data:valid}),false);
  assert.equal(fresh({time:Date.now()-NEGATIVE_TTL-1000,data:{}}),false);
});
