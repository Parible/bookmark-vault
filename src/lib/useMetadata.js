import { useCallback, useEffect, useRef, useState } from 'react';
import { hasMetadata, metadataTarget, readMetadata, requestMetadata } from './metadata.js';
export function useMetadata(uid,raw,mode,automatic=false) {
  const url=metadataTarget(raw,window.location.origin), [entry,setEntry]=useState(null), [loading,setLoading]=useState(false), [attempted,setAttempted]=useState(false);
  const current=useRef({uid,url,mode,automatic}); current.current={uid,url,mode,automatic};
  const alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const same=useCallback(()=>alive.current && current.current.uid===uid && current.current.url===url && current.current.mode!=='off',[uid,url]);
  const load=useCallback(async(force=false,manual=false)=>{
    if(!url || !uid || mode==='off')return null;
    setLoading(true);
    const result=await requestMetadata(uid,url,{force,shouldLoad:()=>same() && (manual || current.current.automatic)});
    if(same()){setEntry(result);setLoading(false);setAttempted(true);}
    return result?.data || null;
  },[uid,url,mode,same]);
  useEffect(()=>{
    let cancelled=false;setEntry(null);setAttempted(false);setLoading(false);
    if(uid && url && mode!=='off') readMetadata(uid,url).then(result=>{if(!cancelled){setEntry(result);setAttempted(!!result);}});
    return()=>{cancelled=true;};
  },[uid,url,mode]);
  // A card must be visible (or the editor active) before uncached automatic work.
  useEffect(()=>{if(mode==='automatic'&&automatic&&url)load(false);},[mode,automatic,url,load]);
  const data=mode!=='off' && entry?.key===JSON.stringify([uid,url]) ? entry.data : null;
  return { data, loading, attempted, eligible:!!url, load, has:hasMetadata(data) };
}
export function useVisible() {
  const ref=useRef(null),[visible,setVisible]=useState(false);
  useEffect(()=>{
    if(!ref.current || !('IntersectionObserver' in window)){setVisible(true);return undefined;}
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{rootMargin:'100px'});
    observer.observe(ref.current);return()=>observer.disconnect();
  },[]);
  return [ref,visible];
}
