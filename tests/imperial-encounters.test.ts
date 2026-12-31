import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Flight} from '../src/sim/flight'
import {duneVehicles} from '../src/sim/vehicles'
import {worldOf} from '../src/imperium/orbits'
import {stagePort} from '../src/imperium/approach'
import {ImperiumSite} from '../src/view/imperium'
import {liftClearance} from '../src/view/imperium/sky-haul'
import {courtClearance} from '../src/view/imperium/procession'

test('A high wall beyond the far edge of the pad cannot trigger a late climb on a straight final',()=>{
 for(const vehicle of duneVehicles){
  const f=new Flight()
  stagePort(f,'giedi',vehicle)
  const p=f.port!
  p.heightAt=(x,z)=>z< -124?1100:-Infinity
  p.guide()
  let bottom=Infinity
  for(let i=0;i<360&&!p.landed;i++){
   f.advance(.22)
   if(p.range<700){
    bottom=Math.min(bottom,p.p.y)
    assert.ok(p.p.y-bottom<1.6,vehicle+' climbed at '+p.range)
   }
  }
  assert.ok(p.landed&&p.range<.8)
 }
})
test('Starting a thumper requires a landed Arrakis ship. A pulse keeps the original site and ignores pause time',()=>{
 const f=new Flight()
 for(const id of ['ix','arrakis'] as const){
  stagePort(f,id,'ornithopter','day','ruins')
  const p=f.port!
  assert.equal(p.startThumper(),false)
  p.guide()
  for(let n=0;n<320&&!p.landed;n++)f.advance(.25)
  assert.ok(p.landed)
  assert.equal(p.startThumper(),id==='arrakis')
  if(id!=='arrakis')continue
  assert.equal(p.thumperAge,0)
  assert.equal(p.startThumper(),false)
  f.paused=true;f.advance(.25)
  assert.equal(p.thumperAge,0)
  f.paused=false
  for(let n=0;n<48;n++)f.advance(.25)
  assert.equal(p.thumperAge,12)
  assert.equal(p.thumperSite,'ruins')
  p.transfer('palace')
  assert.equal(p.thumperSite,'ruins')
  for(let n=0;n<50;n++)f.advance(.25)
  assert.equal(p.thumperAge,-1)
 }
})
test('Airborne heavy loads stay within surveyed envelopes and outside the approach centreline',()=>{
 for(const [id,name,envelope] of [['arrakis','Harvester aerostat',liftClearance],['kaitain','Court vessel',courtClearance]] as const){
  const s=new ImperiumSite(worldOf(id)),ship=s.group.getObjectByName(name)!
  const eye=new T.Vector3(),v=new T.Vector3()
  let sampled=0
  try{
   assert.ok(ship)
   for(let i=0;i<49;i++){
    s.update(i*7.33,eye,false)
    ship.updateMatrixWorld(true)
    ship.traverse(node=>{
     if(!(node instanceof T.Mesh))return
     const points=node.geometry.attributes.position
     for(let j=0;j<points.count;j+=21){
      v.fromBufferAttribute(points,j).applyMatrix4(node.matrixWorld)
      assert.ok(v.y<envelope(v.x,v.z),name+' exceeds envelope at '+v.toArray().map(x=>x.toFixed(1)))
      assert.ok(Math.abs(v.x)>220&&v.y>s.ground(v.x,v.z)+115)
      sampled++
     }
    })
   }
   assert.ok(sampled>3000)
  }finally{s.dispose()}
 }
})
