import { collection, disableNetwork, doc, enableNetwork, onSnapshot, serverTimestamp, setDoc, updateDoc, deleteDoc, writeBatch, getDocsFromServer, runTransaction } from 'firebase/firestore';
import { db, auth } from './firebase.js';
import { normalizeBookmark, collectionName, planImport } from './model.js';
import { normalizePreferences } from './settings.js';
import { smartImportPlan, smartId, smartBookmarkId, readRemovedLinks, rememberRemovedLinks, syncedBookmarks, filterRemovedRows } from './smart-sync.js';
function requireOwner(uid) { if (!uid || auth.currentUser?.uid !== uid) throw new Error('Your session changed. Please sign in again.'); }
const path = (uid, kind) => collection(db, 'users', uid, kind);
const ref = (uid, kind, id) => doc(path(uid, kind), id);
const stamp = () => ({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
export function subscribe(uid, kind, onData, onError) {
  requireOwner(uid);
  return onSnapshot(path(uid, kind), { includeMetadataChanges: true }, snap => onData(snap.docs.map(d => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id })), snap.metadata), onError);
}
export async function saveBookmark(uid, input, id) {
  requireOwner(uid); const b = normalizeBookmark(input);
  if (id) await updateDoc(ref(uid, 'bookmarks', id), { ...b, updatedAt: serverTimestamp() });
  if (id) return id;
  const created = doc(path(uid, 'bookmarks'));
  await setDoc(created, { ...b, ...stamp() });
  return created.id;
}
export async function setFavorite(uid, id, favorite) { requireOwner(uid); await updateDoc(ref(uid, 'bookmarks', id), { favorite: !!favorite, updatedAt: serverTimestamp() }); }
// Remember exclusions before deleting; a later foreground sync must not restore them.
export async function removeBookmarks(uid, bookmarks) {
  requireOwner(uid);
  const unique=[...new Map(bookmarks.map(b=>[b.id,b])).values()];
  if(!unique.length)return 0;
  await rememberRemovedLinks(uid, unique);
  let removed=0;
  try {
    for(let i=0;i<unique.length;i+=400) {
      requireOwner(uid);
      const batch=writeBatch(db), items=unique.slice(i,i+400);
      for(const b of items)batch.delete(ref(uid,'bookmarks',b.id));
      await batch.commit();removed+=items.length;
    }
  } catch(e) {throw new Error(`Removed ${removed} of ${unique.length} bookmarks. Retry the remaining items. ${e.message}`);}
  return removed;
}
export async function removeSyncedBookmarks(uid, source) {
  requireOwner(uid);
  const [bs,cs]=await Promise.all([getDocsFromServer(path(uid,'bookmarks')),getDocsFromServer(path(uid,'collections'))]);
  const unpack=s=>s.docs.map(d=>({...d.data(),id:d.id}));
  return removeBookmarks(uid,syncedBookmarks(unpack(bs),unpack(cs),source));
}
export async function saveCollection(uid, name, id) {
  requireOwner(uid); const n = collectionName(name);
  if (id) await updateDoc(ref(uid, 'collections', id), { name: n, updatedAt: serverTimestamp() });
  else await setDoc(doc(path(uid, 'collections')), { name: n, ...stamp() });
}
// Deleting a collection never deletes bookmarks. Orphaned IDs render as unfiled.
export async function removeCollection(uid, id) { requireOwner(uid); await deleteDoc(ref(uid, 'collections', id)); }
export async function commitImport(uid, data, bookmarks, collections, onProgress = () => {}) {
  requireOwner(uid);
  const plan = planImport(data.rows, bookmarks, collections);
  const ids = new Map(collections.map(c => [c.name.toLowerCase(), c.id]));
  const names = [...new Set([...plan.collections, ...data.collections].map(n => collectionName(n)))];
  let batch = writeBatch(db), count = 0, written = 0;
  const flush = async () => { if (!count) return; requireOwner(uid); await batch.commit(); written += count; onProgress(written); batch = writeBatch(db); count = 0; };
  const queue = async (r, value) => { batch.set(r, value); count++; if (count >= 400) await flush(); };
  try {
    for (const name of names) {
      const key = name.toLowerCase(); if (ids.has(key)) continue;
      const r = doc(path(uid, 'collections')); ids.set(key, r.id); await queue(r, { name, ...stamp() });
    }
    for (const { bookmark, collection: group } of plan.accepted) await queue(doc(path(uid, 'bookmarks')), { ...bookmark, collectionId: ids.get(group.toLowerCase()) || '', ...stamp() });
    await flush();
  } catch (e) { throw new Error(`Import stopped after ${written} confirmed writes. Refresh the data before retrying; duplicate links are skipped. ${e.message}`); }
  return plan;
}

// Only small preferences are stored; no remote page data or screenshot.
const preferencesRef = uid => ref(uid, 'settings', 'preferences');
export function subscribePreferences(uid, onData, onError) {
  requireOwner(uid);
  return onSnapshot(preferencesRef(uid), { includeMetadataChanges: true }, snap => onData(normalizePreferences(snap.data()), snap.metadata), onError);
}
export async function savePreferences(uid, input) {
  requireOwner(uid);
  await setDoc(preferencesRef(uid), { ...normalizePreferences(input), updatedAt: serverTimestamp() });
}
export async function reconnect() { await disableNetwork(db); await enableNetwork(db); }

// Stable IDs make concurrent Smart Sync runs idempotent. Manual imports retain
// their existing document structure; live server reads skip existing manual URLs.
export async function commitSmartImport(uid, rows, signal) {
  const check = () => { requireOwner(uid); signal?.throwIfAborted(); };
  check();
  const [bs, cs] = await Promise.all([getDocsFromServer(path(uid,'bookmarks')), getDocsFromServer(path(uid,'collections'))]);
  check();
  const unpack = s=>s.docs.map(d=>({...d.data(),id:d.id}));
  const bookmarks=unpack(bs), collections=unpack(cs);
  const excluded=readRemovedLinks(uid);
  const {eligible,skipped:initialSkipped}=await filterRemovedRows(rows,excluded);
  const plan=smartImportPlan(eligible,bookmarks,collections);
  let skipped=initialSkipped;
  const ids=new Map(collections.map(c=>[c.name.toLowerCase(),c.id]));
  for(const name of plan.collections) {
    const key=name.toLowerCase(), id=await smartId('collection:'+key), r=ref(uid,'collections',id);
    check();
    const collectionId=await runTransaction(db,async tx=>{
      const snap=await tx.get(r); check();
      if(!snap.exists()) {tx.set(r,{name,...stamp()});return id;}
      return snap.data().name.toLowerCase()===key?id:'';
    });
    ids.set(key,collectionId);
  }
  let added=0;
  for(let i=0;i<plan.accepted.length;i+=50) {
    const items=await Promise.all(plan.accepted.slice(i,i+50).map(async ({bookmark,collection:group})=>({
      ref:ref(uid,'bookmarks',await smartBookmarkId(bookmark.url)),
      value:{...bookmark,collectionId:ids.get(group.toLowerCase())||'',...stamp()}
    })));
    check();
    const result=await runTransaction(db,async tx=>{
      const snaps=await Promise.all(items.map(item=>tx.get(item.ref)));check();
      const excluded=readRemovedLinks(uid);
      let n=0, suppressed=0;
      items.forEach((item,j)=>{
        if(excluded.has(item.ref.id)){suppressed++;return;}
        if(!snaps[j].exists()){tx.set(item.ref,item.value);n++;}
      });
      return {n,suppressed};
    });
    added+=result.n;skipped+=result.suppressed;
  }
  return { added, skipped, duplicates:plan.duplicates+plan.accepted.length-added-(skipped-initialSkipped) };
}
