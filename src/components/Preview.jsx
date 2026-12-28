import { useState } from 'react';
import { autoColor, inkFor, siteName } from '../lib/preview.js';
import Icon from './Icon.jsx';
export function SiteTile({ url, icon, color=autoColor(url), size=34 }) {
  const [failed,setFailed]=useState('');
  return <span className="tile" aria-hidden="true" style={{width:size,height:size,borderRadius:Math.round(size*.27),fontSize:Math.round(size*.52),background:icon&&failed!==icon?'var(--field)':color,color:inkFor(color)}}>
    {icon&&failed!==icon?<img className="site-icon" src={icon} alt="" onError={()=>setFailed(icon)}/>:siteName(url).charAt(0).toUpperCase()}
  </span>;
}
export function ColorCover({ bookmark, mark=60 }) {
  const color=autoColor(bookmark.url);
  return <span className="preview cover" style={{background:color,color:inkFor(color)}}><span aria-hidden="true" style={{fontSize:mark,fontWeight:700,lineHeight:1}}>{siteName(bookmark.url).charAt(0).toUpperCase()}</span><span className="cover-name">{siteName(bookmark.url)}</span></span>;
}
export function displayTitle(bookmark,data) {
  let hostname='';try{hostname=new URL(bookmark.url).hostname;}catch{}
  return data?.title && (!bookmark.title || bookmark.title.toLowerCase()===hostname.toLowerCase()) ? data.title : bookmark.title || hostname;
}
export function RichCover({bookmark,data,mark=60}) {
  const [failed,setFailed]=useState('');
  if (data?.cover && failed!==data.cover) return <img className="rich-cover-image" src={data.cover} alt="" onError={()=>setFailed(data.cover)}/>;
  if (data?.title || data?.description || data?.icon) return <div className="rich-cover">
    <div className="rich-cover-top"><SiteTile url={bookmark.url} icon={data.icon} size={36}/><span>{data.siteName || siteName(bookmark.url)}</span></div>
    <strong>{data.title || bookmark.title || siteName(bookmark.url)}</strong>
    {data.description&&<p>{data.description}</p>}
  </div>;
  return <ColorCover bookmark={bookmark} mark={mark}/>;
}
export default function Preview({bookmark,preview,mode='automatic',mark=60,allowRefresh=true}) {
  const {data,loading,eligible,attempted,has,load}=preview;
  return <div className="preview-shell"><div className="preview-area"><RichCover bookmark={bookmark} data={data} mark={mark}/>
    {mode!=='off' && eligible && allowRefresh && !has && <button type="button" className="preview-load" disabled={loading} onClick={()=>load(attempted,true)} aria-label={`Fetch preview for ${bookmark.title}`}><Icon name="image" size={15}/>{loading?'Loading…':attempted?'Retry preview':'Get preview'}</button>}
  </div></div>;
}
