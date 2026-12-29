// Server-only. Never import this module from the Vite client.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export const COOKIE_TTL_SECONDS = 90 * 24 * 60 * 60;
const MAX_COOKIE_VALUE = 3500;
const FORMAT = 'v1';
const CONTEXT = 'bookmark-vault/vercel-sync/v1';
export function cookieName(project, uid) {
  const hash = createHash('sha256').update(JSON.stringify([project,uid])).digest('hex').slice(0,32);
  return '__Host-vault-vercel-' + hash;
}
export function readKey(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(value)) throw new Error('Unavailable');
  const key=Buffer.from(value,'base64url');
  if(key.length!==32 || key.toString('base64url')!==value) throw new Error('Unavailable');
  return key;
}
export function credentials(raw) {
  const token=typeof raw?.token==='string'?raw.token.trim():'';
  const teamId=typeof raw?.teamId==='string'?raw.teamId.trim():'';
  if(!/^[\x21-\x7E]{8,1024}$/.test(token) || (teamId && !/^[A-Za-z0-9_-]{1,128}$/.test(teamId))) throw new Error('Invalid token or team ID');
  return {token,teamId};
}
const aad = (project,uid) => Buffer.from(JSON.stringify([CONTEXT,project,uid]));
export function sealConnection({key,project,uid,token,teamId,now=Date.now()}) {
  const payload={...credentials({token,teamId}), exp:Math.floor(now/1000)+COOKIE_TTL_SECONDS};
  const nonce=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,nonce);
  cipher.setAAD(aad(project,uid));
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(payload),'utf8'),cipher.final()]);
  return [FORMAT,nonce.toString('base64url'),encrypted.toString('base64url'),cipher.getAuthTag().toString('base64url')].join('.');
}
export function openConnection(value,{key,project,uid,now=Date.now()}) {
  if(typeof value!=='string'||value.length>MAX_COOKIE_VALUE)return null;
  try {
    const [format,iv,encrypted,tag,...rest]=value.split('.');
    if(rest.length||format!==FORMAT||![iv,encrypted,tag].every(p=>/^[A-Za-z0-9_-]+$/.test(p)))return null;
    const nonce=Buffer.from(iv,'base64url'), authTag=Buffer.from(tag,'base64url');
    if(nonce.length!==12||authTag.length!==16)return null;
    const decipher=createDecipheriv('aes-256-gcm',key,nonce);
    decipher.setAAD(aad(project,uid));decipher.setAuthTag(authTag);
    const payload=JSON.parse(Buffer.concat([decipher.update(Buffer.from(encrypted,'base64url')),decipher.final()]).toString('utf8'));
    const seconds=Math.floor(now/1000);
    if(!Number.isSafeInteger(payload.exp)||payload.exp<=seconds||payload.exp>seconds+COOKIE_TTL_SECONDS)return null;
    return {...credentials(payload),exp:payload.exp};
  } catch {return null;}
}
export function getCookie(header,name) {
  if(typeof header!=='string'||header.length>32000)return null;
  const matches=header.split(';').map(part=>part.trim()).filter(part=>part.startsWith(name+'='));
  return matches.length===1?matches[0].slice(name.length+1):null;
}
export function setCookie(name,value,maxAge=COOKIE_TTL_SECONDS) {
  return name+'='+value+'; Path=/; Max-Age='+maxAge+'; Secure; HttpOnly; SameSite=Strict';
}
