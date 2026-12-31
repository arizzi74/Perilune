import assert from 'node:assert/strict'
import {test} from 'node:test'
import {ShaderImport,Unavailable} from '../src/webgpu/shader-import'

function timeline(){
 let now=0
 const pending:Promise<void>[]=[]
 const timers:{at:number,resolve:()=>void}[]=[]
 const delays:number[]=[]
 return {
  clock:{now:()=>now,delay:(ms:number)=>new Promise<void>(resolve=>{
   delays.push(ms)
   timers.push({at:now+ms,resolve})
  })},
  delays,
  track:(work:Promise<void>)=>pending.push(work),
  wait:()=>Promise.all(pending.splice(0)),
  tick:(ms:number)=>{
   now+=ms
   while(timers.length&&timers[0].at<=now)timers.shift()!.resolve()
  }
 }
}

test('a failed shader import can recover without invalidating another scene',async()=>{
 const time=timeline(),fetches:boolean[]=[]
 const earth={id:'earth'},jupiter={id:'jupiter'}
 const retrying=new ShaderImport('earth-air',async retry=>{
  fetches.push(retry)
  if(!retry)throw new TypeError('Loading this module failed')
  return earth
 },time.clock)
 const other=new ShaderImport('giant',async()=>jupiter,time.clock)
 assert.equal(retrying.read(time.track),null)
 assert.equal(retrying.read(time.track),null)
 assert.equal(other.read(time.track),null)
 await time.wait()
 assert.deepEqual(fetches,[false])
 assert.equal(other.read(time.track),jupiter)

 assert.equal(retrying.read(time.track),null)
 assert.equal(retrying.read(time.track),null)
 assert.deepEqual(time.delays,[250])
 time.tick(249)
 assert.equal(retrying.read(time.track),null)
 assert.deepEqual(fetches,[false])
 time.tick(1)
 await time.wait()
 assert.deepEqual(fetches,[false])
 assert.equal(retrying.read(time.track),null)
 await time.wait()
 assert.deepEqual(fetches,[false,true])
 assert.equal(retrying.read(time.track),earth)
 assert.equal(other.read(time.track),jupiter)
})

test('repeat shader import failures use bounded backoff and report scene unavailability',async()=>{
 const time=timeline(),fetches:boolean[]=[]
 const reason=new TypeError('Loading this module failed')
 const source=new ShaderImport('earth-air',async retry=>{fetches.push(retry);throw reason},time.clock)
 assert.equal(source.read(time.track),null)
 await time.wait()
 for(const delay of [250,1000]){
  assert.equal(source.read(time.track),null)
  time.tick(delay)
  await time.wait()
  assert.equal(source.read(time.track),null)
  await time.wait()
 }
 assert.deepEqual(time.delays,[250,1000])
 assert.deepEqual(fetches,[false,true,true])
 assert.throws(()=>source.read(time.track),error=>error instanceof Unavailable&&error.cause===reason)
 time.tick(10000)
 assert.throws(()=>source.read(time.track),Unavailable)
 assert.deepEqual(fetches,[false,true,true])
})
