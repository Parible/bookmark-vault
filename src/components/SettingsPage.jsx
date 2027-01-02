import Icon from './Icon.jsx';
import Avatar from './Avatar.jsx';
import SmartSyncSettings from './SmartSyncSettings.jsx';
import { GRID_OPTIONS, PREVIEW_OPTIONS, THEME_OPTIONS } from '../lib/settings.js';

export default function SettingsPage({ smartSync, grid, onGrid, gridStatus, previewMode, onPreviewMode, theme, onTheme, onClearPreviews, collections, bookmarks, onNewCollection, onRenameCollection, onDeleteCollection, user, providers, locked, onConnect, onImport, onExport, onLogout, onBack }) {
  const linked = [['google.com','google','Google'], ['github.com','github','GitHub']];
  return <main className="settings-page">
    <button className="settings-back" type="button" onClick={onBack}><Icon name="back" size={19}/> Back to library</button>
    <h2>Settings</h2>
    <section className="settings-section">
      <div className="settings-heading"><h3>Appearance</h3></div>
      <div className="settings-row"><div><b>Grid size</b><p className="muted small">{gridStatus === 'ready' ? 'Synced to your account' : gridStatus === 'error' ? 'Settings sync unavailable. Changes are temporary.' : 'Connecting to settings…'}</p></div>
        <div className="grid-options" role="group" aria-label="Grid size">{GRID_OPTIONS.map(([key,label]) => <button key={key} className="grid-option" type="button" aria-pressed={grid === key} onClick={() => onGrid(key)}><Icon name={key === 'list' ? 'list' : key === 'compact' ? 'gridSmall' : key === 'large' ? 'gridLarge' : 'grid'} size={24}/><span>{label}</span></button>)}</div></div>
      <div className="settings-row"><div><b>Theme</b><p className="muted small">System follows your device.</p></div><div className="segmented theme-options" role="group" aria-label="Theme">{THEME_OPTIONS.map(([key,label])=><button type="button" key={key} aria-pressed={theme===key} onClick={()=>onTheme(key)}>{label}</button>)}</div></div>
    </section>
    <section className="settings-section">
      <div className="settings-heading"><h3>Website previews</h3><p>Show website icons, titles, descriptions and cover images.</p></div>
      <div className="settings-row preview-settings"><div><b>When to load</b><p className="muted small">This preference applies only to this browser.</p></div><div className="preview-options" role="radiogroup" aria-label="Website preview mode">{PREVIEW_OPTIONS.map(([key,label]) => <label key={key} className="setting-radio"><input type="radio" name="preview-mode" checked={previewMode === key} onChange={() => onPreviewMode(key)}/><span><b>{label}</b><span>{key === 'manual' ? 'Fetch details when you choose Get preview.' : key === 'automatic' ? 'Fetch metadata as visible bookmarks appear, then cache it.' : 'Use colour covers without fetching website metadata.'}</span></span></label>)}</div></div>
      <p className="settings-callout"><Icon name="shield" size={19}/> Public link metadata is fetched without cookies or page scripts, then stored in this browser. Private, query-string and sign-in links may not have previews. No screenshots or third-party preview service.</p>
      <div className="settings-row"><div><b>Cached previews</b><p className="muted small">Remove saved icons, images and metadata from this browser.</p></div><button className="button raised" type="button" onClick={onClearPreviews}>Clear cache</button></div>
    </section>
    <section className="settings-section">
      <div className="settings-heading account-heading"><Avatar user={user} size={42}/><div><h3>Account</h3><p>{user.displayName || 'Signed in'}{user.email ? ` · ${user.email}` : ''}</p></div></div>
      {linked.map(([id,type,name]) => <div className="settings-row" key={id}><b>{name}</b>{providers.includes(id) ? <span className="settings-connected">Connected</span> : <button type="button" className="button raised" onClick={() => onConnect(type,name)}>Connect {name}</button>}</div>)}
      <div className="settings-row"><div><b>Sign out</b><p className="muted small">Clear the library from this session.</p></div><button className="button secondary" type="button" onClick={onLogout}>Sign out</button></div>
    </section>
    <SmartSyncSettings sync={smartSync} locked={locked} bookmarks={bookmarks} collections={collections}/>
    <section className="settings-section">
      <div className="settings-heading collection-settings-heading"><div><h3>Collections</h3><p>Organize your bookmarks into your own groups.</p></div><button type="button" className="button raised" disabled={locked} onClick={onNewCollection}><Icon name="plus" size={17}/> New</button></div>
      {collections.length===0&&<div className="settings-row"><p className="muted small">No collections yet.</p></div>}
      {collections.map(c=><div className="settings-row collection-setting" key={c.id}><div><b>{c.name}</b><p className="muted small">{bookmarks.filter(b=>b.collectionId===c.id).length} bookmarks</p></div><div className="settings-actions"><button type="button" className="icon-button" disabled={locked} aria-label={`Rename ${c.name}`} onClick={()=>onRenameCollection(c)}><Icon name="edit"/></button><button type="button" className="icon-button danger" disabled={locked} aria-label={`Delete ${c.name}`} onClick={()=>onDeleteCollection(c)}><Icon name="trash"/></button></div></div>)}
    </section>
    <section className="settings-section">
      <div className="settings-heading"><h3>Library and data</h3><p>Your private collection is yours to take with you.</p></div>
      <div className="settings-row"><b>Import bookmarks</b><button className="button raised" type="button" disabled={locked} onClick={onImport}><Icon name="import" size={17}/> Import</button></div>
      <div className="settings-row"><b>Export your library</b><div className="settings-actions"><button className="button raised" type="button" disabled={locked} onClick={() => onExport('json')}>JSON</button><button className="button raised" type="button" disabled={locked} onClick={() => onExport('html')}>HTML</button></div></div>
    </section>
  </main>;
}
