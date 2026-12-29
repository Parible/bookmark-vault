import { useRef, useState } from 'react';

export default function SmartSyncSettings({ sync, locked }) {
  const { settings, updateGithub, vercelConnected, vercelPending, connectVercel, disconnectVercel, checkVercel, busy, status, syncNow }=sync;
  const [username,setUsername]=useState(settings.username), [readmes,setReadmes]=useState(settings.readmes), [stars,setStars]=useState(settings.stars);
  const [team,setTeam]=useState(''), [authorized,setAuthorized]=useState(false);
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
      <form className="smart-form" onSubmit={e=>{e.preventDefault();if(valid&&!disabled)updateGithub({username,readmes,stars,github:true});}}>
        <label className="field">GitHub username<input autoComplete="off" placeholder="your-username" value={username} onChange={e=>setUsername(e.target.value)} disabled={disabled} required/></label>
        <label className="check"><input type="checkbox" checked={readmes} onChange={e=>setReadmes(e.target.checked)} disabled={disabled}/> Include links in public READMEs</label>
        <label className="check"><input type="checkbox" checked={stars} onChange={e=>setStars(e.target.checked)} disabled={disabled}/> Include public starred repositories</label>
        <div className="settings-actions"><button className="button" disabled={disabled||!valid}>{settings.github?'Save and sync':'Enable and sync'}</button>{settings.github&&<button type="button" className="button secondary" disabled={disabled} onClick={()=>updateGithub({...settings,github:false})}>Disable</button>}</div>
        {status.github&&<p className="muted small" role="status">{status.github}</p>}
      </form>
    </div>
    <div className="settings-row smart-source">
      <div><b>Vercel</b><p className="muted small">Import known production URLs, not temporary previews.</p></div>
      {vercelPending?<span className="muted small" role="status">Checking connection…</span>:vercelConnected?<span className="settings-connected">Remembered on this browser</span>:<span className="muted small">Not connected</span>}
      {vercelConnected?<div className="smart-form"><button className="button secondary" type="button" disabled={vercelDisabled} onClick={disconnectVercel}>Disconnect</button></div>:
      <form className="smart-form" onSubmit={e=>{e.preventDefault();if(!authorized||vercelDisabled)return;const value=token.current.value;token.current.value='';connectVercel(value,team);setAuthorized(false);}}>
        <p className="muted small">Use a Vercel access token for the smallest applicable account scope. Your authorization is encrypted and remembered in an HttpOnly cookie on this browser for up to 90 days, or until the token expires or you disconnect.</p>
        <label className="field">Access token<input ref={token} type="password" autoComplete="off" required disabled={vercelDisabled}/></label>
        <label className="field">Team ID (optional)<input value={team} onChange={e=>setTeam(e.target.value)} disabled={vercelDisabled}/></label>
        <label className="check"><input type="checkbox" checked={authorized} onChange={e=>setAuthorized(e.target.checked)} disabled={vercelDisabled}/> Authorize reading production links and remember this connection on this browser</label>
        <div className="settings-actions"><button className="button" disabled={vercelDisabled||!authorized}>Connect and sync</button><button className="button secondary" type="button" disabled={vercelDisabled} onClick={checkVercel}>Check connection</button></div>
      </form>}
      {status.vercel&&<p className="smart-form muted small" role="status">{status.vercel}</p>}
    </div>
    <p className="settings-callout">GitHub settings and Vercel authorization are remembered on this browser for your Vault account. Vercel can reconnect after you reopen the app or sign back in. Sync runs on opening the signed-in library and roughly hourly while the app is open and visible. No background server jobs. Existing links are never edited or deleted; a deleted source link may be added again if still published.</p>
  </section>;
}
