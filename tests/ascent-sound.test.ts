import assert from 'node:assert/strict'
import test from 'node:test'
import type {LaunchCamera} from '../src/expedition/ascent/camera'
import {AscentRun} from '../src/expedition/ascent/mission'
import {superHeavy} from '../src/expedition/ascent/physics'
import {LaunchAudio} from '../src/expedition/ascent/sounds'
import {v} from '../src/sim/math'
import {Sound} from '../src/ui/sound'

const param=()=>({value:0,setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}})
class Node{
 gain=param()
 frequency=param()
 Q=param()
 disconnected=false
 connect<T>(node:T){return node}
 disconnect(){this.disconnected=true}
}
class Source extends Node{
 stopAt=Infinity
 onended?:()=>void
 start(){}
 stop(time:number){this.stopAt=time}
}

function fixture(){
 const run=new AscentRun(),s=run.state
 const sources:Source[]=[],gains:Node[]=[],powers:number[]=[]
 let fades=0
 const source=()=>{const node=new Source();sources.push(node);return node}
 const ctx={state:'running',currentTime:0,sampleRate:24000,createOscillator:source,createBufferSource:source,
  createGain(){const node=new Node();gains.push(node);return node},createBiquadFilter:()=>new Node(),
  createBuffer:(_channels:number,length:number)=>({getChannelData:()=>new Float32Array(length)})}
 const sound=new Sound()
 sound.enabled=true
 sound.ctx=ctx as unknown as AudioContext
 sound.master=new Node() as unknown as GainNode
 sound.previewEngine=(kind,power)=>{assert.equal(kind,'starship');powers.push(power)}
 sound.fadeCabin=()=>{fades++}
 const rig={lens:'down',origin:s.booster.p.clone(),camera:{position:v()}} as unknown as LaunchCamera
 const audio=new LaunchAudio(sound)
 const frame=(time:number)=>{ctx.currentTime+=.1;s.time=time;audio.frame(run,rig,.1)}
 return {run,s,rig,ctx,sound,audio,sources,gains,powers,frame,fades:()=>fades}
}

test('Launch countdown needs an armed audio context and pause retires an active cue',()=>{
 const f=fixture(),ctx=f.sound.ctx
 f.frame(-10)
 f.run.start();f.sound.enabled=false;f.frame(-9.9)
 f.sound.enabled=true;f.sound.ctx=undefined;f.frame(-9)
 assert.deepEqual(f.powers,[])
 assert.equal(f.sources.length,0)
 f.sound.ctx=ctx;f.frame(-8.9)
 assert.equal(f.sources.length,0)
 f.frame(-8);f.frame(-7.9)
 assert.equal(f.sources.length,1)
 f.run.paused=true;f.frame(-7.9)
 assert.equal(f.fades(),1)
 assert.equal(f.sources[0].stopAt,f.ctx.currentTime+.05)
 f.sources[0].onended?.()
 assert.ok(f.sources[0].disconnected&&f.gains.every(node=>node.disconnected))
 f.run.paused=false;f.frame(-7.8)
 assert.equal(f.sources.length,1)
 f.audio.dispose();f.frame(-7)
 assert.equal(f.sources.length,1)
 assert.equal(f.fades(),2)
})

test('The pad hears older engine power, while a ship camera hears current thrust',()=>{
 const {run,s,rig,powers,frame}=fixture()
 rig.lens='tower'
 rig.camera.position.copy(s.up).multiplyScalar(-superHeavy.length/2).addScaledVector(s.east,343)
 run.start();frame(-3)
 s.booster.throttle=1;frame(-2)
 assert.ok(powers[1]<1e-8)
 frame(-1.5);frame(-1)
 assert.ok(powers[2]>.01&&powers[3]>powers[2])
 rig.lens='down';frame(-.9)
 assert.ok(powers[4]>powers[3])
})

test('Pressure bursts fade with dynamic pressure and separation cues fire once per run',()=>{
 const {run,s,rig,sources,powers,frame,audio}=fixture()
 run.start();s.stage='booster';s.mach=1.02;s.dynamicPressure=25000;frame(52)
 assert.equal(sources.length,2)
 s.dynamicPressure=0;frame(60);frame(60.1)
 assert.equal(sources.length,2)
 s.stage='upper';s.separated=true;s.throttle=.6;s.booster.throttle=0;frame(142)
 assert.equal(sources.length,5)
 rig.lens='interstage';frame(142.1)
 assert.equal(sources.length,5)
 assert.equal(powers.at(-1),0)
 audio.dispose()
})
