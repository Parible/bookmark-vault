import { useState } from 'react';
import { domain, LIMITS, normalizeBookmark, normalizeTags, normalizeUrl } from '../lib/model.js';
import Modal from './Modal.jsx';
import { ColorCover, SiteTile } from './Preview.jsx';
const urlOrBlank = value => { try { return normalizeUrl(value); } catch { return ''; } };
export default function BookmarkEditor({ initial, bookmarks, collections, onSave, close }) {
  const [values, set] = useState(() => ({ url: '', title: '', description: '', collectionId: '', favorite: false, ...initial, tags: normalizeTags(initial?.tags).join(', ') }));
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const change = (key, value) => { set(v => ({ ...v, [key]: value })); setError(''); };
  const url = urlOrBlank(values.url), sample = { url: url || 'https://new.example', title: values.title };
  const submit = async e => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const bookmark = normalizeBookmark(values), changedUrl = !initial?.id || bookmark.url !== urlOrBlank(initial.url);
      if (changedUrl && bookmarks.some(b => b.id !== initial?.id && urlOrBlank(b.url) === bookmark.url)) throw new Error('This link is already in your library.');
      await onSave(bookmark, initial?.id);
      close();
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return <Modal title={initial?.id ? 'Edit bookmark' : 'Add bookmark'} width={760} close={close} busy={busy}><form className="editor" onSubmit={submit}>
    <div className="editor-preview"><div className="sample"><div className="sample-picture"><ColorCover bookmark={sample} mark={52}/></div><div className="sample-foot"><SiteTile url={sample.url} size={32}/><span><b>{values.title.trim() || (url ? domain(url) : 'New site')}</b><span className="muted">{url ? domain(url) : 'your link'}</span></span></div></div>
      <p className="muted small">After saving, you can load a live website preview. If a site blocks embedding, close the preview or open the site directly. Screenshots are not stored.</p></div>
    <div className="editor-fields">
      <label className="field">Link<input autoFocus value={values.url} onChange={e => change('url', e.target.value)} placeholder="example.com/article" inputMode="url" autoCapitalize="none" spellCheck="false" required maxLength={LIMITS.url}/></label>
      <label className="field">Title<input value={values.title} onChange={e => change('title', e.target.value)} maxLength={LIMITS.title} placeholder="Uses the website name if blank"/></label>
      <label className="field">Note<textarea rows={2} value={values.description} onChange={e => change('description', e.target.value)} maxLength={LIMITS.description} placeholder="Why you saved it"/></label>
      <div className="field-pair"><label className="field">Collection<select value={collections.some(c => c.id === values.collectionId) ? values.collectionId : ''} onChange={e => change('collectionId', e.target.value)}><option value="">Unfiled</option>{collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="field">Tags<input value={values.tags} onChange={e => change('tags', e.target.value)} maxLength={1100} placeholder="work, fonts"/></label></div>
      <label className="check"><input type="checkbox" checked={values.favorite} onChange={e => change('favorite', e.target.checked)}/> Add to favorites</label>
      {error && <p role="alert" className="error-text">{error}</p>}
      <div className="dialog-actions"><button type="button" className="button secondary" onClick={close} disabled={busy}>Cancel</button><button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save bookmark'}</button></div></div>
  </form></Modal>;
}
