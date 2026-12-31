import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B,Ephemeris,addedIds,solar,ids,integratedIds,parentOf,limits,hasAir,all,isAdded,grav} from '../src/sim/world'
import {localSolarState} from '../src/sim/solar-orbits'
import {v} from '../src/sim/math'
import {slot} from '../src/sim/warp'
import {instruments} from '../src/sim/telemetry'

test('Solar bodies have coherent parents, gravity, poles and navigable parking bands',()=>{
 const e=new Ephemeris()
 assert.equal(new Set(ids).size,ids.length)
 assert.deepEqual(ids.filter(id=>parentOf(id)==='sun'&&(!isAdded(id)||solar[id].kind==='planet')).sort(),
  ['earth','jupiter','mars','mercury','neptune','saturn','uranus','venus'])
 for(const id of addedIds){
  const b=B[id],band=limits(id)
  assert.ok(all.includes(parentOf(id) as typeof all[number]))
  assert.ok(b.mu>0&&b.r>=b.b&&b.b>0&&Math.abs(b.pole.length()-1)<1e-12,id)
  const pole=b.pole.clone().multiplyScalar(b.b+100)
  assert.ok(grav(b,pole).dot(b.pole)<0,id+' has outward polar gravity')
  assert.ok(band.min>0&&band.min*1000<=b.orbit&&b.orbit<=band.max*1000,id)
  assert.ok(band.min*1000>b.atmos&&b.r+band.max*1000<b.soi,id)
  assert.equal(hasAir(id),b.atmos>0,id)
  const {p}=slot(id,b.orbit,e,0)
  assert.equal(e.nearest(p.add(e.get(id).p),id),id)
 }
 assert.ok(B.venus.spin<0&&B.uranus.spin<0&&B.triton.spin<0)
 assert.equal(e.snapshot().states.length,integratedIds.length+1)
})

test('A high-latitude Haumea landing and relaunch clear the wide equator at different rates',()=>{
 const b=B.haumea
 // Start one descent from the parking orbit and one via a periapsis transfer.
 for(const [km,inclination,rate] of [[300,75,0],[700,90,50000]]){
  const f=new Flight('earth')
  f.navigate('warp','haumea',km,inclination)
  for(let i=0;i<50&&f.ap;i++)f.advance(.1)
  f.setRate(2000)
  const approach=f.time+.21*f.orbitPeriod
  for(let i=0;i<50&&f.time<approach;i++)f.advance(.1)
  assert.ok(f.d.n.dot(b.pole)>.9)
  for(const mode of ['land','launch'] as const){
   f.navigate(mode,'haumea')
   assert.ok(f.ap,f.events[0]?.text)
   if(rate)f.setRate(rate)
   for(let i=0;i<2400&&f.ap;i++)f.advance(.143)
   assert.ok(!f.s.destroyed&&!f.ap,f.s.destroyed||f.guidance?.label)
   assert.equal(f.s.onGround,mode==='land')
   if(mode==='land')assert.ok(f.lastContact<1&&Math.abs(f.d.n.dot(b.pole))>.9)
  }
  assert.ok(Math.abs(f.d.r-b.r-b.orbit)<25)
  assert.ok(Math.abs(f.d.vr)<.1&&Math.abs(f.d.tangential-f.d.ve)<.1)
  f.setRate(2000)
  for(let i=0;i<96;i++){
   f.advance(.1)
   assert.ok(f.d.height>b.orbit-1000)
  }
 }
})

// Withheld JPL Horizons geometric vectors at intermediate times. Entries
// are seconds after epoch, x,z,-y in km, and the same components in km/s.
// These sample the interpolation, away from the tabulated timestamps.
const checks={
 mercury:[216000,-13546235.94912699,-31171426.82509944,60979037.83628786,38.0089851516024,-6.512476933107326,4.817137538687111],
 mars:[216000,-141880593.6389227,86758807.24103414,-180807764.7189949,-18.86036099585241,-4.553953599548739,11.03738125627529],
 phobos:[216300,6394.01628698257,-5443.244091952758,4089.12333253986,1.238501396935598,.2006629097701638,-1.740851547315264],
 mimas:[216900,117694.7846493906,-24310.23376511954,-136660.0717956471,-11.08791246302376,.02284350295811548,-9.488261602803139],
 titan:[226800,-1016613.70167609,40955.16698456835,-732473.3191761986,-3.194149854836879,.5748903163745025,4.352452826652733],
 iapetus:[226800,1447512.349426398,-864171.5258470029,3108726.240907012,2.891493945442625,-.2915420650086037,-1.531830821324403],
 nereid:[226800,-2273915.35825654,53213.89945826638,-387855.4152613899,.9417684486693083,-.8438165842773223,1.75625762055562],
 triton:[219600,-290155.8932468858,-11570.65569732222,203795.4348126601,-1.000055525204794,4.104946703535105,-1.191738295521627],
 bennu:[216000,59363055.43754925,-89725876.32863511,158356978.728194,21.8299341250583,5.364406892305356,-9.65355756623593],
 vesta:[216000,298197816.0165196,50756514.06938595,-225286960.1274774,-9.996796101148856,6.705505089935951,-13.53156816711659],
 dimorphos:[216600,-.8593459129333496,.1314870323985815,-.7699067145586014,.0001185104900081058,.00004910270839886266,-.0001239199740723507]
}
test('Off-grid predictions follow Horizons for six planetary moons, two planets and three asteroids or companions',()=>{
 const e=new Ephemeris()
 for(const id of Object.keys(checks) as (keyof typeof checks)[]){
  const [t,...vector]=checks[id],state=e.relative(id,solar[id].parent,t)
  const dr=state.p.distanceTo(v().fromArray(vector).multiplyScalar(1000))
  const dv=state.v.distanceTo(v().fromArray(vector,3).multiplyScalar(1000))
  assert.ok(dr<(id==='dimorphos'?.02:20),id+' position error '+dr+' m')
  assert.ok(dv<(id==='dimorphos'?.00002:.02),id+' velocity error '+dv+' m/s')
 }
})
test('The orbit continuation starts with the final sample and remains finite beyond it',()=>{
 const t=36*86400
 for(const id of addedIds){
  const a=localSolarState(id,t),b=localSolarState(id,t+.01),later=localSolarState(id,t+365*86400)
  assert.ok(a.p.clone().addScaledVector(a.v,.01).distanceTo(b.p)<.02,id)
  assert.ok(Number.isFinite(later.p.length()+later.v.length()),id)
  assert.ok(later.p.length()>B[solar[id].parent].r+B[id].r,id)
 }
 const r=localSolarState('charon',t+10*86400).p.length()
 assert.ok(r>19500e3&&r<19700e3)
})
test('Powered landings and launches scale from Mercury to the Didymos binary',()=>{
 for(const id of ['mercury','phobos','enceladus','titania','charon','vesta','haumea','bennu','dimorphos'] as const){
  const f=new Flight(id)
  for(const mode of ['land','launch'] as const){
   f.navigate(mode,id)
   assert.ok(f.ap,id+' '+f.events[0]?.text)
   for(let i=0;i<1300&&f.ap;i++)f.advance(.143)
   assert.ok(!f.s.destroyed&&!f.ap,id+' '+(f.s.destroyed||f.guidance?.label))
   assert.equal(f.s.primary,id)
   assert.equal(f.s.onGround,mode==='land',id)
   if(mode==='land')assert.ok(f.lastContact<1.1,id)
   else{
    const d=instruments(f.s,f.e)
    if(id==='mercury')assert.ok(f.s.deltaV>600,'Low-periapsis descent should preserve return propellant')
    assert.ok(Math.abs(d.alt-B[id].orbit)<Math.max(.15,B[id].orbit*.002),id)
    const speed=id==='phobos'?1.096:id==='dimorphos'?1.09:1
    assert.ok(Math.abs(d.tangential/d.ve-speed)<.003&&Math.abs(d.vr/d.ve)<.003,id)
   }
  }
 }
})
