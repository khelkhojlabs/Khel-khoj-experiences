const DB="khel-khoj-experiences", STORE="records";
export class LocalStore {
  async open() {
    if(this.promise) return this.promise;
    this.promise=new Promise((resolve,reject)=>{
      const req=indexedDB.open(DB,1);
      req.onupgradeneeded=()=>{ if(!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE,{keyPath:"key"}); };
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
    });
    return this.promise;
  }
  async set(key,value) {
    const db=await this.open();
    return new Promise((resolve,reject)=>{ const tx=db.transaction(STORE,"readwrite"); tx.objectStore(STORE).put({key,value,updatedAt:Date.now()}); tx.oncomplete=resolve; tx.onerror=()=>reject(tx.error); });
  }
  async get(key) {
    const db=await this.open();
    return new Promise((resolve,reject)=>{ const q=db.transaction(STORE).objectStore(STORE).get(key); q.onsuccess=()=>resolve(q.result?.value??null); q.onerror=()=>reject(q.error); });
  }
  async remove(key) {
    const db=await this.open();
    return new Promise((resolve,reject)=>{ const tx=db.transaction(STORE,"readwrite"); tx.objectStore(STORE).delete(key); tx.oncomplete=resolve; tx.onerror=()=>reject(tx.error); });
  }
}