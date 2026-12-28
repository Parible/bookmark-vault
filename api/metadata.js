import { fetchMetadata, publicUrl } from '../server/link-metadata.js';
import { verifyIdToken, allowRequest } from '../server/preview-auth.js';
const headers = { 'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff' };
const reply = (body, status = 200) => Response.json(body, { status, headers });
export async function POST(request) {
  const project = process.env.VITE_FIREBASE_PROJECT_ID;
  const bearer = request.headers.get('authorization') || '';
  let uid;
  try { uid = await verifyIdToken(bearer.startsWith('Bearer ') ? bearer.slice(7) : '', project); }
  catch { return reply({ error:'Sign in to load link metadata.' }, 401); }
  if (!allowRequest(uid)) return reply({ error:'Preview limit reached. Try again later.' }, 429);
  try {
    if (!(request.headers.get('content-type') || '').startsWith('application/json') || Number(request.headers.get('content-length') || 0) > 8192) return reply({ error:'Invalid request.' }, 400);
    const reader = request.body?.getReader(); if (!reader) return reply({error:'Invalid request.'},400);
    const decoder = new TextDecoder(); let body = '', length = 0;
    while (true) { const {done,value} = await reader.read(); if (done) break; length += value.byteLength; if (length > 8192) { await reader.cancel(); return reply({error:'Invalid request.'},400); } body += decoder.decode(value,{stream:true}); }
    body += decoder.decode(); const {url} = JSON.parse(body);
    const host = new URL(request.url).hostname;
    publicUrl(url,{ownHost:host});
    return reply(await fetchMetadata(url, host));
  } catch { return reply({error:'No public preview is available for this link.'},400); }
}
export function GET() { return reply({error:'Method not allowed.'},405); }
