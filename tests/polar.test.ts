import test from 'node:test'
import assert from 'node:assert/strict'
import {B,Ephemeris} from '../src/sim/world'
import {Flight} from '../src/sim/flight'
import {v,V,RAD} from '../src/sim/math'
import {Rig} from '../src/view/rig'
import {PolarCamera,polarTarget,poles,magneticFrame,jovianFootprints,type PolarId} from '../src/expedition/optics/polar'
import {pilotIntent,validate} from '../src/ai/planner.mjs'
import {localPilot} from '../src/ui/local-pilot'

test('magnetic camera frames share the longitude convention and resolve the four pole tilts',()=>{
 for(const id of Object.keys(poles) as PolarId[]){
  assert.ok(polarTarget(id))
  const {axis,meridian,east}=magneticFrame(id)
  for(const vec of [axis,meridian,east])assert.ok(Math.abs(vec.length()-1)<1e-14)
  assert.ok(Math.abs(axis.dot(meridian))+Math.abs(east.dot(meridian))+Math.abs(axis.dot(east))<1e-14)
  assert.ok(Math.abs(axis.angleTo(v(0,1,0))/RAD-poles[id].tilt)<1e-7)
  const camera=new PolarCamera(id)
  for(const south of [false,true]){
   camera.south=south
   const {lon,lat}=camera.pointing
   const aim=v(Math.cos(lat)*Math.cos(lon),Math.sin(lat),Math.cos(lat)*Math.sin(lon))
   assert.ok(aim.dot(axis)*(south?-1:1)>.86)
  }
 }
 assert.equal(polarTarget('io'),false)
 assert.equal(polarTarget('__proto__'),false)
})

test('the eight Galilean emissions connect to their moons and intersect an oblate UV layer',()=>{
 const e=new Ephemeris(),a=magneticFrame('jupiter').axis
 for(const t of [0,1350,6678,31875,60120]){
  e.at(t)
  let previous=0
  for(const {id,L,north,south} of jovianFootprints(e)){
   const r=e.get(id).p.clone().sub(e.get('jupiter').p)
   const {x,y,z}=e.axes('jupiter')
   const satellite=v(r.dot(x),r.dot(y),r.dot(z)).divideScalar(B.jupiter.r)
   assert.ok(L>previous&&L>5&&L<29)
   previous=L
   const plane=new V().crossVectors(a,satellite).normalize()
   for(const p of [satellite,north,south]){
    assert.ok(Math.abs(plane.dot(p))<1e-9)
    const lambda=p.angleTo(a)
    assert.ok(Math.abs(p.length()-L*Math.sin(lambda)**2)<1e-7)
    if(p===satellite)continue
    assert.ok(p.dot(a)*(p===north?1:-1)>.76)
    const base=1/Math.sqrt(1+(p.y/p.length())**2*((B.jupiter.r/B.jupiter.b)**2-1))
    assert.ok(Math.abs((p.length()-base)*B.jupiter.r-350000)<.005)
   }
  }
 }
})
test('observing before the first frame preserves the camera and time-lapse never touches flight states',()=>{
 const rig=new Rig(),f=new Flight('earth')
 assert.equal(rig.observe(f,'earth',true),false)
 assert.equal(rig.observe(f,'jupiter',true),true)
 rig.weatherTime=4026811
 rig.update(f,1/60)
 const saved=f.snapshot(),a=rig.polar!
 assert.equal(a.id,'jupiter')
 assert.equal(a.time,f.time)
 const initial=a.footprints[0]!.north.clone()
 const expected=new Ephemeris()
 expected.restore(f.e.snapshot())
 const t=6030
 expected.at(f.time+t)
 for(let i=0;i<6;i++){rig.weatherTime+=t/6;rig.update(f,.04)}
 assert.equal(a.time,expected.time)
 const future=a.footprints[0]!.north
 assert.ok(future.distanceTo(initial)>.1)
 assert.ok(future.distanceTo(jovianFootprints(expected)[0]!.north)<1e-10)
 for(let i=0;i<30;i++)rig.update(f,.02)
 assert.equal(a.time,expected.time)
 assert.deepEqual(saved,f.snapshot())
 assert.equal(a.focus,undefined)
 a.selection=0
 const eye=future.clone().setLength(4),look=eye.clone().normalize().negate()
 assert.deepEqual(a.marker(eye,v(),v(),look,.3,.3),{x:.5,y:.5})
 assert.equal(a.marker(eye.clone().negate(),v(),v(),look.clone().negate(),.3,.3),undefined)
 rig.change('chase')
 assert.equal(rig.polar,undefined)
 assert.equal(rig.observe(f,'saturn',true),true)
 f.reset('io')
 rig.update(f,.02)
 assert.equal(rig.weather,false)
 assert.equal(rig.polar,undefined)
})
test('camera commands and validation keep giant observations separate from ship routes',()=>{
 const state={primary:'earth' as const,target:'moon' as const}
 for(const [text,body] of [
  ['Show me Jupiter’s aurora','jupiter'],['Open the auroras over Saturn','saturn'],
  ['Show the Jovian auroral footprints','jupiter'],['Observe Uranus aurorae','uranus'],
  ['Watch infrared auroras on Neptune','neptune'],['Show Saturn\'s UV aurora','saturn']
 ]){
  const cmd=localPilot(text!,state)
  assert.equal(cmd.action,'explore',text)
  assert.equal(cmd.mode,'giantAurora')
  assert.equal(cmd.target,body)
  assert.deepEqual(cmd,pilotIntent({action:'orbit',target:body},text,'earth','moon'))
 }
 for(const target of ['earth','io','cygnus','constructor',null]){
  assert.throws(()=>validate({action:'explore',mode:'giantAurora',target}))
 }
 for(const [text,mode,target] of [
  ['Show the southern lights on Saturn','southernAurora','saturn'],
  ['Open Neptune’s southern aurora','southernAurora','neptune'],
  ['Show Io’s magnetic footprint','footprint','io'],
  ['Show me the auroral footprint of Callisto','footprint','callisto'],
  ['Observe Europa’s footprint on Jupiter','footprint','europa']
 ]){
  const cmd=localPilot(text!,state)
  assert.equal(cmd.action,'explore',text)
  assert.equal(cmd.mode,mode)
  assert.equal(cmd.target,target)
  assert.deepEqual(cmd,pilotIntent({action:'jump',target},text,'earth','moon'))
 }
 assert.equal(pilotIntent({action:'jump',target:'jupiter'},'Do not show the aurora on Jupiter','earth','moon').action,'answer')
 assert.throws(()=>validate({action:'explore',mode:'southernAurora',target:'earth'}))
 assert.throws(()=>validate({action:'explore',mode:'footprint',target:'moon'}))
 assert.throws(()=>validate({action:'explore',mode:'giantAurora',target:'jupiter',amount:66}))
 assert.throws(()=>validate({action:'explore',mode:'kerr',target:'jupiter'}))
 assert.equal(localPilot('Show the northern lights',state).mode,'aurora')
})
