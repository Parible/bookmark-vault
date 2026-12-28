import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';
export default function Modal({ title, close, busy, width = 480, bare = false, children }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; el.showModal(); return () => { el.close(); }; }, []);
  const dismiss = () => { if (!busy) close(); };
  const pressed = useRef(false); // Dragging a selection out of a field must not close the dialog.
  return <dialog ref={ref} className={bare ? 'bare' : ''} style={{ maxWidth: width }} aria-label={title} onCancel={e => { e.preventDefault(); dismiss(); }} onPointerDown={e => { pressed.current = e.target === ref.current; }} onClick={e => { if (e.target === ref.current && pressed.current) dismiss(); }}>
    <div className="dialog-body">{bare ? <button type="button" className="icon-button dialog-close" aria-label="Close" onClick={dismiss}><Icon name="x"/></button>
      : <div className="dialog-header"><h2>{title}</h2><button type="button" className="icon-button" aria-label="Close" onClick={dismiss} disabled={busy}><Icon name="x"/></button></div>}{children}</div>
  </dialog>;
}
