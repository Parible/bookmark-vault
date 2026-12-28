import { useEffect, useState } from 'react';
import { domain, LIMITS, normalizeBookmark, normalizeTags, normalizeUrl } from '../lib/model.js';
import { shrinkScreenshot } from '../lib/image.js';
import { autoColor, PALETTE } from '../lib/preview.js';
import { loadPreviewImage } from '../lib/store.js';
import Icon from './Icon.jsx';
import Modal from './Modal.jsx';
import Preview, { SiteTile } from './Preview.jsx';
const STYLES = [['shot', 'Screenshot'], ['cover', 'Colour cover'], ['icon', 'Icon only']];
const urlOrBlank = value => { try { return normalizeUrl(value); } catch { return ''; } };
export default function BookmarkEditor({ uid, initial, preview, previewsReady, bookmarks, collections, onSave, close }) {
  const [values, set] = useState(() => ({ url: '', title: '', description: '', collectionId: '', favorite: false, ...initial, tags: normalizeTags(initial?.tags).join(', ') }));
  const [mode, setMode] = useState(preview?.mode || 'cover'), [color, setColor] = useState(preview?.version ? preview.color : ''), [image, setImage] = useState(''), [size, setSize] = useState(0), [touched, setTouched] = useState(false);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [reading, setReading] = useState(false);
  const change = (key, value) => { set(v => ({ ...v, [key]: value })); setError(''); };
  useEffect(() => {
    if (preview?.mode !== 'shot') return undefined;
    let active = true;
    loadPreviewImage(uid, initial.id, preview.version).then(stored => active && setImage(current => current || stored), () => {});
    return () => { active = false; };
  }, []);
  const url = urlOrBlank(values.url), shownColor = color || autoColor(url || 'https://new.example'), sample = { url: url || 'https://new.example', title: values.title };
  const readImage = async file => {
    if (!file || !previewsReady) return;
    setReading(true); setError('');
    try { const shot = await shrinkScreenshot(file); setImage(shot.image); setColor(shot.color); setSize(shot.kilobytes); setMode('shot'); setTouched(true); } catch (e) { setError(e.message); } finally { setReading(false); }
  };
  const paste = e => { const file = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (file) { e.preventDefault(); readImage(file); } };
  const submit = async e => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const bookmark = normalizeBookmark(values), changedUrl = !initial?.id || bookmark.url !== urlOrBlank(initial.url);
      if (changedUrl && bookmarks.some(b => b.id !== initial?.id && urlOrBlank(b.url) === bookmark.url)) throw new Error('This link is already in your library.');
      const kept = mode === 'shot' && !image ? 'cover' : mode;
      // An untouched automatic cover needs no stored preview.
      await onSave(bookmark, initial?.id, touched ? { mode: kept, color: shownColor, image, automatic: kept === 'cover' && shownColor === autoColor(bookmark.url) } : null);
      close();
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return <Modal title={initial?.id ? 'Edit bookmark' : 'Add bookmark'} width={760} close={close} busy={busy}><form className="editor" onSubmit={submit} onPaste={paste}>
    <div className="editor-preview"><div className="sample"><div className="sample-picture"><Preview bookmark={sample} preview={{ mode: mode === 'shot' && !image ? 'cover' : mode, color: shownColor }} image={image} mark={52}/></div><div className="sample-foot"><SiteTile url={sample.url} color={shownColor} size={32}/><span><b>{values.title.trim() || (url ? domain(url) : 'New site')}</b><span className="muted">{url ? domain(url) : 'your link'}</span></span></div></div>
      {previewsReady ? <><div className="segmented" role="group" aria-label="Preview style">{STYLES.map(([key, label]) => <button type="button" key={key} aria-pressed={mode === key} onClick={() => { setMode(key); setTouched(true); setError(''); }}>{label}</button>)}</div>
        {mode === 'shot' ? <label className="drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); readImage(e.dataTransfer.files[0]); }}><Icon name="image" size={22}/><b>{reading ? 'Shrinking the screenshot…' : image ? 'Replace the screenshot' : 'Drop, paste or choose a screenshot'}</b><span className="muted">{size ? `Shrunk to ${size} KB and kept in your private library.` : 'It is shrunk on your device and kept in your private library. The site is never contacted.'}</span><input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy || reading} onChange={e => { readImage(e.target.files[0]); e.target.value = ''; }}/></label>
          : <div className="swatches" role="group" aria-label="Site colour">{PALETTE.map(c => <button type="button" key={c} aria-label={`Use colour ${c}`} aria-pressed={shownColor === c} style={{ background: c }} onClick={() => { setColor(c); setTouched(true); }}/>)}</div>}</>
        : <p className="muted small">Custom previews are not switched on yet, so this bookmark gets a colour cover.</p>}</div>
    <div className="editor-fields">
      <label className="field">Link<input autoFocus value={values.url} onChange={e => change('url', e.target.value)} placeholder="example.com/article" inputMode="url" autoCapitalize="none" spellCheck="false" required maxLength={LIMITS.url}/></label>
      <label className="field">Title<input value={values.title} onChange={e => change('title', e.target.value)} maxLength={LIMITS.title} placeholder="Uses the website name if blank"/></label>
      <label className="field">Note<textarea rows={2} value={values.description} onChange={e => change('description', e.target.value)} maxLength={LIMITS.description} placeholder="Why you saved it"/></label>
      <div className="field-pair"><label className="field">Collection<select value={collections.some(c => c.id === values.collectionId) ? values.collectionId : ''} onChange={e => change('collectionId', e.target.value)}><option value="">Unfiled</option>{collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="field">Tags<input value={values.tags} onChange={e => change('tags', e.target.value)} maxLength={1100} placeholder="work, fonts"/></label></div>
      <label className="check"><input type="checkbox" checked={values.favorite} onChange={e => change('favorite', e.target.checked)}/> Add to favorites</label>
      {error && <p role="alert" className="error-text">{error}</p>}
      <div className="dialog-actions"><button type="button" className="button secondary" onClick={close} disabled={busy}>Cancel</button><button className="button" disabled={busy || reading}>{busy ? 'Saving…' : 'Save bookmark'}</button></div></div>
  </form></Modal>;
}
