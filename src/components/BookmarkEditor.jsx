import {useEffect,useRef,useState} from 'react';
import {domain,LIMITS,normalizeBookmark,normalizeTags,normalizeUrl} from '../lib/model.js';
import {DEFAULT_TAGS} from '../lib/settings.js';
import {metadataTarget,requestMetadata} from '../lib/metadata.js';
import {useMetadata} from '../lib/useMetadata.js';
import Modal from './Modal.jsx';
import {RichCover,SiteTile} from './Preview.jsx';
const urlOrBlank=value=>{try{return normalizeUrl(value);}catch{return '';}};
const defaultTitle=(title,url)=>!title.trim()||title.trim().toLowerCase()===new URL(url).hostname.toLowerCase();
export default function BookmarkEditor({initial,uid,previewMode,bookmarks,collections,onSave,close}) {
  const [values,set]=useState(()=>({url:'',title:'',description:'',collectionId:'',favorite:false,...initial,tags:normalizeTags(initial?.tags).join(', ')}));
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const url=urlOrBlank(values.url), [fetchUrl,setFetchUrl]=useState(url);
  const manual=useRef({title:false,description:false}), auto=useRef({title:'',description:''});
  useEffect(()=>{const timer=setTimeout(()=>setFetchUrl(url),450);return()=>clearTimeout(timer);},[url]);
  const preview=useMetadata(uid,fetchUrl,previewMode,fetchUrl===url&&!!url);
  const data=fetchUrl===url?preview.data:null;
  const change=(key,value)=>{
    if(key==='title'||key==='description')manual.current[key]=true;
    if(key==='url')set(v=>({...v,url:value,title:auto.current.title&&v.title===auto.current.title?'':v.title,description:auto.current.description&&v.description===auto.current.description?'':v.description}));
    else set(v=>({...v,[key]:value}));setError('');
  };
  const fill=(v,meta,target)=>{
    const result={...v};
    if(meta&&target){
      if(!manual.current.title&&defaultTitle(v.title,target)&&meta.title){result.title=meta.title;auto.current.title=meta.title;}
      if(!manual.current.description&&!v.description.trim()&&meta.description){result.description=meta.description;auto.current.description=meta.description;}
    }
    return result;
  };
  useEffect(()=>{if(data&&url)set(v=>urlOrBlank(v.url)===url?fill(v,data,url):v);},[data,url]);
  const submit=async e=>{
    e.preventDefault();setError('');setBusy(true);
    try {
      let candidate=values; const target=metadataTarget(url,window.location.origin);
      if(previewMode==='automatic'&&target&&((!manual.current.title&&defaultTitle(values.title,url))||(!manual.current.description&&!values.description.trim()))) {
        const result=await requestMetadata(uid,target);candidate=fill(values,result?.data,url);
      }
      const bookmark=normalizeBookmark(candidate),changedUrl=!initial?.id||bookmark.url!==urlOrBlank(initial.url);
      if(changedUrl&&bookmarks.some(b=>b.id!==initial?.id&&urlOrBlank(b.url)===bookmark.url))throw Error('This link is already in your library.');
      await onSave(bookmark,initial?.id);close();
    }catch(err){setError(err.message);setBusy(false);}
  };
  const sample={url:url||'https://new.example',title:values.title},selected=normalizeTags(values.tags);
  const suggestions=normalizeTags([...DEFAULT_TAGS,...bookmarks.flatMap(b=>normalizeTags(b.tags))]).slice(0,18);
  const toggleTag=tag=>{const has=selected.some(t=>t.toLowerCase()===tag.toLowerCase());change('tags',normalizeTags(has?selected.filter(t=>t.toLowerCase()!==tag.toLowerCase()):[...selected,tag]).join(', '));};
  return <Modal title={initial?.id?'Edit bookmark':'Add bookmark'} width={800} close={close} busy={busy}><form className="editor" onSubmit={submit}>
    <div className="editor-preview"><div className="sample"><div className="sample-picture"><RichCover bookmark={sample} data={data} mark={52}/></div><div className="sample-foot"><SiteTile url={sample.url} icon={data?.icon} size={32}/><span><b>{values.title.trim()||(url?domain(url):'New site')}</b><span className="muted">{url?domain(url):'your link'}</span></span></div></div>
      {previewMode!=='off'&&fetchUrl===url&&preview.eligible&&<button type="button" className="button raised" disabled={preview.loading||busy} onClick={()=>preview.load(true,true)}>{preview.loading?'Fetching details…':preview.has?'Refresh site details':'Fetch site details'}</button>}
    </div>
    <div className="editor-fields">
      <label className="field">Link<input autoFocus disabled={busy} value={values.url} onChange={e=>change('url',e.target.value)} placeholder="example.com/article" inputMode="url" autoCapitalize="none" spellCheck="false" required maxLength={LIMITS.url}/></label>
      <label className="field">Title<input disabled={busy} value={values.title} onChange={e=>change('title',e.target.value)} maxLength={LIMITS.title} placeholder="Uses the website name if blank"/></label>
      <label className="field">Description<textarea disabled={busy} rows={3} value={values.description} onChange={e=>change('description',e.target.value)} maxLength={LIMITS.description} placeholder="Automatically filled when available"/></label>
      <label className="field">Collection<select disabled={busy} value={collections.some(c=>c.id===values.collectionId)?values.collectionId:''} onChange={e=>change('collectionId',e.target.value)}><option value="">Unfiled</option>{collections.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className="field">Tags<input disabled={busy} value={values.tags} onChange={e=>change('tags',e.target.value)} maxLength={1100} placeholder="Add custom tags, separated by commas"/></label>
      <div className="tag-suggestions" role="group" aria-label="Suggested tags">{suggestions.map(t=><button type="button" className="tag" disabled={busy} key={t} aria-pressed={selected.some(s=>s.toLowerCase()===t.toLowerCase())} onClick={()=>toggleTag(t)}>{t}</button>)}</div>
      <label className="check"><input disabled={busy} type="checkbox" checked={values.favorite} onChange={e=>change('favorite',e.target.checked)}/> Add to favorites</label>
      {error&&<p role="alert" className="error-text">{error}</p>}
      <div className="dialog-actions"><button type="button" className="button secondary" onClick={close} disabled={busy}>Cancel</button><button className="button" disabled={busy}>{busy?'Saving…':'Save bookmark'}</button></div>
    </div></form></Modal>;
}
