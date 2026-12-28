import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import Modal from './Modal.jsx';
import { domain, LIMITS, planImport } from '../lib/model.js';
import { parseHtml, parseJson } from '../lib/transfer.js';
import { fetchVercelProjects } from '../lib/vercel.js';
export default function ImportDialog({ bookmarks, collections, commit, close }) {
  const [mode, setMode] = useState('file'), [data, setData] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [progress, setProgress] = useState(0), [authorized, setAuthorized] = useState(false), [team, setTeam] = useState('');
  const tokenRef = useRef(null), abort = useRef(null);
  useEffect(() => () => abort.current?.abort(), []);
  const switchMode = mode => { setMode(mode); setData(null); setError(''); setAuthorized(false); };
  const select = async file => { setError(''); setData(null); if (!file) return; setBusy(true); try { if (file.size > LIMITS.importBytes) throw new Error('File exceeds the 10 MB limit.'); const text = await file.text(); setData(/\.json$/i.test(file.name) ? parseJson(text) : parseHtml(text)); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const fetchProjects = async e => { e.preventDefault(); setError(''); setData(null); setBusy(true); const controller = new AbortController(); abort.current = controller; const timer = setTimeout(() => controller.abort(), 30000); const token = tokenRef.current.value; tokenRef.current.value = ''; try { if (!authorized) throw new Error('Authorization is required.'); const rows = await fetchVercelProjects({ token, teamId: team, signal: controller.signal }); setData({ rows, collections: [] }); setAuthorized(false); } catch (e) { setError(`${e.message} If browser access is blocked, use the documented local import script.`); } finally { clearTimeout(timer); setBusy(false); } };
  const plan = data && planImport(data.rows, bookmarks, collections);
  const save = async () => { setBusy(true); setError(''); try { await commit(data, setProgress); close(); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const s = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const actions = (button) => <div className="dialog-actions"><button type="button" className="button secondary" onClick={close} disabled={busy}>Cancel</button>{button}</div>;
  const review = plan && <section className="plan"><h3>{s(plan.accepted.length, 'link', 'links')} ready</h3><p className="muted small">{plan.duplicates} already saved, {plan.invalid} not a web address{data.collections.length > 0 ? `, ${s(data.collections.length, 'collection', 'collections')} in the file` : ''}</p><ul>{plan.accepted.slice(0, 5).map(({ bookmark }) => <li key={bookmark.url}><span>{bookmark.title}</span><span className="muted">{domain(bookmark.url)}</span></li>)}</ul>{plan.accepted.length > 5 && <p className="muted small">And {plan.accepted.length - 5} more.</p>}</section>;
  const status = <>{error && <p role="alert" className="error-text">{error}</p>}{busy && <p role="status" className="muted">Working… {progress ? `${progress} saved so far` : ''}</p>}</>;
  const importButton = <button type="button" className="button" onClick={save} disabled={busy || !plan || (!plan.accepted.length && !data.collections.length)}>Import bookmarks</button>;
  return <Modal title="Import bookmarks" close={close} busy={busy}><div className="stack"><div className="segmented" role="group" aria-label="Import from">{[['file', 'Browser or JSON file'], ['vercel', 'Vercel projects']].map(([key, label]) => <button type="button" key={key} disabled={busy} aria-pressed={mode === key} onClick={() => switchMode(key)}>{label}</button>)}</div>
    {mode === 'file' ? <><label className="drop tall" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!busy) select(e.dataTransfer.files[0]); }}><Icon name="import" size={24}/><b>Choose an HTML or JSON file</b><span className="muted">It is read on your device. You see what will be added first.</span><input className="sr-only" type="file" accept=".html,.htm,.json" disabled={busy} onChange={e => { select(e.target.files[0]); e.target.value = ''; }}/></label>{review}{status}{actions(importButton)}</>
    : plan ? <>{review}{status}{actions(importButton)}</>
    : <form className="stack" onSubmit={fetchProjects}><p className="plain-text">Vercel is asked once, with a token you paste. The token is never stored.</p><label className="field">Access token<input ref={tokenRef} type="password" autoComplete="off" required disabled={busy}/></label><label className="field">Team ID (optional)<input value={team} onChange={e => setTeam(e.target.value)} disabled={busy}/></label><label className="check"><input type="checkbox" checked={authorized} onChange={e => setAuthorized(e.target.checked)} disabled={busy}/> I authorize reading my Vercel projects</label>{status}{actions(<button className="button" disabled={!authorized || busy}>Fetch projects</button>)}</form>}
  </div></Modal>;
}
