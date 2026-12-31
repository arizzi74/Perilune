import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {v,pole,cross} from '../src/sim/math'
import {AU,B,LIGHT_YEAR,availableDestination,circular,regionOf,systems} from '../src/sim/world'
import {spaceJump,validMapJump} from '../src/sim/map-jump'
import {JUNCTION} from '../src/sim/warp'
import {coordinates} from '../src/ui/map-position'
import {landingAdvice,landingRestriction} from '../src/expedition/galaxy/advisory'
import {DiscoveryLog} from '../src/expedition/galaxy/log'
import {connect,mapSelections} from '../src/expedition/galaxy/lookup'
import {bodyKind,orbitState,systemAt} from '../src/expedition/galaxy/model'
import {nearAddress,position,toInertial} from '../src/expedition/galaxy/spatial'

test('Fresh map sessions resolve exact interstellar coordinates and reject generated body cores',()=>{
 const f=new Flight('earth'),n=v(0,1)
 for(const address of [51705241857,1,4,100000000000]){
  const system=systemAt(address),world=system.main
  const p=toInertial(system.pos).add(orbitState(world.orbit,JUNCTION).p)
  assert.ok(!availableDestination(world.id),'Test starts before this system is charted')
  const core=spaceJump('sun',p,n,f.e,JUNCTION)
  assert.equal(core.target,world.id)
  assert.ok(!validMapJump(core,f.e,JUNCTION))
  assert.ok(availableDestination(world.id))
  const u=cross(n,p).setLength(circular(B.sun,p.length()))
  assert.ok(!validMapJump({target:'earth',frame:'sun',p,u},f.e,JUNCTION),'Solar frame cannot bypass clearance')
  for(const star of system.stars){
   const center=toInertial(system.pos).add(orbitState(star.orbit,JUNCTION).p)
   const hit=spaceJump('sun',center,n,f.e,JUNCTION)
   assert.equal(hit.target,star.id)
   assert.ok(!validMapJump(hit,f.e,JUNCTION))
  }
 }
 const far=position(1).add(v(1))
 assert.equal(nearAddress(far,800*AU/LIGHT_YEAR),undefined)
})

test('Map edits survive repeated trips through binary, single, stellar and planetary reference frames',()=>{
 const f=new Flight('earth'),fuel=f.s.prop,n=v(0,1)
 for(const id of ['mw51705241857w3','mw4w3','mw1b','mw1r1','mw51705241857w3'] as const){
  const {system,body}=connect(id)!
  const time=f.time+JUNCTION,center=orbitState(body.orbit,time).p
  const p=v(.6,0,-.8).setLength(body.radius*1.6+1e6)
  const sky=toInertial(system.pos).add(center).add(p)
  const {ly,ra,dec}=coordinates(sky)
  const edited=pole(ra,dec).multiplyScalar(ly*LIGHT_YEAR)
  const remote=spaceJump('sun',edited,n,f.e,time)
  assert.equal(remote.target,id)
  assert.ok(validMapJump(remote,f.e,time),id+' valid stellar point')
  const tolerance=2*Number.EPSILON*sky.length()
  assert.ok(remote.p.clone().add(center).add(systems[system.region].offset).distanceTo(edited)<=tolerance)
  const local=spaceJump(id,p,n,f.e,time)
  assert.equal(local.target,id)
  assert.deepEqual(local.p,p)
  const bary=spaceJump(system.stars[0].id,center.clone().add(p),n,f.e,time,true)
  assert.equal(bary.target,id)
  assert.ok(bary.p.distanceTo(p)<.001)
  assert.ok(validMapJump(bary,f.e,time))
  const target=f.s.primary==='earth'?remote:bary
  const message=f.navigate('warp',id,undefined,undefined,target)
  assert.ok(f.jump,message)
  const expected=target.p.clone()
  target.p.negate()
  for(let i=0;i<3;i++)f.advance(.5)
  f.advance(JUNCTION-1.5)
  assert.equal(f.s.primary,id)
  assert.deepEqual(f.s.p,expected)
  for(let i=0;i<20&&f.jump;i++)f.advance(.15)
  assert.equal(regionOf(f.s.primary),system.region)
  assert.equal(f.s.destroyed,'')
  assert.equal(f.s.prop,fuel)
  assert.ok(!f.jump&&!f.ap)
 }
 f.navigate('warp','earth')
 for(let i=0;i<28&&f.jump;i++)f.advance(.15)
 assert.equal(f.s.primary,'earth')
 assert.equal(f.s.prop,fuel)
})

test('Flight-map discovery search restores bookmarks, distinguishes both B labels and leaves catalog digits alone',()=>{
 const original=globalThis.localStorage
 const data=new Map<string,string>()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>data.get(k),setItem:(k:string,v:string)=>data.set(k,v)}})
 try{
  const log=new DiscoveryLog()
  log.toggle('mw51705241857w3');log.visit('mw1b',false)
  const fresh=new DiscoveryLog(),pool=[...fresh.list('saved'),...fresh.list('visited')]
  const pick=(query:string)=>mapSelections(query,pool)[0]
  assert.equal(pick('Finisio d').point.body.id,'mw51705241857w3')
  assert.ok(pick('Finisio').whole)
  assert.equal(pick('MW 1 B').point.body.id,'mw1b')
  assert.equal(pick('MW 1 b').point.body.id,'mw1r1')
  assert.equal(pick('MW-00-000-000-001 B').point.body.id,'mw1b')
  assert.ok(pick('MW 1').whole)
  assert.equal(pick('mw201a').point.body.id,'mw201a')
  assert.equal(pick('https://example.test/space/?galaxy=mw1r2').point.body.id,'mw1r2')
  for(const q of ['MW 1 h','MW 201 B','MW 100000000001','3','3C 273','67P'])assert.equal(pick(q),undefined)
 }finally{
  if(original===undefined)Reflect.deleteProperty(globalThis,'localStorage')
  else Object.defineProperty(globalThis,'localStorage',{configurable:true,value:original})
 }
})

test('Generated landing actions account for vehicle capability and separate one-way trips from failures',()=>{
 for(const id of ['pl01','starship','eagle','dragon','galactica','nuclear'] as const){
  const f=new Flight('moon',id)
  assert.equal(!landingRestriction(f,true),id==='pl01'||id==='starship',id)
  assert.equal(!landingRestriction(f,false),['pl01','starship','eagle'].includes(id),id)
 }
 const status=(error='',advisory='')=>landingAdvice({error,advisory})[1]
 assert.equal(status(),'ready')
 assert.equal(status('Insufficient propellant for landing.'),'blocked')
 assert.equal(status('','Arrival leaves too little fuel to land.'),'blocked')
 assert.equal(status('','Landing leaves too little fuel to launch.'),'caution')
 assert.equal(status('Forecast horizon reached.'),'caution')
 assert.equal(landingAdvice(null)[1],'caution')
 assert.match(landingAdvice({error:'',advisory:'Starship offloads 800 t before descent.'})[0],/offloads/)
})

test('A temperate irradiation prospect with a low model temperature is labeled as cold',()=>{
 const p=systemAt(51705241857).main
 assert.ok(p.habitable&&p.temperature<273.15)
 assert.equal(bodyKind(p),'Cold rocky world')
})
