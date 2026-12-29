import { verifyIdToken } from '../server/preview-auth.js';
import { cookieName, credentials, getCookie, openConnection, readKey, sealConnection, setCookie } from '../server/vercel-cookie.js';
import { fetchVercelProjects, VercelRequestError } from '../src/lib/vercel.js';
import { MAX_SYNC_ROWS, smartImportPlan } from '../src/lib/smart-sync.js';

const common={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Cookie, Authorization, Origin'};
const reply=(body,status=200,cookie)=>Response.json(body,{status,headers:{...common,...(cookie?{'Set-Cookie':cookie}:{})}});
const fail=(message,status,code='error',cookie)=>reply({error:message,code},status,cookie);
const buckets=new Map();let start=0,total=0;
function allowSync(uid,now) {
  if(now-start>=600000){start=now;buckets.clear();total=0;}
  const count=buckets.get(uid)||0;if(count>=30||total>=300)return false;
  buckets.set(uid,count+1);total++;return true;
}
function sameOrigin(request) {
  try {
    const address=new URL(request.url);
    const site=request.headers.get('sec-fetch-site');
    return address.protocol==='https:' && request.headers.get('origin')===address.origin && (!site||site==='same-origin');
  }catch{return false;}
}
async function boundedJson(request) {
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||'')||Number(request.headers.get('content-length')||0)>4096)throw new Error('Invalid request');
  const reader=request.body?.getReader();if(!reader)throw new Error('Invalid request');
  const decoder=new TextDecoder();let length=0,body='';
  while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>4096){await reader.cancel();throw new Error('Invalid request');}body+=decoder.decode(value,{stream:true});}
  const parsed=JSON.parse(body+decoder.decode());if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('Invalid request');
  return parsed;
}
async function validateToken({token,teamId,fetcher,signal}) {
  const endpoint=new URL('https://api.vercel.com/v9/projects');
  endpoint.searchParams.set('limit','1');
  if(teamId)endpoint.searchParams.set('teamId',teamId);
  const response=await fetcher(endpoint.toString(),{headers:{Authorization:'Bearer '+token},redirect:'error',cache:'no-store',signal});
  if(!response.ok)throw new VercelRequestError(response.status);
  const data=await response.json();
  if(!Array.isArray(data.projects))throw new Error('Unexpected provider response');
}
function providerError(error,clear) {
  if(error instanceof VercelRequestError) {
    if(error.status===401||error.status===403)return fail('Vercel authorization was rejected. Check your token and team, then reconnect.',409,'reconnect',clear);
    if(error.status===429)return fail('Vercel rate limit reached. Try again later.',429,'rate-limit');
  }
  return fail('Vercel could not be reached. Please try again.',502,'provider');
}
export async function handleVercelSync(request,{
  secret=process.env.VAULT_VERCEL_COOKIE_KEY,project=process.env.VITE_FIREBASE_PROJECT_ID,
  verify=verifyIdToken,fetcher=fetch,now=Date.now(),allow=allowSync
}={}) {
  if(request.method!=='POST')return fail('Method not allowed.',405);
  // Require a same-origin browser POST, plus a verified Firebase ID token.
  if(!sameOrigin(request))return fail('Forbidden origin.',403);
  const bearer=request.headers.get('authorization')||'';
  let uid;
  try {uid=await verify(bearer.startsWith('Bearer ')?bearer.slice(7):'',project);
    if(typeof uid!=='string'||!uid||!project)throw new Error('Unauthorized');
  }catch{return fail('Sign in to Bookmark Vault first.',401,'auth');}
  if(!allow(uid,now))return fail('Sync request limit reached. Try again later.',429,'rate-limit');
  let body;try{body=await boundedJson(request);}catch{return fail('Invalid request.',400);}
  const action=body.action;
  if(!['status','connect','sync','disconnect'].includes(action))return fail('Invalid action.',400);
  const name=cookieName(project,uid),clear=setCookie(name,'',0);
  // Deleting the account-scoped cookie never needs the encryption key.
  if(action==='disconnect')return reply({connected:false},200,clear);
  let key;try{key=readKey(secret);}catch{return fail('Remembered Vercel connections are unavailable. Try again later.',503,'unavailable');}
  const connection=openConnection(getCookie(request.headers.get('cookie'),name),{key,project,uid,now});
  if(action==='status')return reply({connected:!!connection,...(connection?{expiresAt:connection.exp*1000}:{})});
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(15000)]);
  if(action==='connect'){
    let input;try{input=credentials(body);}catch{return fail('Enter a valid Vercel token and team ID.',400);}
    try {await validateToken({...input,fetcher,signal});}
    catch(error){return providerError(error);}
    const sealed=sealConnection({...input,key,project,uid,now});
    return reply({connected:true},200,setCookie(name,sealed));
  }
  if(!connection)return fail('Vercel connection expired or is missing. Reconnect to sync.',409,'reconnect',clear);
  try {
    const rows=await fetchVercelProjects({...connection,fetcher,signal});
    // Only safe, bounded bookmark fields leave this function; never credentials.
    const plan=smartImportPlan(rows,[],[]);
    return reply({connected:true,rows:plan.accepted.map(({bookmark,collection})=>({...bookmark,collection})),warnings:rows.length>MAX_SYNC_ROWS?['Link limit reached; only the first 500 links were scanned.']:[]});
  }catch(error){return providerError(error,clear);}
}
export const POST=request=>handleVercelSync(request);
export const GET=()=>fail('Method not allowed.',405);
