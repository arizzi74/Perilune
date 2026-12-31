import test from 'node:test'
import assert from 'node:assert/strict'
import {shoreline,climates} from '../src/sim/climates'
import {candidates} from '../src/sim/survey'
import {relief} from '../src/sim/terrain'
import {Flight} from '../src/sim/flight'
import {B} from '../src/sim/world'
import {FLOAT_HEIGHT} from '../src/sim/ship'

test('Candidate ice caps, coastal polygons and radar contact agree over a spherical sample',()=>{
 const fractions=[] as number[]
 for(const id of candidates){
  const r=B[id].r,c=climates[id]
  let liquid=0
  for(let i=0;i<960;i++){
   const y=(i+.5)/480-1,a=i*2.39996323,k=Math.sqrt(1-y*y)
   const x=k*Math.cos(a),z=k*Math.sin(a)
   const value=shoreline(id,x,y,z)
   const h=relief(id,x*r,y*r,z*r)
   assert.ok(Number.isFinite(h)&&h>=0)
   assert.equal(h===0,value<=0,id)
   if(h===0)liquid++
  }
  assert.ok(shoreline(id,-c.sunX,0,-c.sunZ)>0,id+' has a frozen far side')
  assert.ok(liquid>0&&liquid<600,id+' must have a mix of solid and liquid')
  fractions.push(liquid)
 }
 assert.ok(Math.max(...fractions)>Math.min(...fractions)*2)
})

test('Guidance floats on a modeled ocean and extends the gear on solid ground',()=>{
 for(const id of ['proximab','kepler442b','trappiste','trappistg'] as const){
  const f=new Flight(id)
  f.navigate('land',id)
  for(let i=0;i<3500&&f.ap;i++)f.advance(.143)
  const water=id==='proximab'||id==='kepler442b'
  assert.ok(f.s.onGround&&!f.s.destroyed,id)
  assert.equal(f.d.water,water,id)
  assert.equal(f.s.gearDown,!water,id)
  assert.ok(Math.abs(f.d.height)<.02,id)
  if(water)assert.ok(Math.abs(f.d.alt-FLOAT_HEIGHT)<.02)
 }
})
