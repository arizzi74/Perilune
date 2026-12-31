import test from 'node:test'
import assert from 'node:assert/strict'
import {B,radius as surfaceRadius} from '../src/sim/world'
import {mix,RAD,smooth} from '../src/sim/math'
import {Flight} from '../src/sim/flight'
import {stageSwarm} from '../src/odyssey/stage'
import {novaAge} from '../src/odyssey/state'
import {jovianIllumination,novaAxisRatio,novaShockAt,novaShockRadius} from '../src/odyssey/nova-model'

const radius=B.jupiter.r
const observer=radius*4.12

test('a close polar pass stays outside the star until the ship crosses the local Jovian surface',()=>{
 const axes=new Flight('jupiter').e.axes('jupiter')
 const original=radius/B.jupiter.b
 for(const age of [0,2.12,3,4,4.87,12,48,1e8]){
  assert.equal(novaAxisRatio(age,observer),mix(original,1,smooth(age,2.12,4.87)))
  for(let lat=-90;lat<=90;lat+=5){
   const normal=axes.x.clone().multiplyScalar(Math.cos(lat*RAD)).addScaledVector(axes.y,Math.sin(lat*RAD))
   const base=surfaceRadius(B.jupiter,normal)
   for(const altitude of [-100,100,B.jupiter.atmos,3e6,5e6]){
    const distance=base+altitude
    const ratio=novaAxisRatio(age,distance)
    if(altitude<=B.jupiter.atmos)assert.equal(ratio,original)
    // Mirror uObserver and the shader's ellipsoid test at float precision.
    const p=normal.clone().multiplyScalar(distance/radius)
    const x=Math.fround(p.dot(axes.x)),z=Math.fround(p.dot(axes.z))
    const y=Math.fround(Math.fround(p.dot(axes.y))*Math.fround(ratio))
    assert.equal(x*x+y*y+z*z<1,altitude<0,'latitude '+lat+', altitude '+altitude)
   }
  }
 }
})

test('The acoustic and optical fronts share one moving radius',()=>{
 assert.equal(novaShockRadius(-12),1)
 assert.equal(novaShockRadius(2.8),1)
 assert.equal(novaShockAt(0,radius),0)
 for(let t=4;t<15;t+=.03125){
  const front=novaShockRadius(t)*radius
  assert.ok(front>novaShockRadius(t-.01)*radius)
  assert.ok(novaShockAt(t,front)>.99999)
  assert.equal(novaShockAt(t,front+.16*radius),0)
  assert.equal(novaShockAt(t,front-.32*radius),0)
 }
 assert.ok(novaShockAt(10.4,observer)>.99)
 assert.equal(novaShockAt(9.9,observer),0)
 assert.equal(novaShockAt(11.1,observer),0)
 assert.equal(novaShockAt(27,novaShockRadius(27)*radius),0)
})

test('The staged orbit crosses the bright shell once before it dissipates',()=>{
 const f=new Flight('earth')
 stageSwarm(f,'pl01',51)
 assert.equal(novaAge(f),-5)
 let peak=0,crossings=0,previous=0
 for(let i=0;i<500;i++){
  f.advance(.05)
  const age=novaAge(f),wave=novaShockAt(age,f.s.p.length())
  if(wave>.5&&previous<=.5)crossings++
  if(wave>peak){
   peak=wave
   if(wave>.99)assert.ok(Math.abs(age-10.4)<.1)
  }
  previous=wave
 }
 assert.equal(crossings,1)
 assert.ok(peak>.99)
 assert.equal(previous,0)
 assert.equal(f.s.primary,'jupiter')
})

test('Jovian light persists after the transient, with a bounded near field and inverse-square falloff',()=>{
 const light=(age:number,r=observer)=>jovianIllumination(age,r).strength
 assert.equal(light(0),0)
 assert.ok(light(1.7)>0&&light(1.7)<light(3.9))
 assert.ok(light(3.9)>light(40))
 assert.ok(light(40)>1)
 assert.equal(light(40),light(50_000_000))
 assert.ok(light(40,0)>light(40,observer))
 assert.ok(light(40,observer)>light(40,5.9*radius))
 assert.ok(Math.abs(light(40,100*radius)/light(40,200*radius)-4)<.02)
})

test('Reducing flashes softens both breakout and shell crossing, preserving the settled star',()=>{
 const quiet=(age:number)=>jovianIllumination(age,observer,true)
 const live=(age:number)=>jovianIllumination(age,observer)
 assert.ok(quiet(3.96).strength<live(3.96).strength)
 assert.ok(quiet(10.4).strength<live(10.4).strength)
 assert.deepEqual(quiet(36),live(36))
 for(let i=0;i<500;i++){
  const t=i*.05,{strength,color}=live(t)
  assert.ok(Number.isInteger(color)&&color>=0&&color<=0xffffff)
  assert.ok(strength>=0&&strength<4)
  assert.ok(Math.abs(strength-live(t-.001).strength)<.01)
 }
})
