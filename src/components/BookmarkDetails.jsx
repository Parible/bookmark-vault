import { useState } from 'react';
import { domain, normalizeTags, safeHref } from '../lib/model.js';
import { FavoriteButton } from './BookmarkCard.jsx';
import Icon from './Icon.jsx';
import Modal from './Modal.jsx';
import Preview, { SiteTile } from './Preview.jsx';
export default function BookmarkDetails({ bookmark: b, previewMode, collection, onEdit, onDelete, onFavorite, onCopy, onTag, locked, close }) {
  const href = safeHref(b.url), tags = normalizeTags(b.tags);
  const [active, setActive] = useState(false);
  return <Modal title={b.title} width={1040} bare close={close}><div className="details">
    <div className="details-view" tabIndex={0} role="group" aria-label="Page preview"><Preview bookmark={b} mode={previewMode} active={active} onToggle={() => setActive(a => !a)} mark={110} interactive/></div>
    <div className="details-info"><SiteTile url={b.url} size={48}/><h2>{b.title}</h2><p className="muted wrap" title={b.url}>{domain(b.url)}</p>
      {b.description && <p className="details-note">{b.description}</p>}<p className="details-folder"><Icon name="folder" size={19}/>{collection || 'Unfiled'}</p>
      {tags.length > 0 && <div className="tags">{tags.map(t => <button type="button" className="tag" key={t} onClick={() => onTag(t)}>{t}</button>)}</div>}
      <div className="details-actions"><FavoriteButton bookmark={b} onFavorite={onFavorite} locked={locked} size={21}/>
        <button type="button" className="icon-button" aria-label="Edit" onClick={() => onEdit(b)} disabled={locked}><Icon name="edit"/></button>
        {href && <button type="button" className="icon-button" aria-label="Copy link" onClick={() => onCopy(href)}><Icon name="copy"/></button>}
        <button type="button" className="icon-button" aria-label="Delete" onClick={() => onDelete(b)} disabled={locked}><Icon name="trash"/></button></div>
      {href && <a className="button large" href={href} target="_blank" rel="noopener noreferrer">Open site <Icon name="open"/></a>}</div>
  </div></Modal>;
}
