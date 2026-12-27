import { useState } from 'react';
import { LIMITS, normalizeBookmark } from '../lib/model.js';
import Modal from './Modal.jsx';
export default function BookmarkEditor({ initial, collections, onSave, close }) {
  const [values, set] = useState({ url: '', title: '', description: '', collectionId: '', tags: [], favorite: false, ...initial });
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const change = (key, value) => set(v => ({ ...v, [key]: value }));
  const submit = async e => { e.preventDefault(); setError(''); setBusy(true); try { await onSave(normalizeBookmark(values), initial?.id); close(); } catch (err) { setError(err.message); } finally { setBusy(false); } };
  return <Modal title={initial?.id ? 'Edit bookmark' : 'Add bookmark'} close={close} busy={busy}><form onSubmit={submit} className="form-stack">
    <label>URL<input autoFocus value={values.url} onChange={e => change('url', e.target.value)} placeholder="https://example.com" required maxLength={LIMITS.url}/></label>
    <label>Title<input value={values.title} onChange={e => change('title', e.target.value)} maxLength={LIMITS.title} placeholder="Optional — uses the website name"/></label>
    <label>Description<textarea rows={3} value={values.description} onChange={e => change('description', e.target.value)} maxLength={LIMITS.description}/></label>
    <label>Collection<select value={collections.some(c => c.id === values.collectionId) ? values.collectionId : ''} onChange={e => change('collectionId', e.target.value)}><option value="">Unfiled</option>{collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label>Tags (comma-separated)<input value={Array.isArray(values.tags) ? values.tags.join(', ') : values.tags} onChange={e => change('tags', e.target.value)} maxLength={1100} placeholder="work, development"/></label>
    <label className="check"><input type="checkbox" checked={values.favorite} onChange={e => change('favorite', e.target.checked)}/> Favorite</label>
    {error && <p role="alert" className="error">{error}</p>}<div className="modal-actions"><button type="button" onClick={close} disabled={busy}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save bookmark'}</button></div>
  </form></Modal>;
}
