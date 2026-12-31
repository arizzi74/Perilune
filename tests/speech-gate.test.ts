import test from 'node:test'
import assert from 'node:assert/strict'
import {SpeechGate} from '../src/ui/speech-gate'
function mic(){
 let starts=0,ends=0,frames=0
 const gate=new SpeechGate(()=>starts++,()=>frames++,()=>ends++)
 const push=(n:number,sound=0)=>{
  const audio=new Int16Array(960).map((_,i)=>i%2?sound:-sound)
  while(n-->0)gate.push(audio.buffer)
 }
 return {gate,push,get stats(){return [starts,ends,frames]}}
}
test('Silence stays local, short transients are ignored and the initial phoneme is retained',()=>{
 const m=mic()
 m.push(1000,30);m.push(1,2700);m.push(20)
 assert.deepEqual(m.stats,[0,0,0])
 m.push(4,2400);m.push(10);m.push(6,700);m.push(18)
 assert.deepEqual(m.stats,[1,1,44])
 m.push(100,3000)
 assert.deepEqual(m.stats,[1,1,44])
 m.gate.resume();m.push(7,3500);m.push(40)
 assert.deepEqual(m.stats,[2,2,69])
})
test('Continuous sound cannot overrun the server audio limit',()=>{
 const m=mic()
 m.push(5000,3500)
 assert.deepEqual(m.stats,[1,1,464])
})
test('A steady noise source must fall quiet before another turn can be sent',()=>{
 const m=mic()
 m.push(1000,1240)
 m.gate.resume()
 m.push(3000,1240)
 assert.deepEqual(m.stats,[1,1,464])
 m.push(5)
 m.push(5,2800)
 assert.deepEqual(m.stats,[1,1,464])
 m.push(18)
 m.push(6,1400)
 m.push(18)
 assert.deepEqual(m.stats,[2,2,494])
})
