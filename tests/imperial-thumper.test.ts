import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {districts} from '../src/imperium/districts'
import {worldOf} from '../src/imperium/orbits'
import {ImperiumSite} from '../src/view/imperium'

test('A thumper sends a single crossing over open sand in the selected district',()=>{
 for(const d of districts){
  const site=new ImperiumSite(worldOf('arrakis'),undefined,d.id)
  const reduced={matches:false},eye=new T.Vector3(21,1.8,-11)
  Object.defineProperty(site,'reduced',{value:reduced})
  try{
   const names=['Ripples in the sand','Thumper dust front','Ejected sand']
   const draw=(age:number,low=false)=>{
    site.thumperAge=age
    site.update(86+age,eye,low)
   }
   draw(-1)
   reduced.matches=true;draw(6)
   for(const name of names)assert.equal(site.group.getObjectByName(name),undefined)
   reduced.matches=false
   draw(12)
   const layers=names.map(name=>site.group.getObjectByName(name) as T.InstancedMesh<T.PlaneGeometry,T.MeshBasicMaterial>)
   const [ripples,dust,spray]=layers
   const version=spray.instanceMatrix.version
   draw(12)
   assert.equal(spray.instanceMatrix.version,version)
   for(const low of [false,true]){
    let crest=0,previous=Infinity
    for(let i=0;i<96;i++){
     const t=i*.25
     draw(t,low)
     let centre=0
     for(const layer of layers){
      assert.equal(layer.material.depthWrite,false)
      assert.equal(layer.visible,layer.count>0)
      const m=layer.instanceMatrix.array
      for(let j=0;j<layer.count;j++){
       const k=j*16,x=m[k+12],y=m[k+13],z=m[k+14]
       assert.ok(Number.isFinite(x+y+z+m[k]+m[k+5]))
       assert.ok(layer===ripples?z>122&&Math.abs(x)<190:z>270&&z<430)
       assert.ok(site.heightAt(x,z)<y,d.id+' at '+t+' s')
       if(layer===spray)centre+=x
       crest=Math.max(crest,y)
      }
     }
     assert.ok(ripples.count+dust.count+spray.count<=(low?576:1358))
     if(t===8||t===12||t===16){
      assert.ok(dust.count>36&&spray.count>150)
      centre/=spray.count
      assert.ok(centre<previous-125)
      previous=centre
     }
    }
    assert.ok(crest>45&&crest<110)
   }
   draw(12)
   reduced.matches=true;draw(12)
   assert.ok(layers.every(m=>!m.visible))
   reduced.matches=false;draw(12)
   assert.ok(spray.visible)
   draw(-1)
   assert.ok(layers.every(m=>!m.visible))
  }finally{site.dispose()}
 }
})
