import { useEffect, useRef, useState } from 'react';
import { inkFor, siteName } from '../lib/preview.js';
import { loadPreviewImage } from '../lib/store.js';

export function SiteTile({ url, color, size = 34 }) {
  return <span className="tile" aria-hidden="true" style={{ width: size, height: size, borderRadius: Math.round(size * 0.27), fontSize: Math.round(size * 0.52), background: color, color: inkFor(color) }}>{siteName(url).charAt(0).toUpperCase()}</span>;
}
// Screenshots are read from the private library only when the card comes near the screen.
function useScreenshot(uid, id, preview, given) {
  const box = useRef(null), [near, setNear] = useState(false), [loaded, setLoaded] = useState({ key: '', image: '' });
  const key = !given && uid && id && preview.mode === 'shot' ? `${id}/${preview.version}` : '';
  useEffect(() => {
    if (!key || near) return undefined;
    if (!('IntersectionObserver' in window)) { setNear(true); return undefined; }
    const watcher = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) setNear(true); }, { rootMargin: '300px' });
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, [key, near]);
  useEffect(() => {
    if (!key || !near) return undefined;
    let active = true;
    loadPreviewImage(uid, id, preview.version).then(image => active && setLoaded({ key, image }), () => active && setLoaded({ key, image: '', failed: true }));
    return () => { active = false; };
  }, [key, near]);
  const current = loaded.key === key ? loaded : {};
  return { box, image: given || current.image || '', waiting: !!key && !current.image && !current.failed };
}
export default function Preview({ uid, bookmark, preview, image: given, mark = 60 }) {
  const { box, image, waiting } = useScreenshot(uid, bookmark.id, preview, given);
  // How far a hovering card scrolls: whatever part of the page the 16:10 window hides.
  const measure = e => { const { naturalWidth: w, naturalHeight: h } = e.currentTarget; e.currentTarget.style.setProperty('--pan', `${-Math.max(0, (h - w * 0.625) / h * 100)}%`); };
  if (preview.mode === 'shot' && image) return <span className="preview" ref={box}><img className="shot" src={image} alt="" decoding="async" onLoad={measure}/></span>;
  if (waiting) return <span className="preview waiting" ref={box}/>;
  if (preview.mode === 'icon') return <span className="preview plain" ref={box}><SiteTile url={bookmark.url} color={preview.color} size={Math.round(mark * 1.2)}/></span>;
  return <span className="preview cover" ref={box} style={{ background: preview.color, color: inkFor(preview.color) }}><span aria-hidden="true" style={{ fontSize: mark, fontWeight: 700, lineHeight: 1 }}>{siteName(bookmark.url).charAt(0).toUpperCase()}</span><span className="cover-name">{siteName(bookmark.url)}</span></span>;
}
