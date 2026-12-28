import { domain, safeHref } from '../lib/model.js';
import Icon from './Icon.jsx';
import Menu, { MenuItem } from './Menu.jsx';
import Preview, { SiteTile } from './Preview.jsx';
export function FavoriteButton({ bookmark: b, onFavorite, locked, size = 20, className = '' }) {
  return <button type="button" className={`icon-button star ${className}`} aria-label={b.favorite ? `Remove from favorites: ${b.title}` : `Add to favorites: ${b.title}`} aria-pressed={b.favorite} onClick={() => onFavorite(b)} disabled={locked}><Icon name="star" size={size} filled={b.favorite}/></button>;
}
export default function BookmarkCard({ uid, bookmark: b, preview, onDetails, onEdit, onDelete, onFavorite, onCopy, locked }) {
  const href = safeHref(b.url), host = domain(b.url), picture = <Preview uid={uid} bookmark={b} preview={preview}/>;
  return <article className="card">
    {href ? <a className="picture" href={href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${b.title}`}>{picture}</a> : <div className="picture">{picture}</div>}
    <div className="card-foot"><SiteTile url={b.url} color={preview.color}/>
      <button type="button" className="card-title" aria-label={`Details for ${b.title}`} onClick={() => onDetails(b)}><h2 title={b.title}>{b.title}</h2><span>{host}</span></button>
      <FavoriteButton bookmark={b} onFavorite={onFavorite} locked={locked} className="slim"/>
      <Menu label={`More actions for ${b.title}`} trigger={<Icon name="dots"/>} triggerClass="icon-button slim">
        {href && <MenuItem icon="open" href={href}>Open site</MenuItem>}
        <MenuItem icon="edit" onClick={() => onEdit(b)} disabled={locked}>Edit</MenuItem>
        {href && <MenuItem icon="copy" onClick={() => onCopy(href)}>Copy link</MenuItem>}
        <MenuItem icon="trash" danger onClick={() => onDelete(b)} disabled={locked}>Delete</MenuItem>
      </Menu></div>
  </article>;
}
