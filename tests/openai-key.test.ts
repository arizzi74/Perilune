import {test} from 'node:test'
import assert from 'node:assert/strict'
import {KeyError,OpenAIKey} from '../src/ui/openai-key.ts'

const key='sk-local-fixture-invented',pass='ginger ice and plum'
class Device{
 data=new Map<string,string>()
 full=false
 getItem(id:string){return this.data.get(id)??null}
 setItem(id:string,value:string){
  if(this.full)throw Error('Storage disabled')
  this.data.set(id,value)
 }
 removeItem(id:string){
  if(this.full)throw Error('Storage disabled')
  this.data.delete(id)
 }
}

test('A tab-only key touches no storage. A saved key is scoped to the app path.',async()=>{
 const device=new Device(),slot=new OpenAIKey('/space/',device)
 await slot.save(key,false)
 assert.ok(slot.key()===key&&slot.configured&&slot.mode==='memory')
 assert.equal(device.data.size,0)
 assert.equal(JSON.stringify(slot).includes(key),false)
 assert.equal(new OpenAIKey('/space/',device).configured,false)
 await slot.save(key,true)
 assert.equal(device.data.size,1)
 assert.equal(new OpenAIKey('/other/',device).configured,false)
 const next=new OpenAIKey('/space/',device)
 assert.ok(next.key()===key&&next.configured)
 await next.save(key,false)
 assert.equal(device.data.size,0)
 assert.ok(slot.refresh())
 assert.ok(!slot.key()&&!slot.configured)
 next.remove()
 assert.equal(next.configured,false)
})

test('Encryption saves a versioned per-save envelope. Only a correct passphrase unlocks it.',async()=>{
 const device=new Device(),slot=new OpenAIKey('/space/',device)
 await slot.save(key,true,pass)
 const raw=device.getItem(slot.name)!
 assert.ok(!raw.includes(key)&&!raw.includes(pass))
 const first=JSON.parse(raw)
 assert.equal(first.rounds,600000)
 assert.equal(first.alg,'AES-256-GCM')
 assert.equal(first.kdf,'PBKDF2-SHA256')
 assert.equal(atob(first.salt).length,16)
 assert.equal(atob(first.iv).length,12)
 const next=new OpenAIKey('/space/',device)
 assert.ok(next.configured&&!next.key())
 await assert.rejects(next.unlock('other test phrase'),KeyError)
 assert.ok(!next.key()&&next.configured&&device.getItem(slot.name)===raw)
 await next.unlock(pass)
 assert.ok(next.key()===key)
 next.lock()
 assert.ok(!next.key())
 await slot.save(key,true,pass)
 const replaced=JSON.parse(device.getItem(slot.name)!)
 for(const field of ['salt','iv','data'])assert.ok(first[field]!==replaced[field])
 assert.equal(next.refresh(),true)
 assert.equal(next.mode,'protected')
 next.remove()
 assert.ok(slot.refresh()&&!slot.key()&&!slot.configured)
})

test('Closing the form or deleting a record in another tab invalidates pending writes and unlocks',async()=>{
 const device=new Device(),slot=new OpenAIKey('/space/',device)
 const first=slot.save(key,true,pass)
 slot.cancel()
 await assert.rejects(first,KeyError)
 assert.ok(!slot.key()&&!slot.configured&&!device.data.size)
 await slot.save(key,true,pass)
 const next=new OpenAIKey('/space/',device)
 const pending=next.unlock(pass)
 slot.remove()
 await assert.rejects(pending,KeyError)
 assert.ok(!next.key())
 next.refresh()
 assert.equal(next.configured,false)
})

test('Bad input, damaged records and storage errors are handled without overwriting existing keys',async()=>{
 const device=new Device(),slot=new OpenAIKey('/space/',device)
 await assert.rejects(slot.save('invalid',true),KeyError)
 await assert.rejects(slot.save(key,true,'short'),KeyError)
 assert.equal(device.data.size,0)
 await slot.save(key,true)
 device.full=true
 await assert.rejects(slot.save('sk-local-another-fixture',true),KeyError)
 assert.throws(()=>slot.remove(),KeyError)
 assert.ok(slot.key()===key&&slot.configured)
 device.full=false
 device.setItem(slot.name,'bad data')
 assert.ok(slot.refresh()&&!slot.key()&&slot.mode==='damaged')
 slot.remove()
 assert.equal(device.data.size,0)
 const blocked=new OpenAIKey('/space/',{...device,getItem(){throw Error()},removeItem(){throw Error()},setItem(){throw Error()}})
 assert.equal(blocked.persistent,false)
 await assert.rejects(blocked.save(key,true),KeyError)
 await blocked.save(key,false)
 assert.ok(blocked.key()===key)
})
