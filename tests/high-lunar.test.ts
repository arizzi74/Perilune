import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {linerFrame} from '../src/sim/heighliner'
import {lunarDepartureCeiling} from '../src/sim/lunar'
import {cross,tangent,v} from '../src/sim/math'
import {elements} from '../src/sim/orbit'
import {instruments} from '../src/sim/telemetry'
import {B,circular} from '../src/sim/world'

function finish(f:Flight,check:()=>void){
 assert.ok(f.ap,f.events[0]?.text)
 for(let i=0;i<3200&&f.ap;i++){
  f.advance(.143)
  check()
 }
 assert.equal(f.s.destroyed,'')
 assert.ok(!f.ap&&f.events[0].kind!=='warn',f.guidance?.label||f.events[0]?.text)
}

function inclinedEarthOrbit(height:number,dv:number){
 const f=new Flight('earth','pl01'),{s}=f
 f.e.at(7*86400)
 const r=B.earth.r+height,n=tangent(v(1),B.earth.pole)
 const along=cross(B.earth.pole,n).applyAxisAngle(n,.94)
 s.place('earth',n.multiplyScalar(r),along.multiplyScalar(circular(B.earth,r)))
 s.prop=s.dryMass*Math.expm1(dv/s.exhaust)
 f.d=instruments(s,f.e)
 return f
}

test('A PL-01 leaves the Earth Heighliner for lunar orbit without lowering to a parking orbit',()=>{
 const f=new Flight('arrakis','pl01')
 f.route({target:'earth',mode:'orbit',km:420,propulsion:'heighliner',refuel:true})
 let refuelled=false
 finish(f,()=>{if(f.tender)refuelled=true})
 assert.ok(refuelled&&f.s.primary==='earth'&&f.d.alt>41000e3)
 const short=Flight.branch(f.snapshot())
 short.s.prop=short.s.dryMass*Math.expm1(2201/short.s.exhaust)
 assert.match(short.navigate('transfer','moon',100),/Δv.*capture/)
 assert.ok(!short.ap&&short.time===f.time)
 const {s,time}=f,before=s.deltaV
 f.navigate('transfer','moon',100)
 assert.ok(f.guidance?.transfer)
 finish(f,()=>{
  assert.ok(!f.jump&&!f.tender)
  if(s.primary==='earth')assert.ok(f.d.alt>40000e3)
 })
 assert.equal(f.s,s)
 assert.equal(f.s.primary,'moon')
 assert.ok(Math.abs(f.d.alt-100000)<200)
 assert.ok(s.deltaV>5000&&before-s.deltaV>1500)
 assert.ok(f.time>time+3*86400)
})

test('A costly plane change in polar orbit can wait for the Moon to cross the orbital plane',()=>{
 const f=new Flight('earth','pl01'),{s}=f
 f.e.at(10*86400)
 const r=B.earth.r+4132e3,pole=B.earth.pole
 const node=tangent(linerFrame('earth',f.time).p,pole)
 s.place('earth',node.multiplyScalar(r),pole.clone().multiplyScalar(circular(B.earth,r)))
 f.d=instruments(s,f.e)
 f.navigate('transfer','moon',100)
 assert.equal(f.guidance?.transfer?.phase,'window')
 finish(f,()=>{assert.ok(!f.jump&&!f.tender)})
 assert.equal(f.s.primary,'moon')
 assert.ok(Math.abs(f.d.alt-100000)<200)
})

test('The flight computer can inject directly from an inclined 55,000 km orbit with less than 4.4 km/s',()=>{
 const f=inclinedEarthOrbit(55000e3,3950)
 const before=f.s.deltaV
 f.route({target:'moon',mode:'orbit',km:100,propulsion:'conventional'})
 assert.ok(f.guidance?.transfer)
 finish(f,()=>{assert.ok(!f.jump&&!f.tender)})
 assert.equal(f.s.primary,'moon')
 assert.ok(Math.abs(f.d.alt-100000)<200)
 assert.ok(elements(B.moon,f.s.p,f.s.u).e<.005)
 assert.ok(f.s.deltaV>0&&f.s.deltaV<before-1400)
})

test('The planner refuses unsafe departures before touching the parking orbit or fuel',()=>{
 for(const [alt,dv,eccentric,msg] of [
  [lunarDepartureCeiling+200e3,6000,false,/circular Earth orbit/],
  [24000e3,6000,true,/circular Earth orbit/],
  [55000e3,1500,false,/Δv/],
  [420e3,4100,false,/4\.4 km\/s/],
 ] as const){
  const f=inclinedEarthOrbit(alt,dv)
  if(eccentric){f.s.u.multiplyScalar(1.05);f.d=instruments(f.s,f.e)}
  const seed=f.snapshot()
  assert.match(f.navigate('transfer','moon',100),msg)
  assert.ok(!f.ap)
  assert.deepEqual(f.snapshot(),seed)
 }
})
