// Private browser cache only. No metadata images are written to Firestore.
import { auth } from './firebase.js';
import {CACHE_LIMIT,keyFor,cleanMetadata,fresh} from './metadata-model.js';
export {metadataTarget,hasMetadata} from './metadata-model.js';
const memory = new Map(), inflight = new Map(), queue = [];
let active=0,database;
function db() {
  if (!database) database = new Promise((resolve,reject) => {
    if (!globalThis.indexedDB) { reject(Error('Browser cache unavailable')); return; }
    const request = indexedDB.open('bookmark-vault-link-metadata',1);
    request.onupgradeneeded = () => { const store = request.result.createObjectStore('previews',{keyPath:'key'}); store.createIndex('time','time'); store.createIndex('uid','uid'); };
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Cache blocked'));
  });
  return database;
}
function remember(entry) {
  memory.delete(entry.key); memory.set(entry.key,entry);
  while (memory.size > CACHE_LIMIT) memory.delete(memory.keys().next().value);
}
export async function readMetadata(uid,url) {
  if (!uid || !url) return null;
  const key = keyFor(uid,url); if (memory.has(key)) return memory.get(key);
  try {
    const storage = await db();
    const entry = await new Promise((resolve,reject) => { const r = storage.transaction('previews').objectStore('previews').get(key); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
    if (entry && entry.uid === uid) { const clean = {...entry,data:cleanMetadata(entry.data)}; remember(clean); return clean; }
  } catch { /* memory fallback */ }
  return null;
}
async function persist(uid,url,data) {
  const entry = { key:keyFor(uid,url), uid, time:Date.now(), data:cleanMetadata(data) }; remember(entry);
  try {
    const storage = await db();
    await new Promise((resolve,reject) => {
      const tx = storage.transaction('previews','readwrite'), store = tx.objectStore('previews');
      store.put(entry); const count = store.count();
      count.onsuccess = () => { let excess = count.result - CACHE_LIMIT; if (excess <= 0) return; const cursor = store.index('time').openCursor(); cursor.onsuccess = () => { if (cursor.result && excess-- > 0) { cursor.result.delete(); cursor.result.continue(); } }; };
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
    });
  } catch { /* memory fallback */ }
  return entry;
}
const generations = new Map();
export async function clearMetadata(uid) {
  generations.set(uid,(generations.get(uid)||0)+1);
  for (const [key,entry] of memory) if (entry.uid === uid) memory.delete(key);
  try { const storage = await db(); await new Promise((resolve,reject) => { const tx=storage.transaction('previews','readwrite'), cursor=tx.objectStore('previews').index('uid').openCursor(IDBKeyRange.only(uid)); cursor.onsuccess=()=>{if(cursor.result){cursor.result.delete();cursor.result.continue();}}; tx.oncomplete=resolve; tx.onerror=()=>reject(tx.error); }); } catch { /* already cleared from memory */ }
}
function run() {
  while (active < 2 && queue.length) {
    const task=queue.shift(); active++; task.work().then(task.resolve,task.reject).finally(()=>{active--;run();});
  }
}
function schedule(work) { return new Promise((resolve,reject)=>{queue.push({work,resolve,reject});run();}); }
export async function requestMetadata(uid,url,{force=false,shouldLoad=()=>true}={}) {
  if (!uid || !url) return null;
  const cached=await readMetadata(uid,url); if (!force && fresh(cached)) return cached;
  const key=keyFor(uid,url), generation=generations.get(uid)||0;
  if (inflight.has(key)) return inflight.get(key);
  const work=schedule(async()=>{
    if (!shouldLoad() || auth.currentUser?.uid !== uid || generation !== (generations.get(uid)||0)) return cached;
    try {
      const token=await auth.currentUser.getIdToken();
      if (auth.currentUser?.uid !== uid || !shouldLoad()) return cached;
      const r=await fetch('/api/metadata',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({url}),credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000)});
      if (!r.ok) { if (r.status===401 || r.status===429 || r.status>=500) throw Error('Preview temporarily unavailable'); return persist(uid,url,{}); }
      const data=cleanMetadata(await r.json());
      if (auth.currentUser?.uid!==uid || generation!==(generations.get(uid)||0)) return null;
      return persist(uid,url,data);
    } catch { return cached || null; }
  }).finally(()=>inflight.delete(key));
  inflight.set(key,work); return work;
}
