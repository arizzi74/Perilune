// Device-local OpenAI credentials. Neither the passphrase nor a derived key
// survives an operation. The application path scopes the name, not access:
// other code on this origin can still read browser storage.
const rounds=600_000
const validKey=(key:string)=>/^sk-[!-~]{8,509}$/.test(key)
const encoder=new TextEncoder()
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>
type Protected={v:1,alg:'AES-256-GCM',kdf:'PBKDF2-SHA256',rounds:number,salt:string,iv:string,data:string}
type RecordV1=Protected|{v:1,plain:string}
type Mode='empty'|'memory'|'plain'|'protected'|'damaged'
export const minPassphrase=12
export const canEncrypt=()=>!!globalThis.crypto?.subtle

export class KeyError extends Error{
 constructor(message:string){super(message)}
}

const encode=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes))
function decode(text:string){
 const bytes=Uint8Array.from(atob(text),ch=>ch.charCodeAt(0))
 if(encode(bytes)!==text)throw new KeyError('The saved key is damaged.')
 return bytes
}

// Validate and bound all fields before performing any key derivation.
function parse(text:string):RecordV1|undefined{
 if(text.length>1600)return
 try{
  const rec=JSON.parse(text)
  if(rec?.v!==1)return
  if(typeof rec.plain==='string'&&Object.keys(rec).length===2&&validKey(rec.plain))return rec
  if(rec.alg!=='AES-256-GCM'||rec.kdf!=='PBKDF2-SHA256'||rec.rounds!==rounds||Object.keys(rec).length!==7)return
  if(typeof rec.salt!=='string'||typeof rec.iv!=='string'||typeof rec.data!=='string')return
  const n=decode(rec.data).length
  if(n>=27&&n<=528&&decode(rec.salt).length===16&&decode(rec.iv).length===12)return rec
 }catch{/* An invalid record can be removed or replaced. */}
}

async function derive(passphrase:string,salt:Uint8Array<ArrayBuffer>,usage:'encrypt'|'decrypt'){
 const bytes=encoder.encode(passphrase)
 try{
  const source=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey'])
  return await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:rounds,salt},
   source,{name:'AES-GCM',length:256},false,[usage])
 }finally{bytes.fill(0)}
}

const params=(scope:string,iv:Uint8Array<ArrayBuffer>)=>({
 name:'AES-GCM',iv,tagLength:128,additionalData:encoder.encode(scope)
})

async function seal(scope:string,passphrase:string,raw:string):Promise<Protected>{
 if(passphrase.trim().length<minPassphrase)throw new KeyError('Use at least '+minPassphrase+' characters for the passphrase.')
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const key=await derive(passphrase,salt,'encrypt')
 const bytes=encoder.encode(raw)
 try{
  const data=await crypto.subtle.encrypt(params(scope,iv),key,bytes)
  return {v:1,alg:'AES-256-GCM',kdf:'PBKDF2-SHA256',rounds,salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(data))}
 }finally{bytes.fill(0)}
}

async function unseal(scope:string,passphrase:string,rec:Protected){
 const key=await derive(passphrase,decode(rec.salt),'decrypt')
 const bytes=new Uint8Array(await crypto.subtle.decrypt(params(scope,decode(rec.iv)),key,decode(rec.data)))
 try{
  const raw=new TextDecoder().decode(bytes)
  if(!validKey(raw))throw new KeyError('The saved key is damaged.')
  return raw
 }finally{bytes.fill(0)}
}

function localStore(){
 try{return window.localStorage}catch{return undefined}
}

export class OpenAIKey{
 // Keep secrets out of object spreads, JSON exports and session snapshots.
 #active?:string
 #record:string|null=null
 #revision=0
 #store?:Store
 #mode:Mode='empty'
 readonly name:string
 constructor(scope:string,store:Store|undefined=localStore()){
  this.name='perilune:openai:v1:'+scope
  this.#store=store
  this.refresh()
 }
 get mode(){return this.#mode}
 get configured(){return this.#mode!=='empty'}
 get persistent(){return !!this.#store}
 key(){return this.#active}
 cancel(){this.#revision++}
 lock(){
  this.cancel()
  if(this.#mode==='protected'||this.#mode==='memory')this.#active=undefined
  if(this.#mode==='memory')this.#mode='empty'
 }
 refresh(){
  let text:string|null
  try{text=this.#store?.getItem(this.name)??null}catch{this.#store=undefined;text=null}
  if(text===this.#record)return false
  this.cancel()
  this.#record=text
  const rec=text===null?undefined:parse(text)
  this.#active=rec&&'plain' in rec?rec.plain:undefined
  this.#mode=text===null?'empty':!rec?'damaged':this.#active?'plain':'protected'
  return true
 }
 // Check the backing record as well as local cancellation. A second tab
 // may have removed it while Web Crypto was deriving the wrapping key.
 #check(rev:number){
  if(this.#revision!==rev)throw new KeyError('The key changed. Try again.')
  if(!this.#store)return
  try{if(this.#store.getItem(this.name)===this.#record)return}
  catch{throw new KeyError('This browser blocked access to storage.')}
  throw new KeyError('Another tab changed the saved key. Try again.')
 }
 #write(text:string|null){
  if(text===null&&this.#record===null)return
  if(!this.#store)throw new KeyError('Browser storage is unavailable. Try using the key for this tab only.')
  try{
   if(text===null)this.#store.removeItem(this.name)
   else this.#store.setItem(this.name,text)
  }catch{throw new KeyError('Could not update browser storage. Check site permissions and available space.')}
  this.#record=text
 }
 async save(input:string,remember:boolean,passphrase?:string){
  const key=input.trim()
  if(!validKey(key))throw new KeyError('Enter an OpenAI API key starting with sk- and without spaces.')
  const revision=++this.#revision
  let text:string|null=null
  if(remember){
   if(passphrase!==undefined){
    if(!canEncrypt())throw new KeyError('Encryption requires a secure browser connection.')
    text=JSON.stringify(await seal(this.name,passphrase,key))
   }else text=JSON.stringify({v:1,plain:key})
  }
  this.#check(revision)
  this.#write(text)
  this.#mode=!remember?'memory':passphrase===undefined?'plain':'protected'
  this.#active=key
 }
 async unlock(passphrase:string){
  const rec=this.#record&&parse(this.#record)
  if(!rec||!('data' in rec))throw new KeyError('No protected key is saved.')
  if(!canEncrypt())throw new KeyError('Unlocking requires a secure browser connection.')
  const revision=++this.#revision
  let key:string
  try{key=await unseal(this.name,passphrase,rec)}
  catch{throw new KeyError('Could not unlock the key. Check your passphrase or remove the saved copy.')}
  this.#check(revision)
  this.#active=key
 }
 remove(){
  this.#check(++this.#revision)
  this.#write(null)
  this.#active=undefined
  this.#mode='empty'
 }
}
