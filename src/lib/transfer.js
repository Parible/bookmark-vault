import { LIMITS, normalizeBookmark, collectionName } from './model.js';
export function parseJson(text) {
  const body = JSON.parse(text);
  const rows = Array.isArray(body) ? body : body?.bookmarks;
  if (!Array.isArray(rows)) throw new Error('Expected a JSON array or a bookmarks export.');
  if (rows.length > LIMITS.importRows) throw new Error(`Import up to ${LIMITS.importRows} bookmarks at a time.`);
  const names = new Map(Array.isArray(body?.collections) ? body.collections.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string').map(c => [c.id, c.name]) : []);
  const collections = [...new Set(Array.isArray(body?.collections) ? body.collections.map(c => typeof c === 'string' ? c : c?.name).filter(n => typeof n === 'string').map(n => n.trim().slice(0, LIMITS.collection)).filter(Boolean) : [])];
  if (collections.length > LIMITS.importRows) throw new Error('Too many collections.');
  return { rows: rows.map(r => r && typeof r === 'object' ? { ...r, collection: typeof r.collection === 'string' ? r.collection : names.get(r.collectionId) || '' } : r), collections };
}
export function parseHtml(text, documentRef = document) {
  // A template is inert: imported HTML never enters the live DOM; no scripts or images are executed.
  const template = documentRef.createElement('template');
  template.innerHTML = text;
  const rows = []; const collections = new Set();
  function walk(root, folder = '') {
    let pending = '';
    for (const el of root.children) {
      if (el.tagName === 'H3') { pending = el.textContent.trim(); continue; }
      if (el.tagName === 'A' && el.hasAttribute('href')) {
        rows.push({ url: el.getAttribute('href'), title: el.textContent, collection: folder, tags: el.getAttribute('tags') || '', favorite: el.getAttribute('data-favorite') === 'true', description: el.getAttribute('data-description') || '' });
        if (rows.length > LIMITS.importRows) throw new Error('Too many bookmarks.');
      } else if (el.tagName === 'DL') {
        const group = pending ? [folder, pending].filter(Boolean).join(' / ') : folder;
        if (group) collections.add(group); walk(el, group); pending = '';
      } else {
        // Browser parsers commonly nest a DL under the preceding DT.
        walk(el, folder);
        if (el.tagName === 'DT') { const h = [...el.children].find(c => c.tagName === 'H3'); if (h && ![...el.children].some(c => c.tagName === 'DL')) pending = h.textContent.trim(); }
      }
    }
  }
  walk(template.content);
  if (collections.size > LIMITS.importRows) throw new Error('Too many collections.');
  return { rows, collections: [...collections] };
}
export function exportJson(bookmarks, collections) {
  const names = new Map(collections.map(c => [c.id, c.name]));
  return JSON.stringify({ version: 1, collections: collections.map(c => ({ name: c.name })), bookmarks: bookmarks.map(b => ({ ...normalizeBookmark(b), collectionId: undefined, collection: names.get(b.collectionId) || '' })) }, null, 2);
}
const escape = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function exportHtml(bookmarks, collections) {
  const groups = new Map(collections.map(c => [c.id, { name: collectionName(c.name), rows: [] }]));
  const free = [];
  for (const row of bookmarks) { const b = normalizeBookmark(row); (groups.get(b.collectionId)?.rows || free).push(b); }
  const anchor = b => `    <DT><A HREF="${escape(b.url)}" TAGS="${escape(b.tags.join(','))}" DATA-FAVORITE="${b.favorite}" DATA-DESCRIPTION="${escape(b.description)}">${escape(b.title)}</A>\n`;
  return '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE><H1>Bookmarks</H1>\n<DL><p>\n' + free.map(anchor).join('') + [...groups.values()].map(g => `  <DT><H3>${escape(g.name)}</H3>\n  <DL><p>\n${g.rows.map(anchor).join('')}  </DL><p>\n`).join('') + '</DL><p>\n';
}
export function downloadFile(filename, text, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
