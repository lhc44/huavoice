/** Imported HVF works only. No microphone/media blobs, accounts or cloud storage. */
import {create} from "zustand";
import {validateHVF,type HVF} from "./hvf.mjs";
export interface Work {id:string;name:string;project:HVF;created:number}
export function workName(p:HVF){return p.mode==="sing"?p.title||"未命名歌曲":p.text.trim().replace(/\s+/g," ").slice(0,30)||"未命名朗读";}
export function snapshotWork(project:HVF,name=workName(project),id:string=crypto.randomUUID(),created=Date.now()):Work{
 return {id,name:name.trim().slice(0,120)||workName(project),project:validateHVF(project),created};
}
let dbPromise:Promise<IDBDatabase>|undefined;
function db(){
 if(!dbPromise)dbPromise=new Promise<IDBDatabase>((resolve,reject)=>{
  const r=indexedDB.open("huavoice-works",1);
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains("works"))r.result.createObjectStore("works",{keyPath:"id"});};
  r.onerror=()=>reject(r.error??Error("作品库无法打开"));r.onblocked=()=>reject(Error("请关闭其他旧版华声页面"));
  r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();dbPromise=undefined;};resolve(r.result);};
 }).catch(e=>{dbPromise=undefined;throw e;});
 return dbPromise;
}
async function operation<T>(mode:IDBTransactionMode,fn:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
 const d=await db();
 return new Promise((resolve,reject)=>{
  const tx=d.transaction("works",mode),r=fn(tx.objectStore("works"));
  tx.oncomplete=()=>resolve(r.result);tx.onabort=()=>reject(tx.error??Error("作品库操作中断"));tx.onerror=()=>reject(tx.error??r.error??Error("作品库操作失败"));
 });
}
export const useWorks=create<{items:Work[];refresh:()=>Promise<void>;save:(p:HVF,name?:string)=>Promise<Work>;remove:(id:string)=>Promise<void>}>(()=>({
 items:[],
 refresh:async()=>{const items=await operation("readonly",s=>s.getAll()) as Work[];useWorks.setState({items:items.sort((a,b)=>b.created-a.created)});},
 save:async(p,name)=>{const w=snapshotWork(p,name);await operation("readwrite",s=>s.put(w));await useWorks.getState().refresh();return w;},
 remove:async(id)=>{await operation("readwrite",s=>s.delete(id));await useWorks.getState().refresh();}
}));
