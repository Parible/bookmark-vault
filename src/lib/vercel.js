import { normalizeUrl, LIMITS } from './model.js';
export class VercelRequestError extends Error {
  constructor(status) {
    super('Vercel request failed ('+status+'). Check token permissions and team ID.');
    this.status=status;
  }
}
export async function fetchVercelProjects({ token, teamId = '', fetcher = fetch, signal }) {
  if (typeof token !== 'string' || !token.trim()) throw new Error('A Vercel access token is required.');
  const rows = []; let until; const cursors = new Set();
  do {
    const endpoint = new URL('https://api.vercel.com/v9/projects');
    endpoint.searchParams.set('limit', '100');
    if (teamId.trim()) endpoint.searchParams.set('teamId', teamId.trim());
    if (until) endpoint.searchParams.set('until', until);
    const res = await fetcher(endpoint.toString(), { headers: { Authorization: `Bearer ${token.trim()}` }, redirect: 'error', cache: 'no-store', signal });
    if (!res.ok) throw new VercelRequestError(res.status);
    const data = await res.json();
    if (!Array.isArray(data.projects)) throw new Error('Unexpected Vercel response.');
    for (const p of data.projects) {
      if (!p || typeof p.name !== 'string') continue;
      const prod = p.targets?.production;
      const aliases = prod?.alias || [];
      const address = Array.isArray(aliases) ? aliases.find(a => typeof a === 'string') : undefined;
      const candidate = address || prod?.url;
      if (!candidate) continue; // Never invent a deployment hostname.
      try { rows.push({ url: normalizeUrl(candidate), title: p.name, collection: 'Vercel', tags: ['vercel'], favorite: false }); } catch { /* ignore unsafe URLs */ }
      if (rows.length > LIMITS.importRows) throw new Error('Too many Vercel projects for one import.');
    }
    until = data.pagination?.next;
    if (until) { if (cursors.has(until) || cursors.size >= 100) throw new Error('Unexpected Vercel pagination.'); cursors.add(until); }
  } while (until);
  return rows;
}
