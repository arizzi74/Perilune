import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,PerspectiveCamera,PointLight,Vector3} from 'three'
import {Field} from '../src/expedition/surface/field'
import {components} from '../src/expedition/surface/traverse'
import {detailFrame} from '../src/odyssey/detail'
import {LunarLandmark} from '../src/odyssey/lunar'
import {stageMoon} from '../src/odyssey/stage'
import {Flight} from '../src/sim/flight'
import type {Surface} from '../src/view/surface'

test('one orrery, its moons, both lamps and the close-up follow the answering lunar face',()=>{
 const f=new Flight(),monolith=new LunarLandmark(),group=new Group()
 assert.ok(stageMoon(f))
 for(let i=0;i<80;i++)f.advance(.25)
 const {d}=f,axes=f.e.axes('moon')
 const ground={group,monolith,travelling:false,surfaceHeight:()=>0,
  localE:components(d.east,axes),localN:components(d.n,axes),localS:components(d.north,axes).negate()} as unknown as Surface
 group.rotation.set(.41,-1.2,.92)
 group.add(monolith.group)
 monolith.rebuild(f,ground,new Field(),true)
 const signal=monolith.signal!,lamps:PointLight[]=[]
 monolith.group.traverse(o=>{if(o instanceof PointLight)lamps.push(o)})
 assert.equal(lamps.length,2)
 const moons=signal.children.filter(o=>o instanceof Group).map(o=>o.children[1])
 assert.equal(moons.length,4)
 function sample(age:number,rear:boolean){
  f.odyssey={chapter:'moon',since:f.time-age,guided:true}
  if(rear)f.odyssey.rear=true
  monolith.update(f,ground,age)
  assert.equal(monolith.signal,signal)
  assert.ok(signal.visible&&lamps.every(light=>light.intensity>0))
  group.updateMatrixWorld()
  signal.traverse(o=>assert.ok(o.matrixWorld.determinant()>0))
  return [signal,...moons,...lamps].map(o=>monolith.group.worldToLocal(o.getWorldPosition(new Vector3())))
 }
 for(const age of [2.4,7,12.5,14]){
  const front=sample(age,false),back=sample(age,true)
  front.forEach((v,i)=>assert.ok(v.clone().multiply(new Vector3(1,1,-1)).distanceTo(back[i])<1e-8))
  assert.deepEqual(sample(age,false),front)
 }
 sample(7,true)
 for(const aspect of [390/844,16/9])for(const still of [false,true]){
  const cam=new PerspectiveCamera(50,aspect)
  assert.ok(detailFrame(cam,f,ground,.25,.1,1,still))
  assert.ok(monolith.group.worldToLocal(cam.position.clone()).z<=-10)
  const p=signal.getWorldPosition(new Vector3()).project(cam)
  assert.ok(Math.hypot(p.x,p.y)<1e-8&&Math.abs(p.z)<1)
 }
 monolith.dispose()
})
