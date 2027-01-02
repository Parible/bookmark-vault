import { useRef, useState } from 'react';
import { syncedBookmarks } from '../lib/smart-sync.js';
import Modal from './Modal.jsx';

export default function SmartSyncSettings({ sync, locked, bookmarks, collections }) {
  const { settings, updateGithub, vercelConnected, vercelPending, connectVercel, checkVercel, busy, status, syncNow, unsync, removedCount, resetRemoved }=sync;
  const [username,setUsername]=useState(settings.username), [readmes,setReadmes]=useState(settings.readmes), [stars,setStars]=useState(settings.stars);
  const [team,setTeam]=useState(''), [authorized,setAuthorized]=useState(false);
  const [cleanup,setCleanup]=useState(null), [remove,setRemove]=useState(true), [cleanupBusy,setCleanupBusy]=useState(false), [cleanupError,setCleanupError]=useState(''), [notice,setNotice]=useState('');
  const counts=Object.fromEntries(['all','github','vercel'].map(source=>[source,syncedBookmarks(bookmarks,collections,source).length]));
  const label=cleanup==='github'?'GitHub':cleanup==='vercel'?'Vercel':'all sources';
  const openCleanup=source=>{setCleanup(source);setRemove(true);setCleanupError('');setNotice('');};
  const confirmCleanup=async()=>{
    setCleanupError('');setCleanupBusy(true);
    try{
      if(cleanup==='reset'){await resetRemoved();setNotice('Removed links can be discovered again on your next sync.');}
      else{
        const n=await unsync(cleanup,remove);
        setNotice(remove?`Unsynced ${label}. Removed ${n} imported bookmark${n===1?'':'s'}.`:`Unsynced ${label}. Imported bookmarks kept.`);
      }
      setCleanup(null);
    }catch(e){setCleanupError(e?.message||'Could not finish. Please try again.');}
    finally{setCleanupBusy(false);}
  };
  const token=useRef(null);
  const valid=/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(username.trim());
  const disabled=locked||busy, vercelDisabled=disabled||vercelPending;
  return <section className="settings-section">
    <div className="settings-heading smart-heading">
      <div><h3>Smart Sync</h3><p>Automatically add new links from connected sources.</p></div>
      <button type="button" className="button raised" disabled={vercelDisabled||(!settings.github&&!vercelConnected)} onClick={syncNow}>{busy?'Syncing…':'Sync now'}</button>
    </div>
    <div className="settings-row smart-source">
      <div><b>GitHub</b><p className="muted small">Public repository homepages and optional README links or stars.</p></div>
      {settings.github ? <span className="settings-connected">Enabled</span> : <span className="muted small">Not enabled</span>}
      <form className="smart-form" onSubmit={e=>{e.preventDefault();if(valid&&!vercelDisabled)updateGithub({username,readmes,stars,github:true});}}>
        <label className="field">GitHub username<input autoComplete="off" placeholder="your-username" value={username} onChange={e=>setUsername(e.target.value)} disabled={disabled} required/></label>
        <label className="check"><input type="checkbox" checked={readmes} onChange={e=>setReadmes(e.target.checked)} disabled={disabled}/> Include links in public READMEs</label>
        <label className="check"><input type="checkbox" checked={stars} onChange={e=>setStars(e.target.checked)} disabled={disabled}/> Include public starred repositories</label>
        <div className="settings-actions"><button className="button" disabled={vercelDisabled||!valid}>{settings.github?'Save and sync':'Enable and sync'}</button>{(settings.github||counts.github>0)&&<button type="button" className="button secondary" disabled={vercelDisabled} onClick={()=>openCleanup('github')}>Unsync GitHub</button>}</div>
        {status.github&&<p className="muted small" role="status">{status.github}</p>}
      </form>
    </div>
    <div className="settings-row smart-source">
      <div><b>Vercel</b><p className="muted small">Import known production URLs, not temporary previews.</p></div>
      {vercelPending?<span className="muted small" role="status">Checking connection…</span>:vercelConnected?<span className="settings-connected">Remembered on this browser</span>:<span className="muted small">Not connected</span>}
      {vercelConnected?<div className="smart-form"><button className="button secondary" type="button" disabled={vercelDisabled} onClick={()=>openCleanup('vercel')}>Unsync Vercel</button></div>:
      <form className="smart-form" onSubmit={e=>{e.preventDefault();if(!authorized||vercelDisabled)return;const value=token.current.value;token.current.value='';connectVercel(value,team);setAuthorized(false);}}>
        <p className="muted small">Use a Vercel access token for the smallest applicable account scope. Your authorization is encrypted and remembered in an HttpOnly cookie on this browser for up to 90 days, or until the token expires or you disconnect.</p>
        <label className="field">Access token<input ref={token} type="password" autoComplete="off" required disabled={vercelDisabled}/></label>
        <label className="field">Team ID (optional)<input value={team} onChange={e=>setTeam(e.target.value)} disabled={vercelDisabled}/></label>
        <label className="check"><input type="checkbox" checked={authorized} onChange={e=>setAuthorized(e.target.checked)} disabled={vercelDisabled}/> Authorize reading production links and remember this connection on this browser</label>
        <div className="settings-actions"><button className="button" disabled={vercelDisabled||!authorized}>Connect and sync</button><button className="button secondary" type="button" disabled={vercelDisabled} onClick={checkVercel}>Check connection</button>{counts.vercel>0&&<button className="button secondary" type="button" disabled={vercelDisabled} onClick={()=>openCleanup('vercel')}>Remove synced links</button>}</div>
      </form>}
      {status.vercel&&<p className="smart-form muted small" role="status">{status.vercel}</p>}
    </div>
    <div className="settings-row"><div><b>Unsync everything</b><p className="muted small">{counts.all} Smart Sync bookmarks in your library. Manually saved bookmarks are not affected.</p></div><button className="button secondary" type="button" disabled={vercelDisabled||(!settings.github&&!vercelConnected&&!counts.all)} onClick={()=>openCleanup('all')}>Unsync all</button></div>
    {removedCount!==0&&<div className="settings-row"><div><b>Removed links</b><p className="muted small">{removedCount===null?'Removed-link settings could not be read.':`${removedCount} excluded from future sync on this browser.`}</p></div><button className="button secondary" type="button" disabled={vercelDisabled} onClick={()=>openCleanup('reset')}>Allow again</button></div>}
    {notice&&<p className="settings-callout" role="status">{notice}</p>}
    <p className="settings-callout">Smart Sync runs when the library is open and visible. Connections and removed-link exclusions are remembered on this browser only. Bookmark deletions apply across your library; disconnect any other browsers you use to prevent them from importing links again.</p>
    {cleanup&&<Modal title={cleanup==='reset'?'Allow removed links again?':`Unsync ${label}?`} close={()=>setCleanup(null)} busy={cleanupBusy}>
      <div className="cleanup-body">
        {cleanup==='reset'?<p>Previously removed links may be added again the next time you sync.</p>:<>
          <p>Stop automatic imports from {label} on this browser. Your sign-in accounts stay connected.</p>
          <label className="check"><input type="checkbox" checked={remove} onChange={e=>setRemove(e.target.checked)} disabled={cleanupBusy}/> Also remove all {counts[cleanup]} imported bookmark{counts[cleanup]===1?'':'s'}</label>
          <p className="muted small">Manually saved bookmarks and collections are kept. Removed links will be skipped by future syncs on this browser.</p>
        </>}
        {cleanupError&&<p className="error-text" role="alert">{cleanupError}</p>}
        <div className="dialog-actions"><button className="button secondary" type="button" disabled={cleanupBusy} onClick={()=>setCleanup(null)}>Cancel</button><button className={`button ${cleanup!=='reset'&&remove?'delete-button':''}`} type="button" disabled={cleanupBusy||vercelDisabled} onClick={confirmCleanup}>{cleanupBusy?'Working…':cleanup==='reset'?'Allow links again':remove?'Unsync & remove':'Unsync'}</button></div>
      </div>
    </Modal>}
  </section>;
}
