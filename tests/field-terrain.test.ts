import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Flight} from '../src/sim/flight'
import {orient,v} from '../src/sim/math'
import {instruments} from '../src/sim/telemetry'
import {heightAt,terrainHeightAllowance} from '../src/sim/terrain'
import {B,radius,type Key} from '../src/sim/world'

const highTerrain=[
 ['dimorphos',[-.5636265343,-.2808333333,.7768254429]],
 ['didymos',[-.1136421951,.3458333333,-.9313886176]],
 ['itokawa',[-.8058846124,.2591666667,-.5323369519]],
 ['ryugu',[.9152462285,.0875,-.3932786433]],
 ['apophis',[-.7830953612,-.2025,.5880096982]],
 ['bennu',[.9956997053,.0741666667,-.0555103812]],
 ['eros',[.2827995222,-.7775,.56171005]],
 ['amalthea',[-.8754274679,.4208333333,-.2377520851]],
] as const satisfies readonly [Key,readonly [number,number,number]][]

test('The terrain allowance covers peaks above the nominal field margin on irregular bodies',()=>{
 const {e}=new Flight()
 for(const [id,direction] of highTerrain){
  const normal=v(...direction).normalize(),b=B[id],axes=e.axes(id)
  const peak=heightAt(id,normal,radius(b,normal),axes)
  assert.ok(peak>.04*b.r,`${id} should exercise relief above the normal margin`)
  assert.ok(terrainHeightAllowance(id)>=peak,`${id} allowance is below its terrain`)
 }
})

test('Maximum manual field stays above high terrain even when an approach changes frames',()=>{
 for(const [id,direction] of highTerrain){
  const f=new Flight('earth','asterion'),{e,s}=f,b=B[id],normal=v(...direction).normalize()
  const start=Math.max(b.r,b.b)+terrainHeightAllowance(id)+s.spec.gearHeight+Math.min(.04*b.r,1000)+180
  s.place(id,normal.clone().multiplyScalar(start),v(),orient(normal.clone().negate(),v(0,1)))
  s.control='hold'
  f.d=instruments(s,e)
  f.setDrive(8);f.setThrottle(1)
  let approach=0
  for(let i=0;i<100&&s.throttle;i++){
   f.advance(.033)
   const offset=s.relative(e,id).negate(),distance=offset.length(),n=offset.normalize()
   const base=radius(b,n),ground=heightAt(id,n,base,e.axes(id),e.time)
   assert.equal(s.destroyed,'',`${id} should survive maximum field approach`)
   assert.ok(distance>=base+ground+s.spec.gearHeight,`${id} field path entered its terrain`)
   approach=Math.max(approach,start-distance)
  }
  assert.ok(approach>60,`${id} should move towards the terrain`)
 }
})

test('Manual field preserves a safe grazing pass of a moving moon',()=>{
 const [id,direction]=highTerrain[0],b=B[id],dt=1/120
 const outward=v(...direction).normalize(),tangent=v(0,1).cross(outward).normalize()
 const inward=outward.clone().negate()
 const headings=[['ballistic',inward],['inward field',inward],
  ['backward field',inward.clone().addScaledVector(tangent,-2).normalize()]] as const
 for(const [name,heading] of headings){
  const f=new Flight('earth','asterion'),{e,s}=f
  const axes=e.axes(id),moon=e.get(id),sun=e.get('sun')
  const base=radius(b,outward),ground=heightAt(id,outward,base,axes)
  const initialOffset=outward.clone().multiplyScalar(base+ground+s.spec.gearHeight+.32).addScaledVector(tangent,-255)
  s.place('sun',moon.p.clone().sub(sun.p).add(initialOffset),
   moon.v.clone().sub(sun.v).addScaledVector(tangent,63_000),orient(heading,tangent))
  s.control='hold'
  f.d=instruments(s,e)
  if(name!=='ballistic'){f.setDrive(8);f.setThrottle(1)}
  const from=s.relative(e,id).negate()
  f.advance(dt)
  const to=s.relative(e,id).negate()
  assert.equal(s.destroyed,'')
  let clearance=Infinity
  for(let i=0;i<=128;i++){
   const offset=from.clone().lerp(to,i/128),range=offset.length(),normal=offset.normalize()
   const base=radius(b,normal),terrain=heightAt(id,normal,base,axes,dt*i/128)
   clearance=Math.min(clearance,range-base-terrain-s.spec.gearHeight)
  }
  assert.ok(clearance>=0,`${name} entered the hull clearance by ${-clearance} m`)
 }
})
