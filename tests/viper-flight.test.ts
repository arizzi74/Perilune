import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {validateBurn} from '../src/sim/burn'
import {Craft} from '../src/sim/ship'
import {G0,v} from '../src/sim/math'
import {vehicles} from '../src/sim/vehicles'
import {instruments} from '../src/sim/telemetry'
import {collisionIn} from '../src/sim/carrier-collision'
import {VIPER_LAUNCH,viperLocalPosition,viperRecoveryAttitude,viperRecoveryPosition} from '../src/sim/viper'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'

function launch(f:Flight){
 assert.ok(f.canLaunchViper,f.viperLaunchUnavailable)
 f.launchViper()
 for(let i=0;i<100&&f.viperLaunchProgress!==undefined;i++)f.advance(.05)
 assert.equal(f.viperLaunchProgress,undefined)
 assert.equal(f.s.destroyed,'')
}

test('The starboard catapult holds for two seconds and imparts a physical, fuel-free release and recoil',()=>{
 const f=new Flight('earth','galactica'),baseline=new Flight('earth','galactica'),carrier=f.s
 const mass=carrier.mass,launchSpec=VIPER_LAUNCH
 f.launchViper()
 assert.equal(f.s.vehicle,'viper')
 assert.equal(f.viperLaunchCountdown,2)
 assert.equal(f.phase,'Catapult launch')
 assert.equal(f.viperLaunchProgress,0)
 assert.equal(carrier.mass+f.s.mass,mass)
 f.setThrottle(1)
 f.setRate(1000)
 assert.equal(f.s.throttle,0)
 assert.match(validateBurn(f,{delay:0,along:.01,radial:0,normal:0}),/catapult release/)
 assert.match(f.navigate('warp','moon'),/catapult release/)
 for(const propulsion of ['jump','warp'] as const){
  assert.match(f.route({mode:'orbit',target:'moon',km:100,propulsion}),/catapult release/)
  assert.equal(f.jump,undefined)
 }
 f.advance(.5)
 assert.ok(Math.abs(f.time-.5)<1e-10)
 assert.equal(f.viperLaunchProgress,0)
 assert.equal(f.carrierSpeed,0)
 assert.ok(viperLocalPosition(carrier,f.s.p).distanceTo(v(launchSpec.startX,launchSpec.y,launchSpec.z))<1e-8)
 f.setRate(1)
 for(let i=0;i<100&&f.viperLaunchProgress!==undefined;i++)f.advance(.05)
 assert.equal(f.s.destroyed,'')
 assert.equal(f.viperLaunchProgress,undefined)
 assert.ok(Math.abs(f.carrierSpeed-launchSpec.exitSpeed)<.001)
 assert.ok(f.s.forward.distanceTo(v(1).applyQuaternion(carrier.q))<1e-9)
 assert.equal(f.s.prop,vehicles.viper.propellant)
 assert.ok(Math.abs(f.s.peakG-launchSpec.acceleration/G0)<.00001)
 for(let i=0;baseline.time<f.time-1e-9&&i<120;i++)baseline.advance(Math.min(.05,f.time-baseline.time))
 const recoil=carrier.u.clone().sub(baseline.s.u).dot(f.s.forward)
 const expected=-f.s.mass/(carrier.mass+f.s.mass)*launchSpec.exitSpeed
 assert.ok(Math.abs(recoil-expected)<1e-7)
 assert.equal(collisionIn(carrier,f.s,20),undefined)
})

test('Viper main engines and six-axis RCS use mass, inertia and a common propellant budget',()=>{
 const s=new Craft('viper'),{length,beam,height,crew,engines,thrust,propellant}=vehicles.viper
 assert.deepEqual([length,beam,height,crew,engines],[9.98,5.8,2.83,1,3])
 assert.equal(s.available,thrust/s.mass)
 const main=s.impulseFor(s.available,1)
 assert.ok(main>4*G0&&s.prop<propellant)
 for(const axis of [v(1),v(-1),v(0,1),v(0,-1),v(0,0,1),v(0,0,-1)]){
  const fuel=s.prop,dv=s.translate(axis,.05)
  assert.ok(dv.clone().normalize().distanceTo(axis)<1e-10)
  assert.ok(s.prop<fuel)
 }
 const demand=v()
 s.control='free'
 s.orient(.05,v(1,-.8,.4),undefined,demand)
 assert.ok(demand.x>0&&demand.y<0&&demand.z>0)
 const angularMomentum=()=>s.omega.clone().multiply(s.spec.inertia).applyQuaternion(s.q)
 const moment=angularMomentum(),fuel=s.prop,attitude=s.q.clone()
 for(let i=0;i<120;i++)s.orient(1/120,v())
 assert.ok(angularMomentum().distanceTo(moment)<1e-12)
 assert.ok(s.q.angleTo(attitude)>.1)
 assert.equal(s.prop,fuel)
 s.control='hold'
 for(let i=0;i<120;i++)s.orient(1/120,v())
 assert.equal(s.omega.length(),0)
 assert.ok(s.prop<fuel)
})

test('Recovery assist flies the approach, deploys gear and preserves both carrier berths after capture',()=>{
 const f=new Flight('earth','galactica'),carrier=f.s
 f.deployLander()
 const lander=f.s,fuel=lander.prop
 f.recoverLander()
 launch(f)
 const fighter=f.s
 assert.ok(f.hasBerthedShip&&!f.hasBerthedViper)
 assert.ok(!f.canRecoverViper&&f.canReturnViper)
 assert.match(f.returnViper(),/Recovery assist/)
 assert.match(validateBurn(f,{delay:0,along:.01,radial:0,normal:0}),/disengage guidance/)
 for(let i=0;i<1200&&f.viperReturning;i++){
  const position=viperLocalPosition(carrier,fighter.p)
  f.advance(.12)
  assert.ok(position.distanceTo(viperLocalPosition(carrier,fighter.p))<50)
 }
 assert.equal(fighter.destroyed,'')
 assert.ok(!f.viperReturning&&f.canRecoverViper,f.viperRecoveryUnavailable)
 assert.ok(f.viperRecoveryDistance<=.25&&f.carrierSpeed<=.01)
 assert.ok(fighter.gear>.99&&fighter.prop<vehicles.viper.propellant)
 assert.equal(fighter.burn,0)
 const readyTime=f.time,readyPosition=viperLocalPosition(carrier,fighter.p)
 for(let i=0;i<130;i++)f.advance(.5)
 assert.ok(f.time-readyTime>=60&&f.canRecoverViper,f.viperRecoveryUnavailable)
 assert.ok(viperLocalPosition(carrier,fighter.p).distanceTo(readyPosition)>.05)
 const recoveredFuel=fighter.prop,mass=carrier.mass+fighter.mass
 const momentum=carrier.u.clone().multiplyScalar(carrier.mass).addScaledVector(fighter.u,fighter.mass)
 f.recoverViper()
 assert.equal(f.s,carrier)
 assert.ok(f.hasBerthedShip&&f.hasBerthedViper)
 assert.ok(Math.abs(carrier.mass-mass)<1e-6)
 assert.ok(carrier.u.clone().multiplyScalar(carrier.mass).distanceTo(momentum)<.01)
 f.deployLander()
 assert.equal(f.s,lander)
 assert.ok(f.s.prop<fuel)
 f.recoverLander()
 launch(f)
 assert.equal(f.s,fighter)
 assert.equal(f.s.prop,recoveredFuel)
})

test('Rail checkpoints resume consistently and reject a displaced attached fighter',()=>{
 const f=new Flight('moon','galactica')
 f.deployLander();f.recoverLander();f.launchViper()
 for(let i=0;i<9;i++)f.advance(.3)
 assert.ok(f.viperLaunchProgress!>0)
 const state=f.snapshot(),file=readFlightFile(writeFlightFile({state}))
 assert.ok(file)
 const resumed=new Flight()
 assert.ok(resumed.resumeSnapshot(file.state)&&resumed.paused&&resumed.hasBerthedShip)
 assert.equal(resumed.viperLaunchProgress,f.viperLaunchProgress)
 resumed.paused=false
 for(let i=0;i<8;i++){resumed.advance(.25);f.advance(.25)}
 assert.ok(resumed.s.p.distanceTo(f.s.p)<1e-7)
 assert.equal(f.viperLaunchProgress,undefined)
 f.setAttitude('free')
 const coast=readFlightFile(writeFlightFile({state:f.snapshot()}))
 assert.ok(coast&&resumed.resumeSnapshot(coast.state))
 assert.equal(resumed.s.control,'free')
 assert.equal(resumed.carrier?.vehicle,'galactica')
 assert.ok(resumed.canReturnViper&&resumed.hasBerthedShip)
 const tampered=structuredClone(state)
 tampered.p[0]+=10
 assert.equal(readFlightFile(writeFlightFile({state:tampered})),undefined)
})

test('Manual recovery requires alignment, low speed and actual deployment, and the tube has solid walls',()=>{
 const f=new Flight('earth','galactica'),carrier=f.s
 launch(f)
 const fighter=f.s
 fighter.p.copy(viperRecoveryPosition(carrier));fighter.u.copy(carrier.u)
 assert.match(f.viperRecoveryUnavailable,/Point into/)
 fighter.q.copy(viperRecoveryAttitude(carrier))
 assert.match(f.viperRecoveryUnavailable,/gear/)
 f.setViperGear(true)
 assert.match(f.viperRecoveryUnavailable,/gear/)
 f.advance(.5);f.advance(.5);f.advance(.5);f.advance(.5)
 assert.ok(f.canRecoverViper,f.viperRecoveryUnavailable)
 const side=v(310,VIPER_LAUNCH.y,VIPER_LAUNCH.innerWidth/2)
 fighter.p.copy(side.applyQuaternion(carrier.q).add(carrier.p))
 fighter.u.copy(v(-100).applyQuaternion(carrier.q).add(carrier.u))
 f.d=instruments(fighter,f.e)
 assert.ok(collisionIn(carrier,fighter,.5)!>0)
 f.advance(.5)
 assert.equal(fighter.destroyed,'Collision with Galactica')
})
