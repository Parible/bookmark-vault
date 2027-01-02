import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchGithubLinks, readSyncSettings, writeSyncSettings, SYNC_INTERVAL, smartImportPlan, readRemovedLinks, clearRemovedLinks, runUnsync } from './smart-sync.js';
import { vercelSessionRequest } from './vercel-session-client.js';
import { auth } from './firebase.js';
import { commitSmartImport, removeBookmarks, removeSyncedBookmarks } from './store.js';

export default function useSmartSync(uid, ready, foreground) {
  const [settings,setSettings]=useState(()=>readSyncSettings(uid));
  const [vercelConnected,setVercelConnected]=useState(false), [vercelPending,setVercelPending]=useState(true);
  const [busy,setBusy]=useState(false), [mutating,setMutating]=useState(false), [status,setStatus]=useState({});
  const mutation=useRef(false);
  const getRemovedCount=()=>{try{return readRemovedLinks(uid).size;}catch{return null;}};
  const [removedCount,setRemovedCount]=useState(getRemovedCount);
  const refreshRemoved=()=>setRemovedCount(getRemovedCount());
  const connectionAction=useRef(null), running=useRef(null), last=useRef({}), alive=useRef(false);
  useEffect(()=>{alive.current=true; return ()=>{
    alive.current=false;running.current?.abort();connectionAction.current?.abort();connectionAction.current=null;
  };},[]);
  const request=useCallback((action,signal,input={})=>vercelSessionRequest({
    uid,getUser:()=>auth.currentUser,action,signal,...input
  }),[uid]);
  const connection=useCallback(async (action,input={})=>{
    if(running.current||connectionAction.current||mutation.current||!alive.current)return;
    const controller=new AbortController();connectionAction.current=controller;setVercelPending(true);
    const timer=setTimeout(()=>controller.abort(),30000);
    setStatus(s=>({...s,vercel:''}));
    try {
      let data=await request(action,controller.signal,input);
      // A successful provider check isn't a remembered connection unless the
      // browser actually accepted the Set-Cookie and sends it back.
      if(action==='connect'){
        data=await request('status',controller.signal);
        if(!data.connected)throw new Error('Your browser did not keep the Vercel cookie. Allow first-party cookies and reconnect.');
      }
      if(alive.current&&!controller.signal.aborted){
        setVercelConnected(data.connected);
        if(action==='connect'||action==='status')last.current.vercel=0;
        setStatus(s=>({...s,vercel:action==='disconnect'?'Disconnected from this browser.':data.connected?'Remembered connection ready.':''}));
      }
    }catch(e){
      if(alive.current&&connectionAction.current===controller)setStatus(s=>({...s,vercel:controller.signal.aborted?'Connection check timed out. Try again.':e?.message||'Connection failed. Try again.'}));
    }finally{
      clearTimeout(timer);
      if(connectionAction.current===controller){connectionAction.current=null;if(alive.current)setVercelPending(false);}
    }
  },[request]);
  useEffect(()=>{connection('status');},[connection]);

  const updateGithub=useCallback(value=>{
    if(running.current||connectionAction.current||mutation.current)return;
    last.current.github=0;
    setStatus(s=>({...s,github:''}));
    setSettings(writeSyncSettings(uid,value));
  },[uid]);
  const connectVercel=useCallback((token,teamId)=>connection('connect',{token:token.trim(),teamId:teamId.trim()}),[connection]);
  const checkVercel=useCallback(()=>connection('status'),[connection]);
  const run=useCallback(async (force=false)=>{
    if(!ready||running.current||connectionAction.current||mutation.current||!alive.current)return;
    const now=Date.now();
    const due=source=>force||now-(last.current[source]||0)>=SYNC_INTERVAL;
    const sources=[];
    if(settings.github&&due('github'))sources.push('github');
    if(vercelConnected&&due('vercel'))sources.push('vercel');
    if(!sources.length)return;
    const controller=new AbortController();running.current=controller;setBusy(true);
    try {
      for(const source of sources){
        if(controller.signal.aborted)break;
        last.current[source]=Date.now();
        setStatus(s=>({...s,[source]:'Discovering links…'}));
        const timeout=setTimeout(()=>controller.abort(new Error('Sync timed out. Try again.')),60000);
        try {
          const data=source==='github'
            ? await fetchGithubLinks({...settings,signal:controller.signal})
            : await request('sync',controller.signal);
          clearTimeout(timeout);
          controller.signal.throwIfAborted();
          const plan=smartImportPlan(data.rows,[],[]);
          const stats=await commitSmartImport(uid,plan.accepted.map(({bookmark,collection})=>({...bookmark,collection})),controller.signal);
          const warnings=Array.isArray(data.warnings)?data.warnings:[];
          if(alive.current)setStatus(s=>({...s,[source]:stats.added+' added · '+stats.duplicates+' already saved'+(stats.skipped?' · '+stats.skipped+' removed links skipped':'')+' · '+new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+(warnings.length?' · '+warnings.join(' '):'')}));
        }catch(e){
          if(alive.current){
            if(source==='vercel'&&e?.code==='reconnect')setVercelConnected(false);
            setStatus(s=>({...s,[source]:controller.signal.aborted?'Sync interrupted. Try again.':e?.message||'Sync failed. Try again.'}));
          }
        }finally{clearTimeout(timeout);}
      }
    }finally{running.current=null;if(alive.current)setBusy(false);}
  },[uid,ready,settings,vercelConnected,request]);
  useEffect(()=>{
    if(!ready||!foreground||vercelPending||(!settings.github&&!vercelConnected))return;
    const timer=setTimeout(()=>run(),300);
    const interval=setInterval(()=>run(),60000);
    return()=>{clearTimeout(timer);clearInterval(interval);};
  },[ready,foreground,settings,vercelConnected,vercelPending,run]);
  // A cleanup and a sync may never overlap within the same tab.
  const exclusive=async work=>{
    if(running.current||connectionAction.current||mutation.current||!ready||!alive.current)throw new Error('Wait for syncing to finish, then try again.');
    mutation.current=true;setMutating(true);
    try{return await work();}
    finally{mutation.current=false;if(alive.current){setMutating(false);refreshRemoved();}}
  };
  const deleteSelected=items=>exclusive(()=>removeBookmarks(uid,items));
  const unsync=(source,remove)=>exclusive(()=>runUnsync({
    source,remove,
    disconnectGithub:()=>{
      setSettings(writeSyncSettings(uid,{...settings,github:false},globalThis.localStorage,true));
      setStatus(s=>({...s,github:'Disconnected from this browser.'}));
    },
    disconnectVercel:async()=>{
      const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),30000);
      try{
        const data=await request('disconnect',controller.signal);
        if(data.connected)throw new Error('Vercel is still connected. Try unsyncing again.');
        if(alive.current){setVercelConnected(false);setStatus(s=>({...s,vercel:'Disconnected from this browser.'}));}
      }finally{clearTimeout(timer);}
    },
    removeImported:source=>removeSyncedBookmarks(uid,source)
  }));
  const resetRemoved=()=>exclusive(async()=>{clearRemovedLinks(uid);last.current={};});
  useEffect(()=>{
    const update=e=>{
      if(e.key===`bookmark-vault.smart-sync.${uid}`||e.key===null){
        running.current?.abort();setSettings(readSyncSettings(uid));last.current.github=0;
      }
      if(e.key===`bookmark-vault.smart-sync.removed.${uid}`||e.key===null)refreshRemoved();
    };
    window.addEventListener('storage',update);return()=>window.removeEventListener('storage',update);
  },[uid]);
  return {settings,updateGithub,vercelConnected,vercelPending,connectVercel,checkVercel,busy:busy||mutating,mutating,status,syncNow:()=>run(true),deleteSelected,unsync,removedCount,refreshRemoved,resetRemoved};
}
