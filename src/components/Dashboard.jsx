import { useEffect, useMemo, useRef, useState } from 'react';
import { subscribe, saveBookmark, removeBookmark, setFavorite, saveCollection, removeCollection, commitImport, subscribePreviews, savePreview, removePreview, clearPreviewImages, reconnect } from '../lib/store.js';
import { errorText, logout, linkProvider } from '../lib/firebase.js';
import { filterBookmarks, normalizeTags, collectionName } from '../lib/model.js';
import { previewFor } from '../lib/preview.js';
import { exportJson, exportHtml, downloadFile } from '../lib/transfer.js';
import BookmarkCard from './BookmarkCard.jsx';
import BookmarkDetails from './BookmarkDetails.jsx';
import BookmarkEditor from './BookmarkEditor.jsx';
import CollectionEditor from './CollectionEditor.jsx';
import Icon, { Logo } from './Icon.jsx';
import ImportDialog from './ImportDialog.jsx';
import Menu, { MenuItem } from './Menu.jsx';
const PAGE = 60, UNDO_MS = 6000, NOTICE_MS = 2800, SLOW_MS = 8000;
const STATUS = { ok: 'Synced across your devices', loading: 'Connecting', offline: 'Offline', error: 'Sync error' };
const PROVIDERS = [['google.com', 'google', 'Google'], ['github.com', 'github', 'GitHub']];
const count = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;

// A manual popover sits above open dialogs.
function Toast({ text, undo }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.showPopover?.(); }, []);
  return <div className="toast pop" role="status" popover="manual" ref={ref}><span>{text}</span>{undo && <button type="button" onClick={undo}>Undo</button>}</div>;
}
export default function Dashboard({ user }) {
  const uid = user.uid;
  const [allBookmarks, setBookmarks] = useState([]), [allCollections, setCollections] = useState([]), [entries, setEntries] = useState({}), [previewsReady, setPreviewsReady] = useState(false);
  const [metadata, setMetadata] = useState({}), [synced, setSynced] = useState({}), [slow, setSlow] = useState(false), [loadError, setLoadError] = useState(''), [error, setError] = useState(''), [toast, setToast] = useState(null);
  const [search, setSearch] = useState(''), [view, setView] = useState('all'), [tag, setTag] = useState(''), [sort, setSort] = useState('newest'), [limit, setLimit] = useState(PAGE);
  const [editor, setEditor] = useState(null), [collectionEditor, setCollectionEditor] = useState(null), [details, setDetails] = useState(''), [importOpen, setImport] = useState(false), [doomed, setDoomed] = useState(null);
  const [providers, setProviders] = useState(user.providerData.map(p => p.providerId));
  const doomedRef = useRef(null), toastTimer = useRef(0);

  useEffect(() => {
    let active = true; const cleanups = [];
    const listen = (kind, setter) => { try { cleanups.push(subscribe(uid, kind, (rows, meta) => { if (!active) return; setter(rows); setMetadata(m => ({ ...m, [kind]: { pending: meta.hasPendingWrites, cache: meta.fromCache } })); if (!meta.fromCache) setSynced(s => s[kind] ? s : { ...s, [kind]: true }); }, e => { if (active) { setter([]); setLoadError(errorText(e)); } })); } catch (e) { setLoadError(errorText(e)); } };
    listen('bookmarks', setBookmarks); listen('collections', setCollections);
    // Previews are optional: if their rules are not published yet, cards use automatic covers.
    try { cleanups.push(subscribePreviews(uid, items => { if (active) { setEntries(items); setPreviewsReady(true); } }, () => { if (active) { setEntries({}); setPreviewsReady(false); } })); } catch { /* reported by the listeners above */ }
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => { active = false; clearTimeout(timer); clearTimeout(toastTimer.current); cleanups.forEach(fn => fn()); clearPreviewImages(); };
  }, [uid]);

  const everSynced = !!synced.bookmarks && !!synced.collections, pending = Object.values(metadata).some(m => m.pending), cached = Object.values(metadata).some(m => m.cache);
  const phase = loadError ? 'error' : !everSynced ? (slow ? 'offline' : 'loading') : cached ? 'offline' : 'ok', locked = phase !== 'ok';

  const say = (text, undo) => { clearTimeout(toastTimer.current); setToast({ id: Date.now() + Math.random(), text, undo }); toastTimer.current = setTimeout(() => setToast(null), undo ? UNDO_MS : NOTICE_MS); };
  const attempt = async (work, message) => { setError(''); try { await work(); if (message) say(message); } catch (e) { setError(errorText(e)); } };

  // A deleted item disappears at once and is removed from the database when the time to undo has passed.
  const finishDelete = async () => {
    const item = doomedRef.current; if (!item) return;
    doomedRef.current = null; clearTimeout(item.timer);
    try {
      if (item.kind === 'collection') await removeCollection(uid, item.id);
      else { await removeBookmark(uid, item.id); if (item.hasPreview) await removePreview(uid, item.id).catch(() => {}); }
    } catch (e) { setError(errorText(e)); }
    setDoomed(current => current === item ? null : current);
  };
  const beginDelete = (item, message) => {
    finishDelete(); setError(''); setDetails('');
    item.timer = setTimeout(finishDelete, UNDO_MS); doomedRef.current = item; setDoomed(item);
    say(message, () => { if (doomedRef.current !== item) return; clearTimeout(item.timer); doomedRef.current = null; setDoomed(null); setToast(null); });
  };
  const finishRef = useRef(finishDelete); finishRef.current = finishDelete;
  useEffect(() => { const flush = () => finishRef.current(); window.addEventListener('pagehide', flush); return () => { window.removeEventListener('pagehide', flush); flush(); }; }, []);

  const bookmarks = useMemo(() => doomed?.kind === 'bookmark' ? allBookmarks.filter(b => b.id !== doomed.id) : allBookmarks, [allBookmarks, doomed]);
  const collections = useMemo(() => allCollections.filter(c => doomed?.kind !== 'collection' || c.id !== doomed.id).sort((a, b) => a.name.localeCompare(b.name)), [allCollections, doomed]);
  const names = useMemo(() => new Map(collections.map(c => [c.id, c.name])), [collections]);
  const tags = useMemo(() => [...new Map(bookmarks.flatMap(b => normalizeTags(b.tags)).map(t => [t.toLowerCase(), t])).values()].sort((a, b) => a.localeCompare(b)), [bookmarks]);
  const collectionId = view.startsWith('c:') ? view.slice(2) : '', current = collections.find(c => c.id === collectionId), shownView = collectionId && !current ? 'all' : view;
  const filtered = useMemo(() => filterBookmarks(bookmarks, collections, { search, tag, sort, favorite: shownView === 'favorites', collection: shownView === 'unfiled' ? '' : current ? current.id : 'all' }), [bookmarks, collections, search, tag, sort, shownView, current]);
  const opened = details && bookmarks.find(b => b.id === details), term = search.trim();
  useEffect(() => setLimit(PAGE), [search, tag, sort, view]);
  const go = next => { setView(next); setTag(''); }, showAll = () => { setSearch(''); go('all'); }, pickTag = t => { setView('all'); setSearch(''); setTag(tag.toLowerCase() === t.toLowerCase() ? '' : t); setDetails(''); };

  const save = async (bookmark, id, preview) => {
    if (locked) throw new Error('You are offline. Reconnect, then save again.');
    let savedId; try { savedId = await saveBookmark(uid, bookmark, id); } catch (e) { throw new Error(errorText(e)); }
    if (!id) { showAll(); setSort('newest'); }
    say(`Saved ${bookmark.title}`); setError('');
    if (!preview) return;
    try { if (!preview.automatic) await savePreview(uid, savedId, preview); else if (entries[savedId]) await removePreview(uid, savedId); } catch (e) { setError(`The bookmark was saved, but its preview was not. ${errorText(e)}`); }
  };
  const saveGroup = async (name, id) => {
    const cleaned = collectionName(name);
    if (collections.some(c => c.id !== id && c.name.toLowerCase() === cleaned.toLowerCase())) throw new Error('You already have a collection with that name.');
    try { await saveCollection(uid, cleaned, id); } catch (e) { throw new Error(errorText(e)); }
    say(id ? `Renamed to ${cleaned}` : `Created ${cleaned}`);
  };
  const exportData = format => { try { const date = new Date().toISOString().slice(0, 10); downloadFile(`bookmark-vault-${date}.${format}`, format === 'json' ? exportJson(bookmarks, collections) : exportHtml(bookmarks, collections), format === 'json' ? 'application/json' : 'text/html'); say(`Exported ${count(bookmarks.length, 'bookmark')}`); } catch (e) { setError(errorText(e)); } };
  const connect = (type, label) => attempt(async () => { const result = await linkProvider(type); setProviders(result.user.providerData.map(p => p.providerId)); }, `${label} connected`);
  const copy = async href => { try { await navigator.clipboard.writeText(href); say('Link copied'); } catch { setError('The link could not be copied. Open the site and copy its address instead.'); } };
  const actions = { uid, locked, onEdit: b => { setDetails(''); setEditor(b); }, onCopy: copy, onFavorite: b => attempt(() => setFavorite(uid, b.id, !b.favorite)), onDelete: b => beginDelete({ kind: 'bookmark', id: b.id, hasPreview: !!entries[b.id] }, `Deleted ${b.title}`) };
  const tabs = [['all', 'All'], ['favorites', 'Favorites'], ...collections.map(c => [`c:${c.id}`, c.name]), ['unfiled', 'Unfiled']];

  return <div className="app">
    <header className="bar top"><h1><Logo/>Bookmark Vault</h1>
      <label className="search"><span className="sr-only">Search bookmarks</span><Icon name="search"/><input type="search" placeholder="Search" value={search} onChange={e => setSearch(e.target.value)}/></label>
      <button type="button" className="button add" disabled={locked} onClick={() => setEditor({ collectionId: current?.id || '' })}><Icon name="plus"/><span>Add bookmark</span></button>
      <Menu label="Account and library" trigger={<Icon name="user" size={21}/>} triggerClass="icon-button account" panelClass="account-menu"><p className="account-name"><b>{user.displayName || user.email || 'Signed in'}</b>{user.displayName && user.email && <span>{user.email}</span>}<span role="status">{pending && phase === 'ok' ? 'Syncing' : STATUS[phase]}</span></p>
        <MenuItem icon="import" disabled={locked} onClick={() => setImport(true)}>Import bookmarks</MenuItem><MenuItem icon="export" disabled={locked} onClick={() => exportData('json')}>Export as JSON</MenuItem><MenuItem icon="export" disabled={locked} onClick={() => exportData('html')}>Export as HTML</MenuItem><MenuItem icon="folder" disabled={locked} onClick={() => setCollectionEditor({})}>New collection</MenuItem>
        {PROVIDERS.filter(([id]) => !providers.includes(id)).map(([id, type, label]) => <MenuItem key={id} icon="plus" onClick={() => connect(type, label)}>Connect {label}</MenuItem>)}
        <MenuItem icon="back" onClick={() => attempt(async () => { await finishDelete(); await logout(); })}>Sign out</MenuItem></Menu></header>
    <div className="bar filters"><nav className="tabs" aria-label="Collections">{tabs.map(([key, label]) => <button type="button" key={key} aria-pressed={shownView === key && !tag} onClick={() => go(key)}>{label}</button>)}</nav>
      {current && !tag && <Menu label={`More actions for ${current.name}`} trigger={<Icon name="dots"/>}><MenuItem icon="edit" disabled={locked} onClick={() => setCollectionEditor({ current })}>Rename</MenuItem><MenuItem icon="trash" danger disabled={locked} onClick={() => { go('all'); beginDelete({ kind: 'collection', id: current.id }, `Deleted ${current.name}. Its bookmarks are now unfiled.`); }}>Delete collection</MenuItem></Menu>}
      {tags.length > 0 && <Menu trigger={<>Tags <Icon name="down" size={18}/></>} triggerClass="pill" panelClass="tag-menu">{tags.map(t => <button type="button" className="tag" key={t} aria-pressed={tag.toLowerCase() === t.toLowerCase()} onClick={() => pickTag(t)}>{t}</button>)}</Menu>}
      <label className="sort"><span className="sr-only">Sort bookmarks</span><select value={sort} onChange={e => setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A to Z</option></select></label></div>
    {(term || tag) && everSynced && <div className="found"><span role="status">{count(filtered.length, 'result')}{term && ` for “${term}”`}{tag && ` tagged ${tag}`}</span><button type="button" className="tag" onClick={showAll}>Clear <Icon name="x" size={16}/></button></div>}
    {phase === 'error' && <div className="note bad" role="alert"><span>Your library did not load. {loadError}</span><button type="button" className="button" onClick={() => location.reload()}>Try again</button></div>}
    {phase === 'offline' && <div className="note" role="status"><span>{everSynced ? 'You are offline. You can still browse. Adding and editing return when you reconnect.' : 'Your library cannot be reached yet. It opens as soon as you are connected.'}</span><button type="button" className="button secondary" onClick={() => reconnect().catch(() => {})}>Try again</button></div>}
    {error && <div className="note bad" role="alert"><span>{error}</span><button type="button" className="icon-button" aria-label="Dismiss" onClick={() => setError('')}><Icon name="x"/></button></div>}
    <main className="grid">
      {phase === 'loading' && <><span className="sr-only" role="status">Loading your bookmarks</span>{Array.from({ length: 8 }, (_, i) => <div className="card skeleton" key={i} aria-hidden="true"><span className="picture"/><div className="card-foot"><i className="bone tile-bone"/><span><i className="bone"/><i className="bone short"/></span></div></div>)}</>}
      {everSynced && phase !== 'error' && filtered.slice(0, limit).map(b => <BookmarkCard key={b.id} bookmark={b} preview={previewFor(b, entries)} onDetails={x => setDetails(x.id)} {...actions}/>)}
      {everSynced && phase !== 'error' && !filtered.length && (bookmarks.length ? <div className="empty"><h2>No bookmarks {term || tag ? 'match' : 'here yet'}</h2><p>{term || tag ? 'Try fewer words, or go back to all bookmarks.' : 'Add a link, or go back to all bookmarks.'}</p><button type="button" className="button" onClick={showAll}>Show all bookmarks</button></div>
        : <div className="empty first"><div className="fan blank" aria-hidden="true">{[0, 1, 2].map(i => <div className="fan-card" key={i}><span/><div><i className="bone tile-bone"/><i className="bone"/></div></div>)}</div><h2>Save your first bookmark</h2><p>Add a link, or bring in the ones from your browser.</p><div className="empty-actions"><button type="button" className="button" disabled={locked} onClick={() => setEditor({ collectionId: current?.id || '' })}>Add a link</button><button type="button" className="button raised" disabled={locked} onClick={() => setImport(true)}>Import bookmarks</button></div></div>)}
      {everSynced && phase !== 'error' && filtered.length > limit && <div className="more"><button type="button" className="button raised" onClick={() => setLimit(n => n + PAGE)}>Show {Math.min(PAGE, filtered.length - limit)} more</button></div>}
    </main>
    {opened && <BookmarkDetails bookmark={opened} preview={previewFor(opened, entries)} collection={names.get(opened.collectionId)} onTag={pickTag} close={() => setDetails('')} {...actions}/>}
    {editor && <BookmarkEditor uid={uid} initial={editor} preview={editor.id ? previewFor(editor, entries) : null} previewsReady={previewsReady} bookmarks={bookmarks} collections={collections} onSave={save} close={() => setEditor(null)}/>}
    {collectionEditor && <CollectionEditor current={collectionEditor.current} onSave={saveGroup} close={() => setCollectionEditor(null)}/>}
    {importOpen && <ImportDialog bookmarks={bookmarks} collections={collections} commit={async (data, progress) => { const plan = await commitImport(uid, data, bookmarks, collections, progress); showAll(); say(`Imported ${count(plan.accepted.length, 'bookmark')}`); }} close={() => setImport(false)}/>}
    {toast && <Toast key={toast.id} {...toast}/>}
  </div>;
}
