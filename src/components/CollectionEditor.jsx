import { useState } from 'react';
import Modal from './Modal.jsx';
export default function CollectionEditor({ current, onSave, close }) {
  const [name, setName] = useState(current?.name || ''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  return <Modal title={current ? 'Rename collection' : 'New collection'} close={close} busy={busy}><form className="form-stack" onSubmit={async e => { e.preventDefault(); setBusy(true); try { await onSave(name, current?.id); close(); } catch (e) { setError(e.message); } finally { setBusy(false); } }}><label>Collection name<input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={100} required/></label>{error && <p className="error" role="alert">{error}</p>}<div className="modal-actions"><button type="button" onClick={close} disabled={busy}>Cancel</button><button className="primary" disabled={busy}>Save collection</button></div></form></Modal>;
}
