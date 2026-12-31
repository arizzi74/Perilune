import test from 'node:test'
import assert from 'node:assert/strict'
import {B,Ephemeris,grav,pairGravity,potential} from '../src/sim/world'
import {v,tangent,cross,TAU} from '../src/sim/math'

// JPL Horizons geometric vectors at 2026-12-25 09:00 TDB. Subtract the
// primary's heliocentric vector, then reorder ICRF x,y,z to the engine's
// x,z,-y convention. These data are independent of the Dec 22 seed.
const threeDays={
 moon:[-133378.70123098,146221.4261776,-297947.1771858,-1.0272702202533,-.23056768786113,.31867336752249],
 io:[-422190.13677406,6720.7970018983,-28182.399734199,-1.1138230709678,-7.441736770716,15.554277408903],
 europa:[-241154.70506382,-271373.91648859,566698.177351,12.746326306815,-1.904906048502,4.6548234600959],
 ganymede:[1036877.0416757,124762.69417441,-224963.79588723,-2.6046585094119,4.5439304881952,-9.5598551496597],
 callisto:[-371852.0316844,-793468.59671921,1671932.4073399,8.0322733424584,-.56651642875265,1.4553302980759]
}

test('All five moons follow independent 72-hour Horizons positions and velocities',()=>{
 const e=new Ephemeris(),t=3*86400
 e.at(t)
 for(const id of Object.keys(threeDays) as (keyof typeof threeDays)[]){
  const state=e.relative(id,id==='moon'?'earth':'jupiter',t)
  const ref=threeDays[id]
  const distance=state.p.distanceTo(v().fromArray(ref).multiplyScalar(1000))
  const drift=state.v.distanceTo(v().fromArray(ref,3).multiplyScalar(1000))
  assert.ok(distance<(id==='io'?170:70),id+' position error '+distance+' m')
  assert.ok(drift<(id==='io'?.006:.001),id+' velocity error '+drift+' m/s')
 }
})

test('The nonspherical acceleration agrees with the potential gradient, including at the poles',()=>{
 const axis=[v(1),v(0,1),v(0,0,1)]
 for(const b of [B.earth,B.jupiter,B.io]){
  const directions=[b.pole,b.pole.clone().negate(),tangent(v(1),b.pole),v(.3,.4,-.7).normalize(),v(-.8,-1,.1).normalize()]
  for(const time of [0,19383])for(const direction of directions){
   const p=direction.clone().multiplyScalar(1.15*b.r)
   const acc=grav(b,p,v(),time)
   const shift=1e-5*b.r
   for(const a of axis){
    const sample=(k:number)=>{
     const x=p.clone().addScaledVector(a,k)
     return potential(b,x.length(),x.normalize(),time)
    }
    const slope=(sample(shift)-sample(-shift))/(2*shift)
    assert.ok(Math.abs(slope-acc.dot(a))<2e-8,b.name+' force mismatch')
   }
  }
 }
})

test('Io’s long axis turns with the body and unequal pair masses share opposite forces',()=>{
 const e=new Ephemeris(),b=B.io,j=B.jupiter
 const x=e.axes('io').x.multiplyScalar(b.r+130e3),quarter=TAU/(4*b.spin)
 const z=cross(b.pole,x)
 const poleDistance=grav(b,x).length()
 assert.ok(poleDistance>grav(b,z).length())
 assert.ok(Math.abs(poleDistance-grav(b,z,v(),quarter).length())<1e-12)
 for(const t of [0,quarter,83540]){
  const p=e.relative('io','jupiter',t).p
  const forward=pairGravity(j,b,p,v(),v(),t)
  const back=pairGravity(b,j,p.negate(),v(),v(),t)
  assert.ok(forward.addScaledVector(back,j.mu/b.mu).length()<1e-12)
 }
})
