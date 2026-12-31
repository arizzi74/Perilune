import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Flight} from '../src/sim/flight'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'
import {v} from '../src/sim/math'
import {instruments} from '../src/sim/telemetry'
import {duneVehicles} from '../src/sim/vehicles'
import {stagePort} from '../src/imperium/approach'
import {districts} from '../src/imperium/districts'
import {stormWind,stormOpacity,stormSpeed,frontPosition} from '../src/imperium/storm'
import {ImperialVessel} from '../src/view/imperium/vessel'
import {Penumbra} from '../src/view/imperium/penumbra'

test('A weather front in local space travels over each pad and leaves calm air behind it',()=>{
 for(const d of districts){
  assert.ok(Math.abs(frontPosition(1,d.x)-frontPosition(0,d.x)-stormSpeed)<1e-8)
  assert.equal(stormOpacity(0,d.x,d.x,20,0),0)
  assert.equal(stormOpacity(35,d.x,d.x,20,0),1)
  assert.ok(stormWind(35,d.x,d.x,20,0)>50)
  assert.equal(stormOpacity(35,d.x,d.x,3600,0),0)
  assert.equal(stormOpacity(65,d.x,d.x,20,0),0)
 }
 const f=new Flight()
 stagePort(f,'ix','ixian','storm')
 assert.equal(f.port!.lighting,'day')
})

test('All three hulls fly through the moving squall to a controlled landing with finite fuel',()=>{
 for(const id of duneVehicles){
  const f=new Flight()
  stagePort(f,'arrakis',id,'storm','palace')
  const s=f.s,p=f.port!,start=s.prop
  f.advance(.25)
  assert.equal(p.stormClock,0)
  p.guide()
  f.advance(.25);f.paused=true;f.advance(.25)
  assert.ok(Math.abs(p.stormClock-.25)<1e-8)
  f.paused=false
  let inside=false
  for(let i=0;i<320&&!p.landed;i++){
   f.advance(.2)
   inside||=p.dust>.96
  }
  assert.ok(inside)
  assert.ok(p.landed&&p.touchdown<1.6&&s.prop>0&&s.prop<start)
  assert.equal(s.destroyed,'')
  const parked=s.prop
  f.advance(.25)
  assert.equal(f.s.prop,parked)
  const state=f.snapshot(),resumed=new Flight()
  const file=readFlightFile(writeFlightFile({state}))
  assert.ok(file&&resumed.resumeSnapshot(file.state))
  assert.equal(resumed.port?.lighting,'storm')
  assert.equal(resumed.port?.stormClock,p.stormClock)
  assert.equal(resumed.port?.stormX,p.stormX)
  assert.ok(Math.abs(resumed.port!.dust-p.dust)<1e-8)
  const fake={...state,squall:{at:-5,origin:'palace' as const}}
  assert.equal(readFlightFile(writeFlightFile({state:fake})),undefined)
 }
})

test('Projected silhouettes follow the real folding mechanism and sunlight on both deck resolutions',()=>{
 for(const id of duneVehicles){
  const f=new Flight()
  stagePort(f,'arrakis',id,'high','ruins')
  const s=f.s,p=f.port!
  const model=new ImperialVessel(id)
  const light=v(.35,.8,-.25).normalize()
  const at=(y:number)=>{
   p.p.set(p.district.x,y+s.spec.gearHeight,0)
   p.landed=y===0
   p.write(s,f.e);f.d=instruments(s,f.e)
   model.update(f)
  }
  for(const low of [false,true]){
   const shadow=new Penumbra(low)
   try{
    const cast=()=>shadow.update(f,model.group,light,p.frame,p.p,.13)
    at(0);cast()
    assert.equal(shadow.deck.visible,true)
    assert.equal(shadow.deck.position.x,p.district.x)
    const {x,y,z,w}=shadow.uniform
    assert.ok(x<p.p.x&&y>0&&z>0&&w>.5)
    const data=shadow.texture.image.data as Uint8Array
    let edges=0,body=0
    for(let i=3;i<data.length;i+=4){
     if(data[i]===255)body++
     else if(data[i]>0)edges++
    }
    const n=low?128:256
    assert.equal(data.length,n*n*4)
    assert.ok(edges>25&&body>85&&body<n*n*.64,id+' mask coverage '+body)
    const rev=shadow.texture.version
    cast()
    assert.equal(shadow.texture.version,rev)
    const parked=data.slice()
    f.clock+=.5
    at(6);cast()
    assert.notDeepEqual(parked,data)
    shadow.update(f,model.group,v(0,-1),p.frame,p.p,.13)
    assert.equal(shadow.deck.visible,false)
    assert.equal(shadow.uniform.w,0)
   }finally{shadow.dispose()}
  }
  model.group.traverse(g=>{if(g instanceof T.Mesh)g.geometry.dispose()})
 }
})

