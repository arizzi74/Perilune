import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {JUNCTION} from '../src/sim/warp'
import {B,circular,Ephemeris} from '../src/sim/world'
import {cross,v,RAD} from '../src/sim/math'
import {validMapJump} from '../src/sim/map-jump'
import {vehicleIds} from '../src/sim/vehicles'
import {isScenicPass,magneticLatitude,scenicPass,magneticAxis} from '../src/expedition/optics/routes'
import {explorationIntent} from '../src/shared/exploration.mjs'

test('Seasonal aurora and sunlit pole select opposite viable hemispheres at both solstices and equinoxes',()=>{
 const visited=new Set<number>()
 // Sweep hour angle and declination independently. This tests each
 // geometry without integrating a year for every sampled longitude.
 for(const dec of [-23.44,0,23.44])for(const hours of [0,5,11,19]){
  const e=new Ephemeris()
  e.at(hours*3600)
  e.sunDir=()=>v(Math.cos(dec*RAD),Math.sin(dec*RAD),0)
  const n=scenicPass(e,'aurora'),p=scenicPass(e,'polar'),sun=e.sunDir('earth')
  const field=magneticAxis(e,JUNCTION)
  const arrival=new Ephemeris()
  arrival.at(e.time+JUNCTION)
  assert.ok(field.distanceTo(magneticAxis(arrival))<1e-8)
  const angle=magneticLatitude(arrival,n.p.clone().normalize())
  visited.add(Math.sign(angle))
  assert.ok(Math.abs(Math.abs(angle)-59.8)<.001)
  assert.ok(n.p.clone().normalize().dot(sun)<-.49)
  assert.ok(p.p.clone().normalize().dot(sun)>.28)
  assert.ok(magneticLatitude(arrival,p.p.clone().normalize())*angle<0)
  for(const a of [n,p,scenicPass(e,'sunrise')]){
   for(const ship of vehicleIds)assert.ok(validMapJump(a,e,e.time+JUNCTION,ship),ship)
   const r=a.p.length()
   assert.ok(Math.abs(r-B.earth.r-420000)<.00001)
   assert.ok(Math.abs(a.u.length()-circular(B.earth,r))<1e-7)
   assert.ok(Math.abs(a.p.dot(a.u))<.001)
  }
 }
 assert.equal(visited.size,2)
})
test('Orbital dawn is a prograde physical trajectory with rising light and no automatic burns',()=>{
 const f=new Flight('io')
 const pass=scenicPass(f.e,'sunrise')
 assert.ok(cross(pass.p,pass.u).dot(B.earth.pole)>0)
 f.s.prop*=.781
 const fuel=f.s.prop
 f.navigate('warp','earth',undefined,undefined,pass)
 assert.ok(f.jump)
 for(let t=0;t<45;t++)f.advance(.1)
 assert.equal(f.s.primary,'earth')
 assert.equal(f.s.prop,fuel)
 assert.ok(f.d.n.dot(f.e.sunDir('earth'))<-.348)
 assert.equal(f.ap,false)
 for(let t=0;t<300;t++)f.advance(.1)
 assert.ok(f.d.n.dot(f.e.sunDir('earth'))>-.33)
 assert.equal(f.s.prop,fuel)
})
test('Pass selector only accepts known names and never interprets a question as jump approval',()=>{
 for(const a of ['polar','aurora','sunrise'])assert.ok(isScenicPass(a))
 for(const a of ['__proto__','toString','polar;','!',''])assert.equal(isScenicPass(a),false)
 for(const q of ['Should we jump to the aurora?','Do not jump to the aurora','Show the aurora then land'])assert.equal(explorationIntent(q),undefined)
})
