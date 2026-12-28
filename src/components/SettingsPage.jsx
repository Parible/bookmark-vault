import Icon from './Icon.jsx';
import { GRID_OPTIONS, PREVIEW_OPTIONS } from '../lib/settings.js';

export default function SettingsPage({ grid, onGrid, gridStatus, previewMode, onPreviewMode, user, providers, locked, onConnect, onImport, onExport, onLogout, onBack }) {
  const linked = [['google.com','google','Google'], ['github.com','github','GitHub']];
  return <main className="settings-page">
    <button className="settings-back" type="button" onClick={onBack}><Icon name="back" size={19}/> Back to library</button>
    <h2>Settings</h2>
    <section className="settings-section">
      <div className="settings-heading"><h3>Appearance</h3><p>Customize your library across devices.</p></div>
      <div className="settings-row"><div><b>Grid size</b><p className="muted small">{gridStatus === 'ready' ? 'Synced to your account' : gridStatus === 'error' ? 'Settings sync unavailable. Changes are temporary.' : 'Connecting to settings…'}</p></div>
        <div className="grid-options" role="group" aria-label="Grid size">{GRID_OPTIONS.map(([key,label]) => <button key={key} className="grid-option" type="button" aria-pressed={grid === key} onClick={() => onGrid(key)}><Icon name={key === 'list' ? 'list' : key === 'compact' ? 'gridSmall' : key === 'large' ? 'gridLarge' : 'grid'} size={24}/><span>{label}</span></button>)}</div></div>
    </section>
    <section className="settings-section">
      <div className="settings-heading"><h3>Live website previews</h3><p>Preview actual web pages instead of stored screenshots.</p></div>
      <div className="settings-row preview-settings"><div><b>When to load</b><p className="muted small">This preference applies only to this browser.</p></div><div className="preview-options" role="radiogroup" aria-label="Live preview mode">{PREVIEW_OPTIONS.map(([key,label]) => <label key={key} className="setting-radio"><input type="radio" name="preview-mode" checked={previewMode === key} onChange={() => onPreviewMode(key)}/><span><b>{label}</b><span>{key === 'manual' ? 'Load a site only when you choose Live preview.' : key === 'automatic' ? 'Load up to three visible eligible cards automatically.' : 'Use colour covers only; do not contact saved websites.'}</span></span></label>)}</div></div>
      <p className="settings-callout"><Icon name="shield" size={19}/> Live previews contact the saved website, which can see your IP address and browser details. They run in a restricted frame without an app referrer. Some sites block embedding or need sign-in; use Open site instead. No screenshots, proxies, or preview service.</p>
    </section>
    <section className="settings-section">
      <div className="settings-heading"><h3>Account</h3><p>{user.displayName || 'Signed in'}{user.email ? ` · ${user.email}` : ''}</p></div>
      {linked.map(([id,type,name]) => <div className="settings-row" key={id}><b>{name}</b>{providers.includes(id) ? <span className="settings-connected">Connected</span> : <button type="button" className="button raised" onClick={() => onConnect(type,name)}>Connect {name}</button>}</div>)}
      <div className="settings-row"><div><b>Sign out</b><p className="muted small">Clear the library from this session.</p></div><button className="button secondary" type="button" onClick={onLogout}>Sign out</button></div>
    </section>
    <section className="settings-section">
      <div className="settings-heading"><h3>Library and data</h3><p>Your private collection is yours to take with you.</p></div>
      <div className="settings-row"><b>Import bookmarks</b><button className="button raised" type="button" disabled={locked} onClick={onImport}><Icon name="import" size={17}/> Import</button></div>
      <div className="settings-row"><b>Export your library</b><div className="settings-actions"><button className="button raised" type="button" disabled={locked} onClick={() => onExport('json')}>JSON</button><button className="button raised" type="button" disabled={locked} onClick={() => onExport('html')}>HTML</button></div></div>
    </section>
  </main>;
}
