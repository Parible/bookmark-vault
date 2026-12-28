import { collection, disableNetwork, doc, enableNetwork, onSnapshot, serverTimestamp, setDoc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db, auth } from './firebase.js';
import { normalizeBookmark, collectionName, planImport } from './model.js';
import { normalizePreferences } from './settings.js';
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
export async function removeBookmark(uid, id) { requireOwner(uid); await deleteDoc(ref(uid, 'bookmarks', id)); }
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
