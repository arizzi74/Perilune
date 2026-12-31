import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,PerspectiveCamera,Scene,Texture,TextureLoader} from 'three'
import {createServer} from 'vite'
import {Flight} from '../src/sim/flight'
import {stagePort,stageWormsign} from '../src/imperium/approach'
import {RoamBook,safeStop} from '../src/expedition/roam'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'
import {placeSite} from '../src/expedition/sites'
import {Waypoint} from '../src/expedition/eva/waypoint'
import type {Hud} from '../src/ui/hud'
import type {Sound} from '../src/ui/sound'

class Device {
 private data=new Map<string,string>()
 getItem(key:string){return this.data.get(key)??null}
 setItem(key:string,value:string){this.data.set(key,value)}
}

test('A saved surface start keeps its original launch view and reset coordinates',()=>{
 const f=new Flight(),storage=new Device()
 assert.ok(placeSite(f,'moon'))
 assert.ok(new RoamBook(storage).capture(f))
 const next=new Flight('earth')
 assert.ok(new RoamBook(storage).restore(next))
 assert.deepEqual(next.surfacePoint,f.surfacePoint)
 assert.ok(next.surfaceStart)
 assert.ok(next.s.p.distanceTo(f.s.p)<1e-6)
})

test('Field excursions keep the spacecraft fixed to the rotating surface through boarding and resume',async t=>{
 // Use the live airlock, driving, survey, navigation and moving terrain.
 // Replace the DOM, texture requests and GPU drawing with CPU-only adapters.
 const vite=await createServer({optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,watch:null},appType:'custom'})
 t.after(()=>vite.close())
 const storage=new Device()
 const motion={matches:false}
 for(const [key,value] of Object.entries({localStorage:storage,matchMedia:(q:string)=>q.includes('reduced-motion')?motion:{matches:false},innerWidth:390,innerHeight:844})){
  const old=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{configurable:true,value})
  t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else Reflect.deleteProperty(globalThis,key)})
 }
 t.mock.method(TextureLoader.prototype,'load',()=>new Texture())
 const {Surface}=await vite.ssrLoadModule('/src/view/surface.ts') as typeof import('../src/view/surface')
 const {Eva}=await vite.ssrLoadModule('/src/expedition/eva/index.ts') as typeof import('../src/expedition/eva')
 await vite.ssrLoadModule('/src/view/imperial-artifacts.ts')
 const ground=new Surface(new Texture())
 const silence=()=>{}
 function stepOutside(f:Flight){
  f.paused=false
  let mode='cockpit'
  const view={ground,scene:new Scene(),rig:{camera:new PerspectiveCamera(),change:(name:string)=>{mode=name},savePose:()=>()=>{mode='cockpit'}},
   adapt:silence,draw:(frame:Flight)=>ground.update(frame)}
  const hud={f,view,update:silence} as unknown as Hud
  const sound={tick:silence,fadeCabin:silence,update:silence} as unknown as Sound
  const eva=new Eva(hud,sound,silence)
  const ui={turn:silence,moving:false,right:0,forward:0,vertical:0,boost:false,reset:silence,
   close:silence,open:silence,dismiss:silence,label:'',marker:(text='')=>{ui.label=text}}
  Object.assign(eva,{gear:{setup:silence,group:new Group(),station:silence},room:{},ui,paint:silence})
  eva.open(true)
  eva.command('use')
  for(let i=0;i<20;i++)eva.frame(.25)
  eva.command('use')
  assert.ok(eva.surface&&ground.traverse)
  return {eva,ui,viewMode:()=>mode}
 }
 for(const reduced of [false,true])await t.test(reduced?'Opt-in static worm view':'Interruptible look at the breach',()=>{
  motion.matches=reduced
  const f=new Flight()
  stagePort(f,'arrakis','ixian','day',reduced?'palace':'ruins')
  const port=f.port!
  port.p.set(port.district.x,f.s.spec.gearHeight,0)
  port.u.setScalar(0);port.landed=true
  port.write(f.s,f.e);port.measure(f)
  const {eva}=stepOutside(f)
  const action=()=>ground.survey?.thumperAction(eva.suit.p)
  eva.command('route/specimen')
  eva.command('use')
  for(let i=0;i<80;i++)eva.frame(.2)
  assert.equal(action(),'start')
  assert.equal(port.thumperAge,-1)
  eva.look.set(0)
  eva.command('thumper')
  assert.equal(port.thumperAge,0)
  assert.equal(eva.look.direction.z,-1)
  eva.command('thumper')
  assert.equal(eva.look.direction.z>.94,reduced)
  for(let i=0;i<60;i++)eva.frame(.25)
  assert.equal(action(),'watch')
  assert.ok(Math.abs(port.thumperAge-15)<.001)
  assert.ok(eva.look.direction.z>.94&&eva.look.direction.y>.19&&eva.look.direction.y<.34)
  eva.look.set(-.84)
  eva.frame(.25)
  assert.equal(eva.look.yaw,-.84)
  for(let i=0;i<36;i++)eva.frame(.25)
  assert.equal(action(),'start')
  eva.command('thumper')
  assert.equal(port.thumperAge,0)
  eva.command('recover')
 })
 motion.matches=false
 await t.test('A distant walker can move freely, even after the surface origin changes',()=>{
  const f=new Flight()
  stageWormsign(f,'lighter','day',false)
  const port=f.port!
  const {eva,ui}=stepOutside(f)
  const spot=eva.suit.p
  assert.ok(port.canHunt)
  // The ship is at x = −140 m. Although this walker is near x = 0,
  // it is the distance from the ship that determines the vibration.
  spot.x=15;spot.y=ground.surfaceHeight(spot.x,spot.z)+1.67
  eva.look.set(-Math.PI/2)
  ui.forward=1;ui.boost=true
  for(let i=0;i<20;i++)eva.frame(.2)
  assert.ok(spot.x>26&&eva.active&&!port.hunt)
  assert.equal(port.noise.level,0)
  spot.x=25000;spot.y=ground.surfaceHeight(spot.x,spot.z)+1.67
  for(let i=0;i<20;i++)eva.frame(.2)
  assert.ok(ground.travelling&&eva.active&&!port.hunt)
  assert.equal(port.noise.level,0)
  eva.command('recover')
 })
 for(const kind of ['walk','run','rover'] as const)await t.test('Noisy '+kind+' on open sand returns the pilot in time to launch',()=>{
  const f=new Flight()
  if(kind==='rover'){
   stagePort(f,'qelso','ornithopter')
   const p=f.port!
   p.p.set(.49*p.r,450,.11*p.r)
   p.field.recenter(p.p,p.u,p.yaw)
   p.p.y=p.ground(p.p.x,p.p.z)+90
   p.write(f.s,f.e);p.measure(f)
   assert.ok(p.landHere())
   for(let i=0;i<200&&!p.landed;i++)f.advance(.25)
   assert.ok(p.remote&&p.landed)
  }else assert.ok(stageWormsign(f,'ixian','day',false))
  const p=f.port!,hull=f.s
  assert.ok(p.canHunt&&p.offPad)
  const messages:string[]=[]
  f.event=e=>{if(e.kind==='warn')messages.push(e.text)}
  const {eva,ui,viewMode}=stepOutside(f)
  eva.look.set(-Math.PI/2)
  if(kind==='walk'){
   ui.forward=1
   for(let i=0;i<9;i++)eva.frame(.1)
   assert.ok(p.noise.level>0&&p.noise.level<.5)
   ui.forward=0
   for(let i=0;i<32;i++)eva.frame(.1)
   assert.equal(p.noise.level,0)
  }else if(kind==='rover'){
   eva.command('route/ride-rover')
   assert.ok(eva.transport?.crewed)
  }
  for(let i=0;i<10;i++)eva.frame(.25)
  assert.equal(p.noise.level,0)
  ui.forward=1
  ui.boost=kind==='run'
  for(let i=0;i<80&&eva.active;i++)eva.frame(.1)
  assert.ok(p.hunt&&!p.hunt.committed)
  assert.ok(!eva.active&&!ground.traverse&&!ground.driver)
  assert.equal(viewMode(),'chase')
  assert.match(messages.at(-1)??'',/Back aboard.*Lift off now/)
  assert.equal(f.rate,1)
  assert.equal(f.s,hull)
  assert.ok(hull.onGround&&!hull.destroyed)
  p.liftoff()
  for(let i=0;i<10;i++)f.advance(.2)
  assert.ok(!p.hunt&&!hull.onGround&&!hull.destroyed)
 })
 for(const remote of [false,true])await t.test(remote?'Far side of Ishia':'Inside the safe perimeter near the Fremen ruins',()=>{
  const f=new Flight()
  const planet=remote?'ishia':'arrakis'
  stagePort(f,planet,remote?'ornithopter':'ixian','day','ruins')
  const p=f.port!
  if(remote){
   p.p.set(.48*p.r,450,.11*p.r)
   p.field.recenter(p.p,p.u,p.yaw)
   p.yaw=.29
   p.p.y=p.ground(p.p.x,p.p.z)+90
  }else p.p.set(6550,40,170)
  p.write(f.s,f.e);p.measure(f)
  assert.ok(p.landHere())
  for(let i=0;i<200&&!p.landed;i++)f.advance(.25)
  assert.ok(p.landed&&p.offPad)
  assert.equal(p.remote,remote)
  assert.equal(f.surfacePoint,undefined)
  const hull=f.s,landing=p.p.clone(),fuel=hull.prop
  const {eva,ui}=stepOutside(f)
  const anchor=eva.suit.anchor.clone(),start=eva.suit.p.clone()
  assert.equal(!!ground.survey,!remote)
  assert.equal(ground.sites.some(s=>s.id==='specimen'),false)
  eva.look.set(-Math.PI/2)
  eva.command('route/ride-rover')
  assert.ok(eva.transport?.crewed)
  ui.forward=1;ui.boost=true
  for(let i=0;i<800&&eva.transport.distance<(remote?3500:1100);i++)eva.frame(.5)
  assert.ok(eva.transport.distance>=(remote?3500:1100))
  assert.equal(ground.travelling,remote)
  eva.command('route/mark')
  const mark=new Waypoint().location(ground.traverse!,eva.suit.p,(x,z)=>ground.surfaceHeight(x,z))
  assert.ok(mark&&mark.distanceTo(eva.suit.p)<1)
  // The walker starts at the lift, several metres from the hull centre.
  const distance=ground.traverse!.fromLanding(start).setY(eva.suit.p.y).distanceTo(eva.suit.p)
  eva.command('route/trail')
  eva.command('return')
  ui.forward=0
  eva.frame(.1)
  assert.match(ui.label,/Boarding lift/)
  eva.command('use')
  assert.ok(!eva.transport.active)
  eva.command('return')
  // A slow frame spans more than two metres at running speed. Crossing
  // a navigation waypoint between frames must still advance the route.
  for(let i=0;i<2500&&eva.surface;i++)eva.frame(.5)
  assert.equal(eva.mode,'airlock')
  assert.ok(eva.suit.p.distanceTo(anchor)<3.15)
  for(let i=0;i<20&&eva.active;i++)eva.frame(.25)
  assert.ok(!eva.active&&!ground.traverse&&!ground.driver)
  assert.equal(f.s,hull)
  assert.ok(p.p.distanceTo(landing)<1e-6)
  assert.equal(f.s.prop,fuel)
  assert.ok(safeStop(f))
  assert.ok(new RoamBook(storage).capture(f))
  const next=new Flight()
  assert.ok(placeSite(next,'moon'))
  assert.ok(new RoamBook(storage).restore(next))
  assert.ok(next.paused&&next.s.onGround&&next.port?.offPad)
  assert.equal(next.surfacePoint,undefined)
  assert.equal(next.surfaceStart,false)
  assert.equal(next.port.remote,remote)
  assert.equal(next.port.district.id,p.district.id)
  assert.equal(next.s.vehicle,hull.vehicle)
  assert.equal(next.s.prop,fuel)
  assert.ok(next.s.p.distanceTo(hull.p)<1e-6)
  const file=readFlightFile(writeFlightFile({state:next.snapshot(),site:next.surfacePoint}))
  const copy=new Flight()
  assert.ok(file&&copy.resumeSnapshot(file.state)&&copy.port?.offPad)
  const restored=stepOutside(next)
  const trail=new Waypoint().location(ground.traverse!,restored.eva.suit.p,(x,z)=>ground.surfaceHeight(x,z))
  const restoredDistance=trail?.setY(restored.eva.suit.p.y).distanceTo(restored.eva.suit.p)
  assert.ok(restoredDistance&&Math.abs(restoredDistance-distance)<.5, 'Marker range '+distance+' → '+restoredDistance)
  restored.eva.command('route/trail')
  restored.eva.frame(.1)
  assert.match(restored.ui.label,/My marker/)
  restored.eva.command('recover')
  const serial=next.startCount
  next.navigate('launch',planet)
  for(let i=0;i<1000&&next.ap;i++)next.advance(.14)
  assert.ok(!next.s.onGround&&!next.s.destroyed&&!next.port&&!next.ap)
  assert.equal(next.startCount,serial)
  assert.equal(next.s.primary,planet)
  assert.ok(next.d.alt>next.d.b.atmos&&next.s.prop<fuel)
  copy.port.liftoff();copy.paused=false
  for(let i=0;i<20;i++)copy.advance(.25)
  assert.ok(!copy.s.onGround&&!copy.s.destroyed&&copy.d.height>46)
 })
})
