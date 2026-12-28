import { before, after, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { collection, collectionGroup, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
let env;
const projectId = 'demo-bookmark-vault';
const b = () => ({url:'https://example.com/',title:'Example',description:'',collectionId:'',tags:['test'],favorite:false,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
const c = () => ({name:'Collection',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
const db = uid => uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore();
const link = (database,uid,id='one')=>doc(database,'users',uid,'bookmarks',id);
const group = (database,uid,id='one')=>doc(database,'users',uid,'collections',id);
before(async()=>{if(!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run with npm run test:rules (emulator only).'); env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync('firestore.rules','utf8')}});});
beforeEach(async()=>{await env.clearFirestore();});
after(async()=>{await env?.cleanup();});
test('owner can create, read, list, update and delete bookmarks and collections',async()=>{
  const alice=db('alice'); await assertSucceeds(setDoc(link(alice,'alice'),b())); await assertSucceeds(getDoc(link(alice,'alice'))); await assertSucceeds(getDocs(collection(alice,'users/alice/bookmarks'))); await assertSucceeds(updateDoc(link(alice,'alice'),{favorite:true,updatedAt:serverTimestamp()})); await assertSucceeds(deleteDoc(link(alice,'alice')));
  await assertSucceeds(setDoc(group(alice,'alice'),c())); await assertSucceeds(getDocs(collection(alice,'users/alice/collections'))); await assertSucceeds(updateDoc(group(alice,'alice'),{name:'New',updatedAt:serverTimestamp()})); await assertSucceeds(deleteDoc(group(alice,'alice')));
});
test('anonymous and another user cannot read, list, create, modify or delete private data',async()=>{
  const alice=db('alice'); await assertSucceeds(setDoc(link(alice,'alice'),b())); await assertSucceeds(setDoc(group(alice,'alice'),c()));
  for(const other of [db(null),db('bob')]){
    for(const [kind,ref,value] of [['bookmarks',link,b],['collections',group,c]]){
      await assertFails(getDoc(ref(other,'alice'))); await assertFails(getDocs(collection(other,'users','alice',kind))); await assertFails(setDoc(ref(other,'alice','new'),value())); await assertFails(updateDoc(ref(other,'alice'),{updatedAt:serverTimestamp()})); await assertFails(deleteDoc(ref(other,'alice')));
    }
  }
});
test('deny global collection group access and arbitrary user paths',async()=>{
  const alice=db('alice'); await assertFails(getDocs(collectionGroup(alice,'bookmarks'))); await assertFails(setDoc(doc(alice,'users/alice'),{name:'Alice'})); await assertFails(setDoc(doc(alice,'other/alice'),{anything:true}));
});
test('schema rejects unknown fields, malicious schemes, invalid tags, bad timestamps and oversized data',async()=>{
  const alice=db('alice'); for(const patch of [{owner:'bob'},{url:'javascript:alert(1)'},{tags:[{}]},{tags:['a'.repeat(51)]},{title:''},{createdAt:Timestamp.fromMillis(0)},{description:'x'.repeat(2001)},{favorite:'true'}]) await assertFails(setDoc(link(alice,'alice'),{...b(),...patch}));
  await assertSucceeds(setDoc(link(alice,'alice'),b())); await assertFails(updateDoc(link(alice,'alice'),{createdAt:Timestamp.fromMillis(0),updatedAt:serverTimestamp()})); await assertFails(updateDoc(link(alice,'alice'),{favorite:true}));
});
const preview=(database,uid,id='one')=>doc(database,'users',uid,'previews',id);
const index=(database,uid)=>doc(database,'users',uid,'settings','previews');
const image=(size=40)=>'data:image/webp;base64,'+'A'.repeat(size);
test('previews are private, screenshots are bounded and only safe image data is stored',async()=>{
  const alice=db('alice'); await assertSucceeds(setDoc(preview(alice,'alice'),{image:image(390000),updatedAt:serverTimestamp()})); await assertSucceeds(getDoc(preview(alice,'alice')));
  await assertSucceeds(setDoc(index(alice,'alice'),{items:{one:'s|#0a62f0|1'},updatedAt:serverTimestamp()},{merge:true})); await assertSucceeds(setDoc(index(alice,'alice'),{items:{two:'c|#0a62f0|2'},updatedAt:serverTimestamp()},{merge:true})); await assertSucceeds(getDoc(index(alice,'alice')));
  for(const other of [db(null),db('bob')]) for(const ref of [preview(other,'alice'),index(other,'alice')]){ await assertFails(getDoc(ref)); await assertFails(setDoc(ref,{image:image(),updatedAt:serverTimestamp()})); await assertFails(deleteDoc(ref)); }
  for(const bad of [{image:image(400001)},{image:'https://tracker.example/pixel.png'},{image:'data:image/svg+xml;base64,AAAA'},{image:image(),owner:'bob'},{image:image(),updatedAt:Timestamp.fromMillis(0)}]) await assertFails(setDoc(preview(alice,'alice','bad'),{updatedAt:serverTimestamp(),...bad}));
  await assertFails(setDoc(index(alice,'alice'),{items:'x',updatedAt:serverTimestamp()})); await assertFails(setDoc(doc(alice,'users/alice/settings/other'),{items:{},updatedAt:serverTimestamp()}));
  await assertSucceeds(deleteDoc(preview(alice,'alice')));
});
