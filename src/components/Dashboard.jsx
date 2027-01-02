import { useEffect, useMemo, useRef, useState } from 'react';
import { subscribe, saveBookmark, removeBookmarks, setFavorite, saveCollection, removeCollection, commitImport, subscribePreferences, savePreferences, reconnect } from '../lib/store.js';
import { errorText, logout, linkProvider } from '../lib/firebase.js';
import { filterBookmarks, normalizeTags, collectionName } from '../lib/model.js';
import { DEFAULT_PREFERENCES, DEFAULT_TAGS, GRID_OPTIONS, normalizeGrid, readPreviewMode, writePreviewMode, readTheme, writeTheme } from '../lib/settings.js';
import SettingsPage from './SettingsPage.jsx';
import useSmartSync from '../lib/useSmartSync.js';
import Avatar from './Avatar.jsx';
import {clearMetadata} from '../lib/metadata.js';
import { exportJson, exportHtml, downloadFile } from '../lib/transfer.js';
import BookmarkCard from './BookmarkCard.jsx';
import BookmarkDetails from './BookmarkDetails.jsx';
import BookmarkEditor from './BookmarkEditor.jsx';
import CollectionEditor from './CollectionEditor.jsx';
import Icon, { Logo } from './Icon.jsx';
import ImportDialog from './ImportDialog.jsx';
import Menu, { MenuItem } from './Menu.jsx';
import Modal from './Modal.jsx';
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
  const [allBookmarks, setBookmarks] = useState([]), [allCollections, setCollections] = useState([]);
  const [grid, setGrid] = useState(DEFAULT_PREFERENCES.grid), [gridStatus, setGridStatus] = useState('loading');
  const [previewMode, setPreviewMode] = useState(() => readPreviewMode(uid)), [theme,setTheme] = useState(readTheme);
  const [settingsOpen, setSettingsOpen] = useState(() => location.hash === '#settings');
  const [foreground, setForeground] = useState(() => document.visibilityState !== 'hidden');
  const [metadata, setMetadata] = useState({}), [synced, setSynced] = useState({}), [slow, setSlow] = useState(false), [loadError, setLoadError] = useState(''), [error, setError] = useState(''), [toast, setToast] = useState(null);
  const [search, setSearch] = useState(''), [view, setView] = useState('all'), [tag, setTag] = useState(''), [sort, setSort] = useState('newest'), [limit, setLimit] = useState(PAGE);
  const [editor, setEditor] = useState(null), [collectionEditor, setCollectionEditor] = useState(null), [details, setDetails] = useState(''), [importOpen, setImport] = useState(false), [doomed, setDoomed] = useState(null);
  const [selecting,setSelecting]=useState(false), [selected,setSelected]=useState(()=>new Set());
  const [bulk,setBulk]=useState(null), [bulkError,setBulkError]=useState('');
  const [providers, setProviders] = useState(user.providerData.map(p => p.providerId));
  const doomedRef = useRef(null), toastTimer = useRef(0);

  useEffect(() => {
    let active = true; const cleanups = [];
    const listen = (kind, setter) => { try { cleanups.push(subscribe(uid, kind, (rows, meta) => { if (!active) return; setter(rows); setMetadata(m => ({ ...m, [kind]: { pending: meta.hasPendingWrites, cache: meta.fromCache } })); if (!meta.fromCache) setSynced(s => s[kind] ? s : { ...s, [kind]: true }); }, e => { if (active) { setter([]); setLoadError(errorText(e)); } })); } catch (e) { setLoadError(errorText(e)); } };
    listen('bookmarks', setBookmarks); listen('collections', setCollections);
    // Settings failure must never prevent the private library from loading.
    try { cleanups.push(subscribePreferences(uid, (prefs, meta) => { if (active && !meta.fromCache) { setGrid(prefs.grid); setGridStatus('ready'); } }, () => { if (active) setGridStatus('error'); })); }
    catch { setGridStatus('error'); }
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => { active = false; clearTimeout(timer); clearTimeout(toastTimer.current); cleanups.forEach(fn => fn()); };
  }, [uid]);

  const everSynced = !!synced.bookmarks && !!synced.collections, pending = Object.values(metadata).some(m => m.pending), cached = Object.values(metadata).some(m => m.cache);
  const phase = loadError ? 'error' : !everSynced ? (slow ? 'offline' : 'loading') : cached ? 'offline' : 'ok', locked = phase !== 'ok';

  const smartSync = useSmartSync(uid, !locked && !pending, foreground && !selecting && !doomed && !bulk);

  const say = (text, undo) => { clearTimeout(toastTimer.current); setToast({ id: Date.now() + Math.random(), text, undo }); toastTimer.current = setTimeout(() => setToast(null), undo ? UNDO_MS : NOTICE_MS); };
  const attempt = async (work, message) => { setError(''); try { await work(); if (message) say(message); } catch (e) { setError(errorText(e)); } };

  // A deleted item disappears at once and is removed from the database when the time to undo has passed.
  const finishDelete = async () => {
    const item = doomedRef.current; if (!item) return;
    doomedRef.current = null; clearTimeout(item.timer);
    try {
      if (item.kind === 'collection') await removeCollection(uid, item.id);
      else { await removeBookmarks(uid,[item.bookmark]); smartSync.refreshRemoved(); }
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
  const tags = useMemo(() => [...new Map([...DEFAULT_TAGS,...bookmarks.flatMap(b => normalizeTags(b.tags))].map(t => [t.toLowerCase(), t])).values()].sort((a,b)=>a.localeCompare(b)), [bookmarks]);
  const collectionId = view.startsWith('c:') ? view.slice(2) : '', current = collections.find(c => c.id === collectionId), shownView = collectionId && !current ? 'all' : view;
  const filtered = useMemo(() => filterBookmarks(bookmarks, collections, { search, tag, sort, favorite: shownView === 'favorites', collection: shownView === 'unfiled' ? '' : current ? current.id : 'all' }), [bookmarks, collections, search, tag, sort, shownView, current]);
  const opened = details && bookmarks.find(b => b.id === details), term = search.trim();
  useEffect(() => {setLimit(PAGE);setSelected(new Set());}, [search, tag, sort, view]);
  const selectedBookmarks=filtered.filter(b=>selected.has(b.id));
  const selectionLocked=locked||pending||smartSync.busy||smartSync.vercelPending||!!doomed;
  const exitSelection=()=>{setSelecting(false);setSelected(new Set());};
  const toggleSelected=id=>setSelected(current=>{const next=new Set(current);if(next.has(id))next.delete(id);else next.add(id);return next;});
  const toggleAll=()=>setSelected(selectedBookmarks.length===filtered.length?new Set():new Set(filtered.map(b=>b.id)));
  const deleteSelected=async()=>{
    setBulkError('');
    try {
      const n=await smartSync.deleteSelected(bulk);
      setBulk(null);exitSelection();say(`Deleted ${count(n,'bookmark')}`);
    }catch(e){setBulkError(errorText(e));}
  };
  const go = next => { setView(next); setTag(''); }, showAll = () => { setSearch(''); go('all'); }, pickTag = t => { setView('all'); setSearch(''); setTag(tag.toLowerCase() === t.toLowerCase() ? '' : t); setDetails(''); };

  const save = async (bookmark, id) => {
    if (locked) throw new Error('You are offline. Reconnect, then save again.');
    try { await saveBookmark(uid, bookmark, id); } catch (e) { throw new Error(errorText(e)); }
    if (!id) { showAll(); setSort('newest'); }
    say(`Saved ${bookmark.title}`); setError('');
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
  const actions = { uid, locked:locked||smartSync.busy, onEdit: b => { setDetails(''); setEditor(b); }, onCopy: copy, onFavorite: b => attempt(() => setFavorite(uid, b.id, !b.favorite)), onDelete: b => beginDelete({ kind: 'bookmark', id: b.id, bookmark:b }, `Deleted ${b.title}`) };
  const tabs = [['all', 'All'], ['favorites', 'Favorites'], ...collections.map(c => [`c:${c.id}`, c.name]), ['unfiled', 'Unfiled']];

  useEffect(() => {
    const update = () => setSettingsOpen(location.hash === '#settings');
    window.addEventListener('hashchange', update); return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => { const update = () => setForeground(document.visibilityState !== 'hidden'); document.addEventListener('visibilitychange', update); return () => document.removeEventListener('visibilitychange', update); }, []);
  const openSettings = () => { exitSelection(); setSettingsOpen(true); location.hash = 'settings'; };
  const backToLibrary = () => { setSettingsOpen(false); location.hash = ''; };
  const updateGrid = value => {
    const next = normalizeGrid(value); setGrid(next);
    if (gridStatus === 'ready' && !locked) savePreferences(uid, { grid: next }).catch(e => { setGridStatus('error'); setError(errorText(e)); });
  };
  const updatePreviewMode = value => setPreviewMode(writePreviewMode(uid,value));
  const updateTheme = value => { const preferred=writeTheme(value);setTheme(preferred);document.documentElement.dataset.theme=preferred; };
  const modalOpen = !!(opened || editor || collectionEditor || importOpen || bulk);
  const allowAutomatic = foreground && !settingsOpen && !modalOpen && phase === 'ok';
  const deleteGroup = collection => { go('all'); beginDelete({kind:'collection',id:collection.id}, `Deleted ${collection.name}. Its bookmarks are now unfiled.`); };
  const clearPreviews = () => attempt(()=>clearMetadata(uid),'Preview cache cleared');
  const signOutUser = () => attempt(async () => { await finishDelete(); await logout(); });

  return <div className="app">
    <header className="bar top"><h1><Logo/>Bookmark Vault</h1>
      {settingsOpen ? <button type="button" className="button raised" onClick={backToLibrary}><Icon name="back"/> Library</button> : <>
      <label className="search"><span className="sr-only">Search bookmarks</span><Icon name="search"/><input type="search" placeholder="Search" value={search} onChange={e => setSearch(e.target.value)}/></label>
      <button type="button" className="button add" disabled={locked} onClick={() => setEditor({ collectionId: current?.id || '' })}><Icon name="plus"/><span>Add bookmark</span></button>
      </>}
      <button className="icon-button settings-trigger" type="button" aria-label="Open settings" aria-pressed={settingsOpen} onClick={openSettings}><Icon name="settings" size={21}/></button>
      <Menu label="Account and library" trigger={<Avatar user={user}/>} triggerClass="icon-button account" panelClass="account-menu"><p className="account-name"><b>{user.displayName || user.email || 'Signed in'}</b>{user.displayName && user.email && <span>{user.email}</span>}<span role="status">{pending && phase === 'ok' ? 'Syncing' : STATUS[phase]}</span></p>
        <MenuItem icon="settings" onClick={openSettings}>Settings</MenuItem><MenuItem icon="import" disabled={locked} onClick={() => setImport(true)}>Import bookmarks</MenuItem><MenuItem icon="export" disabled={locked} onClick={() => exportData('json')}>Export as JSON</MenuItem><MenuItem icon="export" disabled={locked} onClick={() => exportData('html')}>Export as HTML</MenuItem><MenuItem icon="folder" disabled={locked} onClick={() => setCollectionEditor({})}>New collection</MenuItem>
        {PROVIDERS.filter(([id]) => !providers.includes(id)).map(([id, type, label]) => <MenuItem key={id} icon="plus" onClick={() => connect(type, label)}>Connect {label}</MenuItem>)}
        <MenuItem icon="back" onClick={signOutUser}>Sign out</MenuItem></Menu></header>
    {!settingsOpen && <><div className="bar filters"><nav className="tabs" aria-label="Collections">{tabs.map(([key, label]) => <button type="button" key={key} aria-pressed={shownView === key && !tag} onClick={() => go(key)}>{label}</button>)}</nav>
      <button type="button" className="pill collection-add" aria-label="New collection" title="New collection" disabled={locked} onClick={()=>setCollectionEditor({})}><Icon name="plus" size={19}/><span>Collection</span></button>
      {current && !tag && <Menu label={`More actions for ${current.name}`} trigger={<Icon name="dots"/>}><MenuItem icon="edit" disabled={locked} onClick={() => setCollectionEditor({ current })}>Rename</MenuItem><MenuItem icon="trash" danger disabled={locked} onClick={() => deleteGroup(current)}>Delete collection</MenuItem></Menu>}
      {tags.length > 0 && <Menu trigger={<>Tags <Icon name="down" size={18}/></>} triggerClass="pill" panelClass="tag-menu">{tags.map(t => <button type="button" className="tag" key={t} aria-pressed={tag.toLowerCase() === t.toLowerCase()} onClick={() => pickTag(t)}>{t}</button>)}</Menu>}
      <label className="sort"><span className="sr-only">Sort bookmarks</span><select value={sort} onChange={e => setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A to Z</option></select></label>
      <label className="grid-picker"><Icon name="grid" size={19}/><span className="sr-only">Grid layout</span><select aria-label="Grid layout" value={grid} onChange={e => updateGrid(e.target.value)}>{GRID_OPTIONS.map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <button type="button" className="pill selection-trigger" aria-pressed={selecting} disabled={!selecting&&(selectionLocked||!filtered.length)} onClick={()=>selecting?exitSelection():setSelecting(true)}>{selecting?'Done':'Select'}</button></div>
    {selecting&&<div className="selection-toolbar" role="group" aria-label="Bookmark selection">
      <label className="check"><input type="checkbox" checked={filtered.length>0&&selectedBookmarks.length===filtered.length} disabled={!filtered.length||selectionLocked} onChange={toggleAll}/> Select all {filtered.length} {term||tag?'results':'bookmarks'}</label>
      <span role="status" className="muted small">{selectedBookmarks.length} selected</span>
      <button type="button" className="button delete-button" disabled={!selectedBookmarks.length||selectionLocked} onClick={()=>{setBulkError('');setBulk(selectedBookmarks);}}><Icon name="trash" size={18}/> Delete selected</button>
    </div>}
    {(term || tag) && everSynced && <div className="found"><span role="status">{count(filtered.length, 'result')}{term && ` for “${term}”`}{tag && ` tagged ${tag}`}</span><button type="button" className="tag" onClick={showAll}>Clear <Icon name="x" size={16}/></button></div>}
    </>}
    {phase === 'error' && <div className="note bad" role="alert"><span>Your library did not load. {loadError}</span><button type="button" className="button" onClick={() => location.reload()}>Try again</button></div>}
    {phase === 'offline' && <div className="note" role="status"><span>{everSynced ? 'You are offline. You can still browse. Adding and editing return when you reconnect.' : 'Your library cannot be reached yet. It opens as soon as you are connected.'}</span><button type="button" className="button secondary" onClick={() => reconnect().catch(() => {})}>Try again</button></div>}
    {error && <div className="note bad" role="alert"><span>{error}</span><button type="button" className="icon-button" aria-label="Dismiss" onClick={() => setError('')}><Icon name="x"/></button></div>}
    {settingsOpen ? <SettingsPage smartSync={smartSync} grid={grid} onGrid={updateGrid} gridStatus={locked ? 'error' : gridStatus} previewMode={previewMode} onPreviewMode={updatePreviewMode} theme={theme} onTheme={updateTheme} onClearPreviews={clearPreviews} collections={collections} bookmarks={bookmarks} onNewCollection={()=>setCollectionEditor({})} onRenameCollection={current=>setCollectionEditor({current})} onDeleteCollection={deleteGroup} user={user} providers={providers} locked={locked||pending||!!doomed} onConnect={connect} onImport={() => setImport(true)} onExport={exportData} onLogout={signOutUser} onBack={backToLibrary}/> : <main className={`grid grid-${grid}`} >
      {phase === 'loading' && <><span className="sr-only" role="status">Loading your bookmarks</span>{Array.from({ length: 8 }, (_, i) => <div className="card skeleton" key={i} aria-hidden="true"><span className="picture"/><div className="card-foot"><i className="bone tile-bone"/><span><i className="bone"/><i className="bone short"/></span></div></div>)}</>}
      {everSynced && phase !== 'error' && filtered.slice(0, limit).map(b => <BookmarkCard key={b.id} bookmark={b} previewMode={previewMode} allowAutomatic={allowAutomatic} onDetails={x=>setDetails(x.id)} selecting={selecting} selected={selected.has(b.id)} onSelect={()=>toggleSelected(b.id)} selectionLocked={selectionLocked} {...actions}/>)}
      {everSynced && phase !== 'error' && !filtered.length && (bookmarks.length ? <div className="empty"><h2>No bookmarks {term || tag ? 'match' : 'here yet'}</h2><p>{term || tag ? 'Try fewer words, or go back to all bookmarks.' : 'Add a link, or go back to all bookmarks.'}</p><button type="button" className="button" onClick={showAll}>Show all bookmarks</button></div>
        : <div className="empty first"><div className="fan blank" aria-hidden="true">{[0, 1, 2].map(i => <div className="fan-card" key={i}><span/><div><i className="bone tile-bone"/><i className="bone"/></div></div>)}</div><h2>Save your first bookmark</h2><p>Add a link, or bring in the ones from your browser.</p><div className="empty-actions"><button type="button" className="button" disabled={locked} onClick={() => setEditor({ collectionId: current?.id || '' })}>Add a link</button><button type="button" className="button raised" disabled={locked} onClick={() => setImport(true)}>Import bookmarks</button></div></div>)}
      {everSynced && phase !== 'error' && filtered.length > limit && <div className="more"><button type="button" className="button raised" onClick={() => setLimit(n => n + PAGE)}>Show {Math.min(PAGE, filtered.length - limit)} more</button></div>}
    </main>}
    {bulk&&<Modal title={`Delete ${count(bulk.length,'bookmark')}?`} close={()=>setBulk(null)} busy={smartSync.mutating}>
      <div className="cleanup-body"><p>These bookmarks will be removed from your library. Smart Sync on this browser will skip their links in future.</p>
      {bulkError&&<p className="error-text" role="alert">{bulkError}</p>}
      <div className="dialog-actions"><button className="button secondary" type="button" disabled={smartSync.mutating} onClick={()=>setBulk(null)}>Cancel</button><button className="button delete-button" type="button" disabled={selectionLocked} onClick={deleteSelected}>{smartSync.mutating?'Deleting…':'Delete bookmarks'}</button></div></div>
    </Modal>}
    {opened && <BookmarkDetails key={opened.id + opened.url} bookmark={opened} previewMode={previewMode} allowAutomatic={foreground&&phase==='ok'} collection={names.get(opened.collectionId)} onTag={pickTag} close={() => setDetails('')} {...actions}/>}
    {editor && <BookmarkEditor initial={editor} uid={uid} previewMode={previewMode} bookmarks={bookmarks} collections={collections} onSave={save} close={() => setEditor(null)}/>}
    {collectionEditor && <CollectionEditor current={collectionEditor.current} onSave={saveGroup} close={() => setCollectionEditor(null)}/>}
    {importOpen && <ImportDialog bookmarks={bookmarks} collections={collections} commit={async (data, progress) => { const plan = await commitImport(uid, data, bookmarks, collections, progress); showAll(); say(`Imported ${count(plan.accepted.length, 'bookmark')}`); }} close={() => setImport(false)}/>}
    {toast && <Toast key={toast.id} {...toast}/>}
  </div>;
}
