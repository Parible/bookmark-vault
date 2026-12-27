import { useEffect, useRef } from 'react';
export default function Modal({ title, close, busy, children }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; el.showModal(); return () => { el.close(); }; }, []);
  return <dialog ref={ref} onCancel={e => { e.preventDefault(); if (!busy) close(); }} aria-labelledby="modal-title"><div className="modal-header"><h2 id="modal-title">{title}</h2><button type="button" className="icon-button" aria-label="Close dialog" onClick={close} disabled={busy}>×</button></div>{children}</dialog>;
}
