import { useCallback, useEffect, useRef, useState } from 'react';
import { autoColor, inkFor, livePreviewUrl, siteName } from '../lib/preview.js';
import { safeHref } from '../lib/model.js';
import Icon from './Icon.jsx';

export function SiteTile({ url, color = autoColor(url), size = 34 }) {
  return <span className="tile" aria-hidden="true" style={{ width: size, height: size, borderRadius: Math.round(size * 0.27), fontSize: Math.round(size * 0.52), background: color, color: inkFor(color) }}>{siteName(url).charAt(0).toUpperCase()}</span>;
}
export function ColorCover({ bookmark, mark = 60 }) {
  const color = autoColor(bookmark.url);
  return <span className="preview cover" style={{ background: color, color: inkFor(color) }}><span aria-hidden="true" style={{ fontSize: mark, fontWeight: 700, lineHeight: 1 }}>{siteName(bookmark.url).charAt(0).toUpperCase()}</span><span className="cover-name">{siteName(bookmark.url)}</span></span>;
}
// Render the genuine destination in an opaque sandbox. Do not proxy, scrape,
// inspect its document or infer success from the iframe load event.
function LiveFrame({ href, title, interactive }) {
  const box = useRef(null), [size, setSize] = useState({ width: 0, height: 0 });
  // Set the native Boolean attribute before navigation, independent of how
  // React serializes credentialless. Never claim anonymity on older browsers.
  const attachFrame = useCallback(node => { if (node) { node.setAttribute('credentialless', ''); if (node.getAttribute('src') !== href) node.setAttribute('src', href); } }, [href]);
  useEffect(() => {
    const measure = () => { if (box.current) { const { width, height } = box.current.getBoundingClientRect(); setSize({ width, height }); } };
    measure();
    if (!('ResizeObserver' in window)) { window.addEventListener('resize', measure); return () => window.removeEventListener('resize', measure); }
    const observer = new ResizeObserver(measure); observer.observe(box.current); return () => observer.disconnect();
  }, []);
  const scale = interactive ? 1 : Math.min(1, size.width / 1024), height = scale > 0 ? size.height / scale : 0;
  return <div className={`live-frame ${interactive ? 'interactive' : ''}`} ref={box}>
    {size.width > 0 && size.height > 0 && <iframe
      ref={attachFrame} title={`Live preview of ${title}`} sandbox="allow-scripts" referrerPolicy="no-referrer"
      loading="lazy" tabIndex={interactive ? 0 : -1}
      allow="camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; clipboard-read 'none'; clipboard-write 'none'"
      style={{ width: size.width / scale, height, transform: `scale(${scale})` }}
    />}
  </div>;
}
export default function Preview({ bookmark, mode = 'manual', active, onToggle, mark = 60, interactive = false, automatic = false }) {
  const appOrigin = window.location.origin;
  const href = livePreviewUrl(bookmark.url, appOrigin, automatic), manualHref = livePreviewUrl(bookmark.url, appOrigin);
  const externalHref = safeHref(bookmark.url);
  const shown = mode !== 'off' && active && !!href;
  return <div className="preview-shell">
    <div className="preview-area">
      {shown ? <LiveFrame key={href} href={href} title={bookmark.title} interactive={interactive}/> : <ColorCover bookmark={bookmark} mark={mark}/>}
      {!shown && mode !== 'off' && manualHref && <button type="button" className="preview-load" onClick={onToggle} aria-label={`Load live preview of ${bookmark.title}`} title="Contacts the bookmarked website"><Icon name="live" size={16}/> Live preview</button>}
      {shown && <button type="button" className="preview-close" onClick={onToggle} aria-label={`Close live preview of ${bookmark.title}`}><Icon name="x" size={17}/></button>}
    </div>
    {shown ? <div className="preview-caption"><span>Live · may be blocked by site</span>{externalHref && <a href={externalHref} target="_blank" rel="noopener noreferrer" aria-label={`Open ${bookmark.title} in a new tab`}>Open site <Icon name="open" size={14}/></a>}</div>
      : mode !== 'off' && !manualHref && <div className="preview-caption"><span>Preview unavailable</span>{externalHref && <a href={externalHref} target="_blank" rel="noopener noreferrer">Open site <Icon name="open" size={14}/></a>}</div>}
  </div>;
}
