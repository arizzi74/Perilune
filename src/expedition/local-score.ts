// Device-only user audio. Never send a filename or file to the server.
export async function localScore(value?:Blob|null):Promise<Blob|undefined>{
 const db=await new Promise<IDBDatabase>((resolve,reject)=>{
  const open=indexedDB.open('perilune-audio',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('tracks')
  open.onsuccess=()=>resolve(open.result)
  open.onerror=()=>reject(open.error)
 })
 try{
  return await new Promise<Blob|undefined>((resolve,reject)=>{
   const tx=db.transaction('tracks',value===undefined?'readonly':'readwrite')
   const store=tx.objectStore('tracks')
   const request=value===undefined?store.get('selene'):value===null?store.delete('selene'):store.put(value,'selene')
   tx.oncomplete=()=>resolve(value===undefined?request.result:undefined)
   tx.onabort=()=>reject(tx.error)
  })
 }finally{db.close()}
}
