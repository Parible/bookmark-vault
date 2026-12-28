import { useState } from 'react';
import Modal from './Modal.jsx';
export default function CollectionEditor({ current, onSave, close }) {
  const [name, setName] = useState(current?.name || ''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const submit = async e => { e.preventDefault(); setBusy(true); setError(''); try { await onSave(name, current?.id); close(); } catch (err) { setError(err.message); setBusy(false); } };
  return <Modal title={current ? 'Rename collection' : 'New collection'} width={400} close={close} busy={busy}><form className="stack" onSubmit={submit}><label className="field">Name<input autoFocus value={name} onChange={e => { setName(e.target.value); setError(''); }} maxLength={100} required/></label>{error && <p className="error-text" role="alert">{error}</p>}<div className="dialog-actions"><button type="button" className="button secondary" onClick={close} disabled={busy}>Cancel</button><button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save collection'}</button></div></form></Modal>;
}
