import { createPublicKey, verify } from 'node:crypto';
const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certificates = {}, expires = 0, pending;
const parse = part => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
async function lookupCert(kid) {
  if (Date.now() < expires) return certificates[kid];
  if (!pending) pending = (async () => {
    const r = await fetch(CERT_URL, { signal: AbortSignal.timeout(4000), redirect: 'error' });
    if (!r.ok) throw Error('Auth certificates unavailable');
    certificates = await r.json();
    const maxAge = Number(r.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1] || 300);
    expires = Date.now() + Math.min(maxAge, 3600) * 1000;
  })().finally(() => { pending = null; });
  await pending; return certificates[kid];
}
export async function verifyIdToken(token, project, getCert = lookupCert, now = Math.floor(Date.now()/1000)) {
  if (!project || typeof token !== 'string' || token.length > 8192) throw Error('Unauthorized');
  const parts = token.split('.'); if (parts.length !== 3 || parts.some(p => !/^[\w-]+$/.test(p))) throw Error('Unauthorized');
  const header = parse(parts[0]), p = parse(parts[1]);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !/^[a-f0-9]{1,128}$/i.test(header.kid) ||
    p.aud !== project || p.iss !== `https://securetoken.google.com/${project}` ||
    typeof p.sub !== 'string' || !p.sub || p.sub.length > 128 ||
    !Number.isInteger(p.exp) || p.exp <= now || !Number.isInteger(p.iat) || p.iat > now+30 ||
    !Number.isInteger(p.auth_time) || p.auth_time > now+30 ||
    !['google.com','github.com'].includes(p.firebase?.sign_in_provider)) throw Error('Unauthorized');
  const cert = await getCert(header.kid);
  if (!cert || !verify('RSA-SHA256', Buffer.from(parts.slice(0,2).join('.')), createPublicKey(cert), Buffer.from(parts[2], 'base64url'))) throw Error('Unauthorized');
  return p.sub;
}
// Best-effort per-warm-instance abuse controls; no paid shared limiter.
const buckets = new Map(); let windowStart = 0, total = 0;
export function allowRequest(uid, now = Date.now()) {
  if (now - windowStart >= 600_000) { buckets.clear(); windowStart = now; total = 0; }
  const count = buckets.get(uid) || 0;
  if (count >= 60 || total >= 600) return false;
  buckets.set(uid, count + 1); total++; return true;
}
