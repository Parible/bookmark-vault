import { normalizeUrl, planImport } from './model.js';

export const SYNC_INTERVAL = 60 * 60 * 1000;
export const MAX_SYNC_ROWS = 500;
const USER = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
const key = uid => `bookmark-vault.smart-sync.${uid}`;
export function normalizeSyncSettings(value) {
  const username = typeof value?.username === 'string' ? value.username.trim() : '';
  return { username: USER.test(username) ? username : '', github: value?.github === true && USER.test(username), readmes: value?.readmes === true, stars: value?.stars === true };
}
export function readSyncSettings(uid, storage = globalThis.localStorage) {
  try { return normalizeSyncSettings(JSON.parse(storage?.getItem(key(uid)) || '{}')); } catch { return normalizeSyncSettings({}); }
}
export function writeSyncSettings(uid, value, storage = globalThis.localStorage, strict = false) {
  const settings = normalizeSyncSettings(value);
  try { if(strict&&!storage)throw new Error('Browser storage is unavailable.'); storage?.setItem(key(uid), JSON.stringify(settings)); } catch(e) { if(strict)throw e; /* session still works */ }
  return settings;
}
// No embedded credentials, query parameters, fragments, local hosts, or numeric hosts.
export function syncUrl(raw) {
  try {
    const u = new URL(normalizeUrl(raw));
    if (u.protocol !== 'https:' || u.search || u.hash || u.port || !u.hostname.includes('.') || /^(?:\d+[.]|\[)/.test(u.hostname) || /\.(?:local|localhost|internal|test|invalid|example|onion|lan|home|corp)$/i.test(u.hostname)) return null;
    return u.href;
  } catch { return null; }
}
export function readmeLinks(markdown) {
  if (typeof markdown !== 'string') return [];
  // Deliberately ignore fenced code, HTML, image syntax and image-badge links.
  const stripped = markdown.slice(0, 150000).replace(/^\s*([`~])\1{2,}[^\n]*\n[\s\S]*?^\s*\1{3,}[^\n]*$/gm, '').replace(/<!--[^]*?-->/g, '').replace(/\[!\[[^\n]*?\]\([^\n]*?\)\]\([^\n]*?\)/g, '').replace(/!\[[^\n]*?\]\([^\n]*?\)/g, '');
  const result = [];
  const pattern = /\[([^\]\n]+)\]\((https:\/\/[^\s)]+)(?:\s+["'][^\n]*?["'])?\)|<(https:\/\/[^\s>]+)>/gi;
  for (const m of stripped.matchAll(pattern)) {
    const url = syncUrl(m[2] || m[3]);
    if (url) result.push({ url, title: (m[1] || new URL(url).hostname).trim() });
    if (result.length >= 30) break;
  }
  return result;
}
const githubRow = (url, title, description, extraTag) => ({ url, title, description, collection: 'GitHub', tags: ['github', ...(extraTag ? [extraTag] : [])], favorite: false });
export async function fetchGithubLinks({ username, readmes = false, stars = false, fetcher = fetch, signal }) {
  if (!USER.test(username)) throw new Error('Enter a valid GitHub username.');
  let requests = 0; const warnings = [];
  const get = async (path, allowMissing = false) => {
    if (++requests > 42) throw new Error('GitHub request limit reached. Try again later.');
    const response = await fetcher('https://api.github.com' + path, { headers:{ Accept:'application/vnd.github+json' }, credentials:'omit', redirect:'error', cache:'no-store', signal });
    if (allowMissing && response.status === 404) return null;
    if (!response.ok) throw new Error(response.status === 403 || response.status === 429 ? 'GitHub rate limit or access restriction. Try again later.' : `GitHub request failed (${response.status}). Check the username.`);
    return response.json();
  };
  const list = async (path, limit) => {
    const items = [];
    for (let page=1; page<=limit; page++) {
      const data = await get(`${path}${path.includes('?')?'&':'?'}per_page=100&page=${page}`);
      if (!Array.isArray(data)) throw new Error('Unexpected GitHub response.');
      items.push(...data);
      if(data.length < 100) return items;
    }
    warnings.push('Repository or star listing reached its scan limit.');
    return items;
  };
  const user = encodeURIComponent(username);
  const repos = await list(`/users/${user}/repos?type=owner&sort=updated&direction=desc`, 3);
  const rows = [], seen = new Set();
  const add = (raw, title, description, tag) => {
    const url = syncUrl(raw);
    if (url && !seen.has(url) && rows.length < MAX_SYNC_ROWS) { seen.add(url); rows.push(githubRow(url, title, description, tag)); }
  };
  for(const r of repos) {
    if (!r || r.private || r.archived || r.fork || typeof r.name !== 'string') continue;
    if (r.homepage) add(r.homepage, r.name, r.description, 'project');
  }
  if (readmes) {
    const eligible = repos.filter(r => r && !r.private && !r.archived && !r.fork && typeof r.name==='string');
    if(eligible.length>30) warnings.push('Readmes: scanned the 30 most recently updated eligible repositories.');
    for (const r of eligible.slice(0,30)) {
      if (rows.length >= MAX_SYNC_ROWS) break;
      const doc = await get(`/repos/${user}/${encodeURIComponent(r.name)}/readme`, true);
      if (!doc || doc.encoding !== 'base64' || typeof doc.content !== 'string' || doc.content.length > 210000) continue;
      let markdown; try { markdown = new TextDecoder().decode(Uint8Array.from(atob(doc.content), c=>c.charCodeAt(0))); } catch { continue; }
      for (const link of readmeLinks(markdown)) add(link.url, link.title, `From ${username}/${r.name} README`, 'readme');
    }
  }
  if (stars) {
    for (const r of await list(`/users/${user}/starred?sort=updated&direction=desc`, 3)) {
      if (r && !r.private && typeof r.full_name === 'string') add(r.html_url, r.full_name, r.description, 'starred');
    }
  }
  if(rows.length === MAX_SYNC_ROWS) warnings.push('Link limit reached; only the first 500 links were included.');
  return { rows, warnings };
}
export function smartImportPlan(rows, bookmarks, collections) {
  return planImport(rows.slice(0,MAX_SYNC_ROWS).flatMap(row=> {
    const url=syncUrl(row?.url); return url ? [{ ...row, url }] : [];
  }), bookmarks, collections);
}

// Smart imports have stable IDs, unlike manually created/imported bookmarks.
// Never use a tag or collection alone to decide whether a bookmark can be removed.
const SMART_ID = /^smart-[a-f0-9]{64}$/;
const exclusionKey = uid => `bookmark-vault.smart-sync.removed.${uid}`;
export const isSmartBookmark = b => SMART_ID.test(b?.id || '');
export async function smartId(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return 'smart-' + Array.from(new Uint8Array(digest), n=>n.toString(16).padStart(2,'0')).join('');
}
export const smartBookmarkId = url => smartId('bookmark:'+url);
export function syncedBookmarks(bookmarks, collections, source = 'all') {
  const groups = new Map(collections.map(c=>[c.id,c.name.toLowerCase()]));
  return bookmarks.filter(b=>{
    if(!isSmartBookmark(b))return false;
    if(source==='all')return true;
    const tags=(Array.isArray(b.tags)?b.tags:[]).map(t=>String(t).toLowerCase());
    const sources=['github','vercel'].filter(s=>tags.includes(s));
    const group=groups.get(b.collectionId);
    // If someone edited the source tags/collection and they now conflict,
    // only the all-source cleanup is unambiguous.
    if(sources.length>1 || (sources.length===1&&['github','vercel'].includes(group)&&group!==sources[0]))return false;
    return sources.length===1 ? sources[0]===source : group===source;
  });
}
// Store only hashed identities, scoped to the same account/browser as Smart Sync.
// Fail closed if browser storage is unavailable so a deleted link cannot silently return.
export function readRemovedLinks(uid, storage=globalThis.localStorage) {
  if(!storage)throw new Error('Browser storage is unavailable. Smart Sync cannot remember removed links.');
  const values=JSON.parse(storage.getItem(exclusionKey(uid)) || '[]');
  if(!Array.isArray(values)||values.some(id=>typeof id!=='string'||!SMART_ID.test(id)))throw new Error('Removed-link settings could not be read. Reset them in Smart Sync settings.');
  return new Set(values);
}
export async function rememberRemovedLinks(uid, bookmarks, storage=globalThis.localStorage) {
  const ids = new Set(bookmarks.filter(isSmartBookmark).map(b=>b.id));
  const urls = bookmarks.map(b=>syncUrl(b.url)).filter(Boolean);
  for(const id of await Promise.all(urls.map(smartBookmarkId)))ids.add(id);
  if(!ids.size)return;
  const excluded=readRemovedLinks(uid,storage);
  for(const id of ids)excluded.add(id);
  storage.setItem(exclusionKey(uid),JSON.stringify([...excluded]));
}
export async function filterRemovedRows(rows, excluded) {
  const items=await Promise.all(rows.map(async row=>({row,id:await smartBookmarkId(syncUrl(row.url)||row.url)})));
  const eligible=items.filter(item=>!excluded.has(item.id)).map(item=>item.row);
  return {eligible,skipped:rows.length-eligible.length};
}
export function clearRemovedLinks(uid, storage=globalThis.localStorage) {
  if(!storage)throw new Error('Browser storage is unavailable.');
  storage.removeItem(exclusionKey(uid));
}

// Disconnect the selected sources before deleting anything. A failed disconnect
// must never be reported as a successful unsync or trigger a destructive cleanup.
export async function runUnsync({source,remove,disconnectGithub,disconnectVercel,removeImported}) {
  if(!['github','vercel','all'].includes(source))throw new Error('Unknown Smart Sync source.');
  if(source==='github'||source==='all')await disconnectGithub();
  if(source==='vercel'||source==='all')await disconnectVercel();
  return remove?removeImported(source):0;
}
