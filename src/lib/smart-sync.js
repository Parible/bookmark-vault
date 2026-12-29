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
export function writeSyncSettings(uid, value, storage = globalThis.localStorage) {
  const settings = normalizeSyncSettings(value);
  try { storage?.setItem(key(uid), JSON.stringify(settings)); } catch { /* session still works */ }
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
