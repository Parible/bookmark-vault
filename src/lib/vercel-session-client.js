// Calls our origin only. The browser handles the encrypted HttpOnly cookie;
// no access token is returned, persisted in JavaScript, or sent to Firestore.
export class VercelSessionError extends Error {
  constructor(message,code) {super(message);this.code=code;}
}
export async function vercelSessionRequest({uid,getUser,action,token,teamId,signal,fetcher=fetch}) {
  const user=getUser();
  if(!user||user.uid!==uid)throw new VercelSessionError('Your Vault session changed. Sign in again.','auth');
  const idToken=await user.getIdToken();
  signal?.throwIfAborted();
  if(getUser()?.uid!==uid)throw new VercelSessionError('Your Vault session changed. Sign in again.','auth');
  const body=action==='connect'?{action,token,teamId}:{action};
  const response=await fetcher('/api/vercel-sync',{
    method:'POST',headers:{Authorization:'Bearer '+idToken,'Content-Type':'application/json'},
    credentials:'same-origin',cache:'no-store',redirect:'error',body:JSON.stringify(body),signal
  });
  let data;try{data=await response.json();}catch{throw new VercelSessionError('Vercel connection service is unavailable.','unavailable');}
  if(!response.ok)throw new VercelSessionError(typeof data?.error==='string'?data.error:'Vercel sync failed.',data?.code);
  if(typeof data?.connected!=='boolean'||(action==='sync'&&!Array.isArray(data.rows)))throw new VercelSessionError('Unexpected Vercel sync response.','unavailable');
  return data;
}
