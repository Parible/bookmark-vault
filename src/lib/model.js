export const LIMITS = Object.freeze({ url: 4096, title: 250, description: 2000, collection: 100, tags: 20, tag: 50, importBytes: 10 * 1024 * 1024, importRows: 5000 });
const clean = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';
export function normalizeUrl(raw) {
  const input = typeof raw === 'string' ? raw.trim() : '';
  if (!input || input.length > LIMITS.url || /[\u0000-\u0020\u007f]/.test(input)) throw new Error('Enter a valid web address.');
  const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(input) ? input : `https://${input}`);
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.href.length > LIMITS.url) throw new Error('Only HTTP and HTTPS links without embedded credentials are supported.');
  return url.href;
}
export function normalizeTags(value) {
  const input = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const tags = new Map();
  for (const v of input) { const tag = clean(v, LIMITS.tag); if (tag && !tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag); }
  return [...tags.values()].slice(0, LIMITS.tags);
}
export function normalizeBookmark(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid bookmark.');
  const url = normalizeUrl(raw.url);
  return { url, title: clean(raw.title, LIMITS.title) || new URL(url).hostname, description: clean(raw.description, LIMITS.description), collectionId: clean(raw.collectionId, 128), tags: normalizeTags(raw.tags), favorite: raw.favorite === true };
}
export function collectionName(v) { const name = clean(v, LIMITS.collection); if (!name) throw new Error('Enter a collection name.'); return name; }
export function safeFavorites(bookmarks) { return bookmarks.filter(b => b.favorite === true); }
export function filterBookmarks(bookmarks, collections, { search = '', favorite = false, collection = 'all', tag = '', sort = 'newest' } = {}) {
  const names = new Map(collections.map(c => [c.id, c.name]));
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return bookmarks.filter(b => {
    const id = names.has(b.collectionId) ? b.collectionId : '';
    const tags = normalizeTags(b.tags);
    const haystack = [b.title, b.url, b.description, names.get(id), ...tags].join(' ').toLowerCase();
    return (!favorite || b.favorite === true) && (collection === 'all' || collection === id) && (!tag || tags.some(t => t.toLowerCase() === tag.toLowerCase())) && terms.every(t => haystack.includes(t));
  }).sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : sort === 'oldest' ? (a.createdAt?.seconds ?? 0) - (b.createdAt?.seconds ?? 0) : (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
}
export function domain(url) { try { return new URL(normalizeUrl(url)).hostname.replace(/^www\./, ''); } catch { return 'Invalid link'; } }
export function safeHref(url) { try { return normalizeUrl(url); } catch { return undefined; } }
export function planImport(rows, bookmarks, collections) {
  const existing = new Set(bookmarks.map(b => { try { return normalizeUrl(b.url); } catch { return ''; } }));
  const names = new Map(collections.map(c => [c.name.toLowerCase(), c.id]));
  const proposed = new Map(); const accepted = []; let duplicates = 0, invalid = 0;
  for (const raw of rows) {
    try {
      const b = normalizeBookmark(raw);
      if (existing.has(b.url)) { duplicates++; continue; }
      const group = clean(raw.collection, LIMITS.collection);
      if (group) {
        const key = group.toLowerCase();
        if (!names.has(key)) proposed.set(key, group);
        b.collectionId = names.get(key) || '';
      } else b.collectionId = '';
      existing.add(b.url); accepted.push({ bookmark: b, collection: group });
    } catch { invalid++; }
  }
  return { accepted, collections: [...proposed.values()], duplicates, invalid };
}
