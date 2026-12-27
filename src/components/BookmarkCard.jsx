import { domain, safeHref, normalizeTags } from '../lib/model.js';
export default function BookmarkCard({ bookmark: b, collection, onEdit, onDelete, onFavorite, onTag, busy }) {
  const href = safeHref(b.url); const host = domain(b.url);
  return <article className="bookmark-card"><div className="card-top"><div className="site-mark" aria-hidden="true">{host.slice(0, 1).toUpperCase()}</div><div className="domain" title={host}>{host}</div><button className={`icon-button favorite ${b.favorite ? 'selected' : ''}`} aria-label={b.favorite ? `Remove ${b.title} from favorites` : `Favorite ${b.title}`} aria-pressed={b.favorite} onClick={() => onFavorite(b)} disabled={busy}>{b.favorite ? '★' : '☆'}</button></div>
    <h3>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{b.title}</a> : b.title}</h3><p className="link-preview" title={b.url}>{b.url}</p>{b.description && <p className="description">{b.description}</p>}
    <div className="tags">{collection && <span className="collection-chip">{collection}</span>}{normalizeTags(b.tags).map(t => <button className="tag" key={t} onClick={() => onTag(t)}>{t}</button>)}</div>
    <div className="card-actions"><button onClick={() => onEdit(b)} disabled={busy}>Edit</button><button className="danger-text" onClick={() => onDelete(b)} disabled={busy}>Delete</button>{href && <a className="open-link" href={href} target="_blank" rel="noopener noreferrer">Open ↗</a>}</div>
  </article>;
}
