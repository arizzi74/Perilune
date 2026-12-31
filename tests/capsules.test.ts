import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,MeshStandardMaterial,Raycaster,SRGBColorSpace} from 'three'
import {v} from '../src/sim/math'
import {Flight} from '../src/sim/flight'
import {ExpeditionCraft} from '../src/expedition/fleet/craft'
import {startStation} from '../src/expedition/fleet/orbit'

// Only geometry is sampled here. The browser preview uses real canvases.
function canvasStub(t:import('node:test').TestContext){
 const old=Object.getOwnPropertyDescriptor(globalThis,'document')
 const empty=()=>{}
 const createElement=(tag:string)=>{
  assert.equal(tag,'canvas')
  const ctx={createLinearGradient:()=>({addColorStop:empty}),fillRect:empty,strokeRect:empty,
   fillText:empty,save:empty,restore:empty,translate:empty,scale:empty,beginPath:empty,moveTo:empty,
   lineTo:empty,roundRect:empty,closePath:empty,fill:empty,stroke:empty}
  return {getContext:()=>ctx}
 }
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement}})
 t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else Reflect.deleteProperty(globalThis,'document')})
}
function visible(craft:ExpeditionCraft){
 const meshes:Mesh[]=[]
 craft.group.updateMatrixWorld(true)
 craft.group.traverseVisible(o=>{if(o instanceof Mesh)meshes.push(o)})
 return meshes
}

test('Dragon retracts the adapter under the closed nose and exposes it at the flight and rescue contact plane',t=>{
 canvasStub(t)
 const model=new ExpeditionCraft('dragon'),f=new Flight('earth','dragon')
 const surface=(x:number,y:number)=>{
  const hit=new Raycaster(v(x,y,-7),v(0,0,1)).intersectObjects(visible(model),false)[0]
  return hit?.point.z
 }
 const closed=()=>{
  const front=[.05,.26,.43,.63,.77,.94,1.108].map(x=>surface(x,.063))
  for(let i=0;i<front.length;i++){
   assert.ok(front[i]>=-4.051&&front[i]<-3.49)
   if(i)assert.ok(front[i]>front[i-1])
  }
  assert.equal(surface(.04,2.44),undefined)
 }
 const open=()=>{
  assert.ok(Math.abs(surface(.62,.073)+f.s.spec.length*.5)<.055)
  assert.ok(surface(.04,2.44)<-2.6)
 }
 model.update(f);closed()
 startStation(f,'iss','dragon');model.update(f);open()
 model.stowed();closed()
 model.stowed([0,0,0]);open()
 model.stowed();closed()
})

test('Capsule skins enclose the cabin and service module, with finite geometry and a bounded draw budget',t=>{
 canvasStub(t)
 for(const id of ['apollo','dragon','soyuz'] as const){
  const c=new ExpeditionCraft(id),meshes=visible(c)
  let triangles=0
  for(const mesh of meshes){
   const {geometry,material}=mesh
   triangles+=(geometry.index?.count??geometry.attributes.position.count)/3
   for(const name of ['position','normal','uv'])assert.ok(geometry.attributes[name].array.every(Number.isFinite),id+' '+name)
   if(material instanceof MeshStandardMaterial&&material.map)assert.equal(material.map.colorSpace,SRGBColorSpace)
  }
  assert.ok(meshes.length<=16&&triangles<14000,id+' '+meshes.length+' batches · '+triangles+' triangles')
  const [front,back]=id==='dragon'?[-3.4,4.0]:id==='soyuz'?[-3.22,3.21]:[-4.2,2.65]
  for(let i=0;i<80;i++){
   const z=front+(back-front)*i/79,dir=v(Math.sin(i*.736),Math.cos(i*.736))
   const hits=new Raycaster(dir.clone().multiplyScalar(5).setZ(z),dir.negate(),0,5).intersectObjects(meshes,false)
   assert.ok(hits.length,id+' gap at z='+z)
  }
 }
})
