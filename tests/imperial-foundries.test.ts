import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {worldOf} from '../src/imperium/orbits'
import {ImperiumSite} from '../src/view/imperium'
import {cityBuffers} from '../src/view/imperium/scenery'

const eye=new T.Vector3(-422,162,915)
const poses=(s:ImperiumSite,name:string)=>{
 const out:T.Matrix4[]=[]
 s.group.updateMatrixWorld(true)
 s.group.traverse(g=>{
  if(g.name!==name)return
  if(g instanceof T.InstancedMesh){
   for(let i=0;i<g.count;i++){
    const m=new T.Matrix4()
    g.getMatrixAt(i,m);out.push(m)
   }
  }else out.push(g.matrixWorld.clone())
 })
 return out
}

for(const id of ['junction','corrin','richese'] as const){
 test(id+' keeps its landing zone clear and its machinery working after city prefetch',()=>{
  const built=new ImperiumSite(worldOf(id))
  const city=cityBuffers(built.group,built.sunDepth,built.roof)
  const cached=new ImperiumSite(built.world,undefined,'shield',city)
  try{
   const [name,n]=({junction:['Guild packets',6],corrin:['Counterweight',2],richese:['Calibration circle',3]} as const)[id]
   // The conservative flight sampler omits the landing envelope, so
   // check these vertices in the actual static batches as well.
   for(const kind of ['stone','alloy','rock'] as const){
    const p=city.parts[kind]?.position
    if(!p)continue
    for(let i=0;i<p.length;i+=3){
     const x:number=p[i],z:number=p[i+2]
     if(p[i+1]>1)assert.ok(x*x+z*z>=142**2&&(z<0||Math.abs(x)>=220))
    }
   }
   built.update(8,eye,false);cached.update(8,eye,true)
   const start=poses(built,name)
   assert.equal(start.length,n)
   assert.deepEqual(start,poses(cached,name))
   cached.update(17,eye,true)
   assert.notDeepEqual(start,poses(cached,name))
   const reduced={matches:true}
   Object.defineProperty(cached,'reduced',{value:reduced})
   cached.update(5,eye,true)
   const parked=poses(cached,name)
   cached.update(22,eye,true)
   assert.deepEqual(parked,poses(cached,name))
   reduced.matches=false
   if(id==='richese'){
    const ring=cached.group.getObjectByName(name) as T.Mesh
    const p=ring.geometry.attributes.position
    const v=new T.Vector3()
    for(let i=0;i<p.count;i++)assert.ok(v.fromBufferAttribute(p,i).length()<194)
    assert.ok(cached.heightAt(0,-671)>=432)
   }
   // Sweep the circulating craft and both weights for a full period.
   const seconds=id==='junction'?104:id==='corrin'?31:0
   for(let i=0;i<seconds*2;i++){
    cached.update(i*.5,eye,true)
    const centres=poses(cached,name).map(m=>new T.Vector3().setFromMatrixPosition(m))
    for(const [j,{x,y,z}] of centres.entries()){
     if(id==='corrin'){
      assert.ok(y-60>33&&y+57<384)
      assert.ok(cached.heightAt(x,z)>398)
     }else{
      for(let k=0;k<j;k++)assert.ok(centres[k].distanceTo(centres[j])>80)
      for(const dx of [-41,0,41])for(const dz of [-31,0,31]){
       assert.ok(cached.heightAt(x+dx,z+dz)<y-18)
      }
     }
    }
   }
  }finally{cached.dispose();built.dispose()}
 })
}
