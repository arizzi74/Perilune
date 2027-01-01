import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {Sound} from '../src/ui/sound'

const param=()=>({value:0,target:0,peak:0,setTargetAtTime(value:number){this.target=value},setValueAtTime(){},
 linearRampToValueAtTime(value:number){this.peak=Math.max(this.peak,value)},exponentialRampToValueAtTime(){},cancelScheduledValues(){}})
class Node{
 gain=param();frequency=param();Q=param();pan=param()
 type=''
 output?:Node
 connect<T extends Node>(target:T){this.output=target;return target}
 disconnect(){this.output=undefined}
}
class Source extends Node{
 end=Infinity
 start(){}
 stop(at:number){this.end=at}
}

async function fixture(f:Flight){
 const sound=new Sound(),sources:Source[]=[],filters:Node[]=[],gains:Node[]=[]
 const ctx={state:'running',currentTime:0,sampleRate:24000,destination:new Node(),
  createGain(){const node=new Node();gains.push(node);return node},createStereoPanner:()=>new Node(),
  createBiquadFilter(){const node=new Node();filters.push(node);return node},
  createBufferSource(){const node=new Source();sources.push(node);return node},
  createBuffer:(_channels:number,length:number)=>({getChannelData:()=>new Float32Array(length)})}
 const prior=Object.getOwnPropertyDescriptor(globalThis,'AudioContext')
 Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:class{constructor(){return ctx}}})
 sound.enabled=true
 try{await sound.unlock()}finally{
  if(prior)Object.defineProperty(globalThis,'AudioContext',prior)
  else Reflect.deleteProperty(globalThis,'AudioContext')
 }
 const loops=sources.length,rail=filters.find(node=>node.Q.value===1.32&&node.type==='lowpass')?.output
 assert.ok(rail)
 const sample=(dt=0)=>{ctx.currentTime+=dt||.02;if(dt)f.advance(dt);sound.update(f)}
 const until=(ready:()=>boolean)=>{for(let i=0;i<1500&&!ready();i++)sample(.04);assert.ok(ready())}
 return {sound,sample,until,rail,gains,events:()=>sources.slice(loops)}
}

test('Viper clamp, stroke, release and recovery cues follow physical state and mute on pause',async()=>{
 const f=new Flight('earth','galactica'),audio=await fixture(f)
 audio.sample()
 f.launchViper();audio.sample()
 assert.equal(audio.events().length,2)
 assert.equal(audio.rail.gain.target,0)
 audio.until(()=>f.viperLaunchCountdown===0)
 assert.equal(audio.events().length,4)
 audio.sample(.1)
 assert.ok(audio.rail.gain.target>.12&&audio.rail.gain.target<.3)
 f.paused=true;audio.sample()
 assert.equal(audio.rail.gain.target,0)
 assert.equal(audio.events().length,4)
 f.paused=false;audio.sample()
 assert.ok(audio.rail.gain.target>0)
 audio.until(()=>f.viperLaunchProgress===undefined)
 assert.equal(audio.rail.gain.target,0)
 assert.equal(audio.events().length,6)
 f.returnViper();audio.sample()
 assert.equal(audio.events().length,8)
 audio.sample();audio.sample()
 assert.equal(audio.events().length,8)
 assert.ok(audio.events().every(source=>Number.isFinite(source.end)))
 assert.ok(audio.gains.every(node=>node.gain.peak<.6))
})

test('Selene gear locks and pad contact play once, while a muted or restored flight stays quiet',async()=>{
 const f=new Flight('moon','pl01'),audio=await fixture(f)
 f.startSelene();audio.sample()
 assert.equal(audio.events().length,0)
 audio.until(()=>f.s.gearDown)
 assert.equal(audio.events().length,2)
 audio.until(()=>f.s.gear>=.99)
 assert.equal(audio.events().length,3)
 audio.until(()=>f.s.onGround)
 assert.equal(audio.events().length,5)
 assert.ok(audio.gains.every(node=>node.gain.peak<.6))
 const state=f.snapshot()
 assert.ok(f.resumeSnapshot(state))
 audio.sample()
 f.paused=false;audio.sample()
 assert.equal(audio.events().length,5)
 audio.sound.enabled=false
 f.startSelene();audio.sample()
 audio.until(()=>f.s.gear>=.99)
 audio.sound.enabled=true;audio.sample()
 assert.equal(audio.events().length,5)
})
