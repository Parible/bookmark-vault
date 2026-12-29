import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchGithubLinks, readSyncSettings, writeSyncSettings, SYNC_INTERVAL, smartImportPlan } from './smart-sync.js';
import { fetchVercelProjects } from './vercel.js';
import { commitSmartImport } from './store.js';

export default function useSmartSync(uid, ready, foreground) {
  const [settings,setSettings]=useState(()=>readSyncSettings(uid));
  const [vercelConnected,setVercelConnected]=useState(false);
  const [busy,setBusy]=useState(false), [status,setStatus]=useState({});
  const session=useRef(null), running=useRef(null), last=useRef({}), alive=useRef(false);
  useEffect(()=>{alive.current=true; return ()=>{alive.current=false;running.current?.abort();session.current=null;};},[]);
  const updateGithub=useCallback(value=>{
    if(running.current)return;
    last.current.github=0;
    setStatus(s=>({...s,github:''}));
    setSettings(writeSyncSettings(uid,value));
  },[uid]);
  const connectVercel=useCallback((token,teamId)=>{
    if(running.current || !token.trim())return;
    session.current={ token:token.trim(),teamId:teamId.trim() };
    last.current.vercel=0;setStatus(s=>({...s,vercel:''}));setVercelConnected(true);
  },[]);
  const disconnectVercel=useCallback(()=>{
    if(running.current)return;
    session.current=null;setVercelConnected(false);setStatus(s=>({...s,vercel:''}));
  },[]);
  const run=useCallback(async (force=false)=>{
    if(!ready || running.current || !alive.current)return;
    const now=Date.now();
    const due=source=>force || now-(last.current[source]||0)>=SYNC_INTERVAL;
    const sources=[];
    if(settings.github && due('github'))sources.push('github');
    if(session.current && due('vercel'))sources.push('vercel');
    if(!sources.length)return;
    const controller=new AbortController();running.current=controller;setBusy(true);
    try {
      for(const source of sources) {
        if(controller.signal.aborted)break;
        last.current[source]=Date.now();
        setStatus(s=>({...s,[source]:'Discovering links…'}));
        const timeout=setTimeout(()=>controller.abort(new Error('Sync timed out. Try again.')),60000);
        try {
          const data=source==='github'
            ? await fetchGithubLinks({...settings,signal:controller.signal})
            : { rows:await fetchVercelProjects({...session.current,signal:controller.signal}), warnings:[] };
          clearTimeout(timeout);
          controller.signal.throwIfAborted();
          const plan=smartImportPlan(data.rows,[],[]);
          const stats=await commitSmartImport(uid,plan.accepted.map(({bookmark,collection})=>({...bookmark,collection})),controller.signal);
          if(alive.current)setStatus(s=>({...s,[source]:`${stats.added} added · ${stats.duplicates} already saved · ${new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}${data.warnings.length?' · '+data.warnings.join(' '):''}`}));
        } catch(e) {
          if(alive.current)setStatus(s=>({...s,[source]:controller.signal.aborted?'Sync interrupted. Try again.':e?.message || 'Sync failed. Try again.'}));
        } finally {clearTimeout(timeout);}
      }
    } finally {running.current=null;if(alive.current)setBusy(false);}
  },[uid,ready,settings]);
  useEffect(()=>{
    if(!ready || !foreground || (!settings.github&&!vercelConnected))return;
    const timer=setTimeout(()=>run(),300);
    const interval=setInterval(()=>run(),60000);
    return()=>{clearTimeout(timer);clearInterval(interval);};
  },[ready,foreground,settings,vercelConnected,run]);
  return {settings,updateGithub,vercelConnected,connectVercel,disconnectVercel,busy,status,syncNow:()=>run(true)};
}
