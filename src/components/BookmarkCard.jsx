import { domain, safeHref } from '../lib/model.js';
import { useMetadata, useVisible } from '../lib/useMetadata.js';
import Icon from './Icon.jsx';
import Menu, { MenuItem } from './Menu.jsx';
import Preview, { SiteTile, displayTitle } from './Preview.jsx';
export function FavoriteButton({ bookmark:b,onFavorite,locked,size=20,className='' }) {
  return <button type="button" className={`icon-button star ${className}`} aria-label={b.favorite?`Remove from favorites: ${b.title}`:`Add to favorites: ${b.title}`} aria-pressed={b.favorite} onClick={()=>onFavorite(b)} disabled={locked}><Icon name="star" size={size} filled={b.favorite}/></button>;
}
export default function BookmarkCard({bookmark:b,uid,previewMode,allowAutomatic,onDetails,onEdit,onDelete,onFavorite,onCopy,locked,selecting=false,selected=false,onSelect,selectionLocked=false}) {
  const href=safeHref(b.url),host=domain(b.url),[ref,visible]=useVisible();
  const preview=useMetadata(uid,b.url,previewMode,allowAutomatic&&visible);
  const name=displayTitle(b,preview.data), description=b.description||preview.data?.description;
  return <article ref={ref} className={`card${selected&&selecting?" is-selected":""}`} data-preview-id={b.id}>
    <div className="picture"><Preview bookmark={b} mode={previewMode} preview={preview}/></div>
    <div className="card-foot">{selecting&&<input type="checkbox" className="bookmark-select" aria-label={`Select ${name}`} checked={selected} onChange={onSelect} disabled={selectionLocked}/>}<SiteTile url={b.url} icon={preview.data?.icon}/>
      <button type="button" className="card-title" aria-label={selecting?`Select ${name}`:`Details for ${name}`} disabled={selecting&&selectionLocked} onClick={()=>selecting?onSelect():onDetails(b)}><h2 title={name}>{name}</h2><span>{host}</span>{description&&<p className="card-description" title={description}>{description}</p>}</button>
      {!selecting&&<><FavoriteButton bookmark={b} onFavorite={onFavorite} locked={locked} className="slim"/>
      {href&&<a className="icon-button slim open-card" href={href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${name}`} title="Open site"><Icon name="open"/></a>}
      <Menu label={`More actions for ${name}`} trigger={<Icon name="dots"/>} triggerClass="icon-button slim">
        {href&&<MenuItem icon="open" href={href}>Open site</MenuItem>}
        <MenuItem icon="edit" onClick={()=>onEdit(b)} disabled={locked}>Edit</MenuItem>
        {previewMode!=='off'&&preview.eligible&&<MenuItem icon="image" disabled={preview.loading} onClick={()=>preview.load(true,true)}>Refresh preview</MenuItem>}
        {href&&<MenuItem icon="copy" onClick={()=>onCopy(href)}>Copy link</MenuItem>}
        <MenuItem icon="trash" danger onClick={()=>onDelete(b)} disabled={locked}>Delete</MenuItem>
      </Menu></>}</div>
  </article>;
}
