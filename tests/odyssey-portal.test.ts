import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createServer} from 'vite'
import {Flight} from '../src/sim/flight'
import {linerFrame,passageTurn,throughPoint} from '../src/sim/heighliner'
import {Jump} from '../src/sim/warp'
import {Rig} from '../src/view/rig'
import {cueFor} from '../src/odyssey/contact'
import {jovianCamera} from '../src/odyssey/camera'
import {swarmAge} from '../src/odyssey/state'
import type {Celestial} from '../src/view/celestial'
import type {ArrivalCamera} from '../src/view/fold'

test('Jovian portal views use the encounter clock on both sky renderers',async t=>{
 const vite=await createServer({
  configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,ws:false,watch:null},appType:'custom'
 })
 t.after(()=>vite.close())
 Object.assign(globalThis,{matchMedia:()=>({matches:false})})
 t.after(()=>{Reflect.deleteProperty(globalThis,'matchMedia')})
 let draws=0,age=NaN
 const sky={
  planets:new Map(),scene:new T.Scene(),
  update(other:Flight){
   assert.equal(other.s.primary,'jupiter')
   age=swarmAge(other)
  }
 } as unknown as Celestial
 const canvas={width:400,height:225} as HTMLCanvasElement
 const native:ArrivalCamera={canvas,ratio:1,hasArrival:()=>false,capture(){draws++;return true}}
 const webgl={domElement:canvas,getPixelRatio:()=>1,getRenderTarget:()=>null,setRenderTarget(){},clear(){},render(){draws++}} as unknown as T.WebGLRenderer
 await t.test('a Heighliner shows the live swarm, ignition, remnant and reset',async()=>{
  const {HeighlinerView}=await vite.ssrLoadModule('/src/view/heighliner.ts') as typeof import('../src/view/heighliner')
  const f=new Flight('jupiter'),rig=new Rig(),portal=new HeighlinerView(new T.Texture())
  assert.ok(f.chooseLiner('earth','jupiter','approach'))
  rig.setLinerAngle(f,'forward')
  function check(){
   const frame=linerFrame('earth',f.time)
   f.liners.pilot!.write(f.s,f.time);f.rebaseOrbit();rig.update(f,0)
   portal.update(f,frame,rig.camera,'low')
   assert.ok(portal.active)
   for(const renderer of [native,webgl]){
    age=NaN
    portal.prepare(renderer,sky,'low',1)
    assert.equal(age,swarmAge(f))
   }
  }
  check()
  f.odyssey={chapter:'jupiter',since:f.time-22,guided:false}
  check()
  f.e.at(f.time+38)
  check()
  f.e.at(f.time+3600)
  check()
  f.odyssey=undefined
  check()
  assert.equal(draws,10)
 })
 await t.test('a jump previews the actual ignition phase at the junction',async()=>{
  const {Fold}=await vite.ssrLoadModule('/src/view/fold.ts') as typeof import('../src/view/fold')
  const f=new Flight('earth'),rig=new Rig(),fold=new Fold(new T.Texture())
  f.e.at(200)
  f.odyssey={chapter:'jupiter',since:f.time-55,guided:false}
  const jump=new Jump(f.s,f.e,'jupiter',144e6)
  for(const renderer of [native,webgl]){
   age=NaN
   assert.ok(fold.prepare(f,jump,renderer,rig,sky,'low',1))
   assert.ok(Math.abs(age-55-jump.junction)<1e-8)
  }
  jump.tick(f.s,f.e,jump.junction)
  assert.equal(f.s.primary,'jupiter')
  assert.equal(swarmAge(f),age)
 })
})

test('manual Heighliner passage keeps the camera through the Jovian junction',()=>{
 const f=new Flight('jupiter'),rig=new Rig(),cam=rig.camera
 f.odyssey={chapter:'jupiter',since:f.time-120,guided:true}
 assert.equal(cueFor(f),'jupiter')
 assert.ok(f.chooseLiner('earth','jupiter','approach'))
 const pilot=f.liners.pilot!,a=linerFrame('earth',f.time),b=linerFrame('jupiter',f.time)
 const turn=passageTurn(a,b)
 rig.setLinerAngle(f,'forward')
 function pose(after:boolean){
  pilot.p.z=after?-.0001:.0001
  pilot.crossed=after
  pilot.write(f.s,f.time);f.rebaseOrbit();rig.update(f,0)
  assert.equal(f.ap,false)
  assert.ok(f.inLiner)
  assert.equal(cueFor(f),undefined)
  assert.equal(jovianCamera(cam,f),false)
  return {q:cam.quaternion.clone(),p:cam.position.clone().add(f.s.p)}
 }
 const before=pose(false),after=pose(true)
 assert.ok(after.q.angleTo(before.q.premultiply(turn))<1e-6)
 assert.ok(throughPoint(a,b,before.p).distanceTo(after.p)<.00025)
 // Entering on thrusters without a PassagePilot must give the same view.
 f.liners.pilot=undefined
 assert.ok(f.inLiner)
 assert.equal(cueFor(f),undefined)
 assert.equal(jovianCamera(cam,f),false)
})
