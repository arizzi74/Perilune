import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Flight} from '../src/sim/flight'
import {seeded,v} from '../src/sim/math'
import {validMapJump} from '../src/sim/map-jump'
import {instruments} from '../src/sim/telemetry'
import {deepPreset,factors,foldDuration,deepView,deepPosition,freeView,galaxies,deepFromQuery,validDeep,validPosition,maxDeepLY} from '../src/expedition/deep/model'
import {bookmark,emptyView,freeCoordinates,project,unproject,minDeepLY,chartDistance,chartRadius} from '../src/expedition/deep/plot'
import {atlasWarpDistance,deepJump,flyDeep,startDeep} from '../src/expedition/deep/flight'
import {alignPassage,arrivalSpeed,contactProgress,contactSweep,entryGuide,gateCrossingTime,outboundLimit,signal,shipClearance} from '../src/expedition/deep/encounter'
import {contactWorldPoint,contactAxis} from '../src/expedition/deep/contact-geometry'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'
import {soundtrack} from '../src/expedition/score'
import {bridgeSight} from '../src/view/cabin-displays'
import {packSceneUniforms,SCENE_UNIFORM_SIZE} from '../src/webgpu/materials'

function near(a:number,b:number,epsilon=1e-7){
 assert.ok(Math.abs(a-b)<=epsilon,a+' != '+b+' (tolerance '+epsilon+')')
}
function fresh(id:string){
 const f=new Flight('earth','aurora')
 assert.ok(startDeep(f,deepPreset(id)!))
 return f
}
function finish(f:Flight){
 for(let n=0;n<128&&f.jump;n++)f.advance(.14)
 assert.equal(f.s.destroyed,'')
 assert.equal(f.jump,undefined)
}
test('Beyond log chart round-trips both bounds, sky poles and free declinations',()=>{
 for(const r of [minDeepLY,2.994678e6,2.58e7,maxDeepLY]){
  near(chartDistance(chartRadius(r)),r,r*1e-14)
  for(const dec of [-90,-65.1,-.001,0,33,88,90]){
   for(let ra=0;ra<=360;ra+=3){
    const dest=freeCoordinates(ra,dec,r)!
    assert.ok(validDeep(dest,true))
    const eye=v(...dest.eye),p=project(eye),q=unproject(p.x,p.y,p.dec)
    near(q.distanceTo(eye),0,r*2e-14)
   }
  }
 }
 for(const v of [[-1,0,1e6],[420,0,1e6],[0,-92,2e5],[0,NaN,2e5],[0,0,Infinity],[0,0,9999],[0,0,maxDeepLY+1]]){
  assert.equal(freeCoordinates(v[0],v[1],v[2]),undefined)
 }
 near(unproject(0,0,0).length(),minDeepLY)
 near(unproject(3,-4,45).length(),maxDeepLY)
})
test('Waypoints preserve exact sight lines across sharing, including empty coordinates',()=>{
 const poses=['portrait','edge','pole']
 for(const g of galaxies)for(const side of poses){
  const d=deepPreset(g.id,side)!
  assert.ok(validDeep(d,true))
  assert.deepEqual(deepFromQuery(bookmark(d,'lyra',side)),d)
  const sight=g.center.clone().sub(v(...d.eye))
  near(sight.length(),g.radius*2.35,.000001)
  near(sight.normalize().dot(v(...d.focus)),1)
 }
 for(const id of ['choir','gate','resonator','midpoint','void']){
  const d=deepPreset(id)!
  assert.deepEqual(deepFromQuery(bookmark(d,'aurora','portrait')),d)
 }
 const fixed=freeView(v(1.23e6,6732.00001,-6718123.016),'sombrero')
 assert.deepEqual(deepFromQuery(bookmark(fixed,'pl01','portrait')),fixed)
 for(const params of ['deep=point','deep=point&ly=50000,,4','deep=point&ly=1,3,20000,4','deep=point&ly=0,0,0','deep=point&ly=0,1,1e40','deep=point&ly=0,0,Infinity','deep=unknown','deep=gate&site=moon','deep=m87&practice=plasma']){
  assert.equal(deepFromQuery(new URLSearchParams(params)),undefined,params)
 }
})
test('Empty-space rolls are reproducible, finite and clear of every catalogued halo',()=>{
 const one=seeded(88),two=seeded(88),z=new Set<number>()
 for(let i=0;i<512;i++){
  const d=emptyView(one),p=v(...d.eye)
  assert.deepEqual(d,emptyView(two));assert.ok(validDeep(d,true)&&validPosition(p))
  for(const g of galaxies)assert.ok(g.center.distanceTo(p)>Math.max(g.radius*4,120000))
  z.add(Math.sign(p.z))
 }
 assert.equal(z.size,2)
 assert.equal(emptyView(()=>NaN).id,'void')
})
test('Warp factors change opening duration only, with one well-defined junction',()=>{
 for(const k of factors){
  const f=new Flight('earth','aurora'),dest=deepPreset('andromeda')!,fuel=f.s.prop
  flyDeep(f,dest,k)
  assert.ok(f.jump)
  const jump=f.jump
  assert.equal(jump.factor,k)
  assert.equal(jump.duration,foldDuration(k))
  assert.equal(jump.prism,1)
  dest.eye[0]=1
  while(jump.age+.17<jump.junction)f.advance(.17)
  assert.equal(f.s.primary,'earth')
  assert.equal(f.s.deep,undefined)
  f.advance(.18)
  assert.ok(jump.crossed)
  assert.equal(f.s.primary,'sun')
  assert.equal(f.s.u.length(),0)
  assert.deepEqual(deepView(f)?.eye.toArray(),deepPreset('andromeda')!.eye)
  finish(f)
  assert.equal(f.d.gravity,0)
  near(f.time,foldDuration(k))
  near(f.s.prop,fuel)
  assert.equal(f.phase,'Intergalactic')
  assert.equal(soundtrack(f),'Beyond')
  f.navigate('warp','earth',undefined,undefined,undefined,k)
  assert.equal(f.jump?.duration,foldDuration(k))
  finish(f)
  assert.equal(f.s.deep,undefined)
  assert.equal(f.s.primary,'earth')
  assert.ok(f.d.gravity>0&&f.d.alt>100000&&f.d.speed>6500)
 }
})
test('Cancel before the fold preserves origin and after crossing preserves destination',()=>{
 const f=fresh('midpoint')
 flyDeep(f,deepPreset('m87')!,9.9)
 f.advance(.5);f.cancel()
 assert.equal(f.s.deep!.id,'midpoint')
 flyDeep(f,deepPreset('m87')!,9.9)
 for(let i=0;i<3;i++)f.advance(.5)
 f.cancel()
 assert.equal(f.s.deep!.id,'m87')
 assert.equal(f.s.destroyed,'')
 assert.equal(f.ap,false)
 assert.equal(f.s.throttle,0)
})
test('Malformed insertions cannot smuggle an offset, thrust or unsafe frame into a fold',()=>{
 const f=fresh('choir')
 const freshJump=()=>deepJump(deepPreset('m87')!)
 for(const tweak of [
  (p:ReturnType<typeof freshJump>)=>{p.u.y=1},
  (p:ReturnType<typeof freshJump>)=>{p.deep!.gain=NaN},
  (p:ReturnType<typeof freshJump>)=>{p.deep!.eye[2]+=1},
  (p:ReturnType<typeof freshJump>)=>{p.deep!.local[1]=80},
  (p:ReturnType<typeof freshJump>)=>{p.frame='moon'},
  (p:ReturnType<typeof freshJump>)=>{p.p.z=-10},
  (p:ReturnType<typeof freshJump>)=>{p.deep!.passed=true},
 ]){
  const p=freshJump()
  assert.equal(validMapJump(p,f.e,f.time),true)
  tweak(p)
  assert.equal(validMapJump(p,f.e,f.time),false)
  f.navigate('warp',p.target,undefined,undefined,p)
  assert.equal(f.jump,undefined)
 }
})
test('At 100 Mly a sub-metre drift survives save, resume and a physical burn',()=>{
 const f=new Flight('earth','lyra'),d=freeCoordinates(95,-23,maxDeepLY)!
 assert.ok(startDeep(f,d))
 const coarse=f.s.p.clone()
 f.s.u.set(.01,-.007,.001)
 f.advance(.25)
 assert.ok(f.s.p.equals(coarse))
 near(v(...f.s.deep!.local).distanceTo(f.s.u.clone().multiplyScalar(.25)),0,1e-15)
 const file=readFlightFile(writeFlightFile({state:f.snapshot()}))
 assert.ok(file)
 const g=new Flight()
 assert.ok(g.resumeSnapshot(file.state))
 assert.equal(g.paused,true)
 assert.deepEqual(g.s.deep!.local,f.s.deep!.local)
 file.state.body.deep!.local[0]=123
 assert.notEqual(g.s.deep!.local[0],123)
 g.paused=false;g.setRate(50000)
 const before=g.time
 for(let n=0;n<10;n++)g.advance(.5)
 const dt=g.time-before
 assert.ok(dt>1e5)
 near(v(...g.s.deep!.local).sub(v(...f.s.deep!.local)).distanceTo(g.s.u.clone().multiplyScalar(dt)),0,1e-5)
 near(g.d.airspeed,g.s.u.length())
 const prop=g.s.prop,vel=g.s.u.clone()
 g.setThrottle(.5)
 for(let n=0;n<8;n++)g.advance(.25)
 assert.ok(g.s.prop<prop)
 assert.ok(g.s.u.clone().sub(vel).dot(g.s.forward)>1)
 assert.equal(g.s.destroyed,'')
})
test('Save import rejects nonphysical deep-space state even when the solar field is valid',()=>{
 const f=fresh('midpoint')
 for(const field of ['eye','focus','light','local'] as const){
  const state=f.snapshot()
  state.body.deep![field][0]=1e31
  assert.equal(readFlightFile(writeFlightFile({state})),undefined)
 }
 const state=f.snapshot()
 state.p[1]=0
 assert.equal(readFlightFile(writeFlightFile({state})),undefined)
})
test('The bridge indicates selected target range without steering the vehicle or its reflections',()=>{
 const f=fresh('andromeda'),q=f.s.q.clone()
 const screen=bridgeSight(f)!
 assert.equal(screen.name,'M31')
 assert.equal(screen.range,'258.5 kly')
 near(Math.hypot(screen.x,screen.y),0)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const probe=()=>packSceneUniforms(new Float32Array(SCENE_UNIFORM_SIZE/4),scene,camera,{flight:f})
 const before=probe()
 assert.equal(before[69],2)
 assert.ok(before.every(Number.isFinite))
 near(before[59],1/2.35)
 f.s.deep!.look='m87'
 assert.equal(bridgeSight(f)?.name,'M87')
 assert.deepEqual(probe(),before)
 f.setAttitude('target');f.setThrottle(.44);f.advance(.37)
 near(f.s.q.angleTo(q),0)
 assert.ok(f.s.u.length()>0)
 const g=fresh('gate')
 assert.equal(bridgeSight(g)!.name,'PASSAGE')
 assert.equal(packSceneUniforms(new Float32Array(SCENE_UNIFORM_SIZE/4),scene,camera,{flight:g})[69],3)
})
test('Swept-hull tests resolve a fast chord, an inner hazard, the rim and a reverse fly-through',()=>{
 const clearance=shipClearance(fresh('gate').s),p=contactWorldPoint
 const run=(r:number,z=18000)=>contactSweep(p([r,0,z]),p([r,0,-z]),clearance)
 assert.equal(run(3800),'passed')
 assert.equal(run(3800,-18000),'clear')
 assert.equal(run(0),'collision')
 assert.equal(run(1640),'collision')
 assert.equal(run(6890),'collision')
 assert.equal(run(9160),'collision')
 assert.equal(run(11100),'clear')
 assert.equal(contactSweep(p([12000,0,500]),p([-12000,0,500]),clearance),'collision')
 near(gateCrossingTime(p([3800,0,1]),p([3800,0,-9]),40,100),50)
})
test('The actual crossing time decides first contact, even at 50,000×',()=>{
 const crossing=(rate:number,z:number)=>{
  const f=fresh('gate'),d=f.s.deep!
  signal(f)
  d.local=[...contactWorldPoint([3800,0,z])]
  f.s.p.copy(deepPosition(d))
  f.s.u.set(...contactAxis).multiplyScalar(-100)
  f.d=instruments(f.s,f.e)
  f.setRate(rate)
  for(let n=0;n<60&&f.time<22;n++)f.advance(.5)
  assert.equal(f.s.destroyed,'')
  return !!f.s.deep!.passed
 }
 for(const rate of [1,100,50000]){
  assert.equal(crossing(rate,1450),false)
  assert.equal(crossing(rate,1600),true)
 }
})
test('Assisted passage consumes real propellant and hands control back on a coasting escape',()=>{
 const f=fresh('choir')
 alignPassage(f,true)
 assert.equal(f.ap,false)
 signal(f)
 f.advance(.2)
 assert.equal(contactProgress(f.s.deep!,f.time),0)
 f.setRate(100);f.advance(.17)
 assert.equal(contactProgress(f.s.deep!,f.time),1)
 const range=atlasWarpDistance(f,deepPreset('gate')!,9.9)
 alignPassage(f,true)
 assert.ok(f.jump)
 near(f.jump.distance,range)
 finish(f)
 assert.equal(f.s.deep!.id,'gate')
 assert.equal(f.ap,true)
 const fuel=f.s.prop
 for(let n=0;n<210&&f.ap;n++)f.advance(.13)
 assert.equal(f.ap,false)
 assert.equal(f.s.destroyed,'')
 assert.ok(f.s.deep!.passed)
 assert.ok(entryGuide(f.s.deep!).z<-outboundLimit)
 assert.ok(f.s.prop<fuel)
 near(f.s.u.length(),arrivalSpeed,.001)
 assert.equal(f.s.throttle,0)
 const before=f.s.u.clone()
 f.advance(.5)
 assert.ok(f.s.u.equals(before))
 assert.ok(readFlightFile(writeFlightFile({state:f.snapshot()})))
})
test('A disabled drive prevents assistance and a predicted collision blocks departure',()=>{
 const f=fresh('gate')
 f.s.deep!.answer=-16
 f.s.prop=0
 alignPassage(f,true)
 assert.equal(f.ap,false)
 const g=fresh('gate')
 g.s.deep!.local=[...contactWorldPoint([8600,0,3110])]
 g.s.u.set(...contactAxis).multiplyScalar(-1500)
 flyDeep(g,deepPreset('void')!,5)
 assert.equal(g.jump,undefined)
 g.advance(.5);g.advance(.5)
 assert.match(g.s.destroyed,/Choir structure/)
})

test('Telescope pans scale with magnification while chase remains inertial',async()=>{
 const {Rig}=await import('../src/view/rig')
 const f=fresh('void'),rig=new Rig()
 f.s.deep!.look='m87'
 rig.camera.aspect=16/9
 rig.update(f,1)
 const heading=f.s.q.clone()
 rig.change('target')
 rig.zoomBy(.12)
 rig.update(f,.04)
 const q=rig.camera.quaternion.clone(),fov=rig.camera.fov
 assert.ok(fov<.05)
 rig.drag(40,0)
 rig.update(f,.04)
 assert.equal(rig.mode,'target')
 const move=q.angleTo(rig.camera.quaternion)
 assert.ok(move>0&&move<fov*Math.PI/180*.3)
 near(f.s.q.angleTo(heading),0)
 rig.change('chase')
 rig.update(f,.04)
 const pose=rig.camera.quaternion.clone()
 f.s.u.set(180000,4000,0)
 f.setRate(50000)
 f.advance(.35)
 rig.update(f,.04)
 near(rig.camera.quaternion.angleTo(pose),0)
})
test('Gate assist uses continuous exterior framing and leaves the pilot’s view aligned',async()=>{
 const {Rig}=await import('../src/view/rig')
 const ship=fresh('gate'),rig=new Rig(),pilot=new Rig()
 ship.s.deep!.answer=-16
 alignPassage(ship,true)
 for(const camera of [rig,pilot]){camera.camera.aspect=16/9;camera.update(ship,1)}
 pilot.change('cockpit')
 const prev=rig.camera.quaternion.clone()
 let frames=0
 for(;frames<600&&ship.ap;frames++){
  ship.advance(1/24)
  rig.update(ship,1/24)
  pilot.update(ship,1/24)
  assert.ok(prev.angleTo(rig.camera.quaternion)<.05,'abrupt camera motion at '+entryGuide(ship.s.deep!).z)
  near(pilot.camera.quaternion.angleTo(ship.s.q),0)
  const framed=v().project(rig.camera)
  assert.ok(Math.abs(framed.x)<.8&&Math.abs(framed.y)<.8&&framed.z<1)
  prev.copy(rig.camera.quaternion)
 }
 assert.ok(frames>200&&frames<600)
 assert.equal(ship.s.deep!.passed,true)
 assert.equal(ship.s.destroyed,'')
})
