import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
// A button with a small panel. Closes on an outside press, Escape, focus leaving, or a choice.
export default function Menu({ label, trigger, triggerClass = 'icon-button', panelClass = '', children }) {
  const [open, setOpen] = useState(false), root = useRef(null), button = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = e => { if (!root.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  const onKeyDown = e => { if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); button.current?.focus(); } };
  const onBlur = e => { if (e.relatedTarget && !root.current?.contains(e.relatedTarget)) setOpen(false); };
  return <div className={`menu-root ${open ? 'is-open' : ''}`} ref={root} onKeyDown={onKeyDown} onBlur={onBlur}>
    <button type="button" ref={button} className={triggerClass} aria-label={label} aria-expanded={open} onClick={() => setOpen(o => !o)}>{trigger}</button>
    {open && <div className={`menu pop ${panelClass}`} onClick={e => { if (e.target.closest('button, a')) { setOpen(false); button.current?.focus(); } }}>{children}</div>}
  </div>;
}
export function MenuItem({ icon, danger, children, href, ...props }) {
  const className = `menu-item ${danger ? 'danger' : ''}`, content = <><Icon name={icon} size={18}/>{children}</>;
  return href ? <a className={className} href={href} target="_blank" rel="noopener noreferrer">{content}</a> : <button type="button" className={className} {...props}>{content}</button>;
}
