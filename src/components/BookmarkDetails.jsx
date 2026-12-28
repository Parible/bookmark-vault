import { domain, normalizeTags, safeHref } from '../lib/model.js';
import {useMetadata} from '../lib/useMetadata.js';
import {FavoriteButton} from './BookmarkCard.jsx';
import Icon from './Icon.jsx';
import Modal from './Modal.jsx';
import Preview,{SiteTile,displayTitle} from './Preview.jsx';
export default function BookmarkDetails({bookmark:b,uid,previewMode,allowAutomatic,collection,onEdit,onDelete,onFavorite,onCopy,onTag,locked,close}) {
  const href=safeHref(b.url),tags=normalizeTags(b.tags),preview=useMetadata(uid,b.url,previewMode,allowAutomatic);
  const title=displayTitle(b,preview.data), desc=b.description||preview.data?.description;
  return <Modal title={title} width={1040} bare close={close}><div className="details">
    <div className="details-view" role="group" aria-label="Page preview"><Preview bookmark={b} mode={previewMode} preview={preview} mark={110}/></div>
    <div className="details-info"><SiteTile url={b.url} icon={preview.data?.icon} size={48}/><h2>{title}</h2><p className="muted wrap" title={b.url}>{domain(b.url)}</p>
      {desc&&<p className="details-note">{desc}</p>}<p className="details-folder"><Icon name="folder" size={19}/>{collection||'Unfiled'}</p>
      {tags.length>0&&<div className="tags">{tags.map(t=><button type="button" className="tag" key={t} onClick={()=>onTag(t)}>{t}</button>)}</div>}
      <div className="details-actions"><FavoriteButton bookmark={b} onFavorite={onFavorite} locked={locked} size={21}/><button type="button" className="icon-button" aria-label="Edit" onClick={()=>onEdit(b)} disabled={locked}><Icon name="edit"/></button>
      {previewMode!=='off'&&preview.eligible&&<button type="button" className="icon-button" aria-label="Refresh preview" disabled={preview.loading} onClick={()=>preview.load(true,true)}><Icon name="image"/></button>}
      {href&&<button type="button" className="icon-button" aria-label="Copy link" onClick={()=>onCopy(href)}><Icon name="copy"/></button>}
      <button type="button" className="icon-button" aria-label="Delete" onClick={()=>onDelete(b)} disabled={locked}><Icon name="trash"/></button></div>
      {href&&<a className="button large" href={href} target="_blank" rel="noopener noreferrer">Open site <Icon name="open"/></a>}</div>
  </div></Modal>;
}
