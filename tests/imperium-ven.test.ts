import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {worldOf} from '../src/imperium/orbits'
import {ImperiumSite} from '../src/view/imperium'
import {cityBuffers} from '../src/view/imperium/scenery'
import {kiteClearance} from '../src/view/imperium/ven'

test('Ven holds a clear approach above the clouds and supports both floating deck beacons',()=>{
 const s=new ImperiumSite(worldOf('ven'))
 try{
  assert.ok(s.ground(0,0)<-80)
  for(const x of [-139,139]){
   const h=s.heightAt(x,-104)
   assert.ok(h>5&&h<21)
  }
  for(const key of ['stone','alloy','lamps']){
   const p=(s.group.getObjectByName(key) as T.Mesh).geometry.attributes.position
   for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    if(p.getY(i)>1&&(x*x+z*z<142**2||z>=0&&Math.abs(x)<220))assert.fail('obstruction in '+key)
   }
  }
  const {x,y,z}=s.landmark
  assert.ok(y>380&&s.heightAt(x,z)>630)
  for(let z=0;z<3610;z+=50){
   for(let x=-214;x<=214;x+=17)assert.equal(s.heightAt(x,z),-Infinity)
  }
 }finally{s.dispose()}
})

test('Storm kites stay tethered and within protected airspace after worker transfer',()=>{
 const a=new ImperiumSite(worldOf('ven'))
 const city=cityBuffers(a.group,a.sunDepth,a.roof)
 const b=new ImperiumSite(a.world,undefined,'shield',city)
 try{
  const eye=new T.Vector3(111,148,291)
  const moving=(s:ImperiumSite)=>{
   const meshes:T.Mesh[]=[]
   s.group.traverse(g=>{
    if(g instanceof T.Mesh&&['Cyclone vane','Storm kite','Kite mooring'].includes(g.name))meshes.push(g)
   })
   return meshes
  }
  const parts=moving(b)
  assert.equal(parts.length,9)
  const pose=(s:ImperiumSite,time:number,low:boolean)=>{
   s.update(time,eye,low)
   s.group.updateMatrixWorld(true)
  }
  pose(a,7,false);pose(b,7,true)
  const start=moving(a).map(m=>m.matrixWorld.clone())
  assert.deepEqual(parts.map(m=>m.matrixWorld),start)
  const p=new T.Vector3(),q=new T.Vector3()
  for(let i=0;i<180;i++){
   pose(b,i*.51,false)
   for(const g of parts){
    const v=g.geometry.attributes.position
    for(let j=0;j<v.count;j+=7){
     p.fromBufferAttribute(v,j).applyMatrix4(g.matrixWorld)
     if(p.y>kiteClearance(p.x,p.z))assert.fail(g.name+' escaped the obstruction map')
    }
   }
   for(let k=0;k<parts.length;k+=3){
    p.set(0,0,-6).applyMatrix4(parts[k+1].matrixWorld)
    q.set(0,1,0).applyMatrix4(parts[k+2].matrixWorld)
    assert.ok(p.distanceTo(q)<1e-5)
   }
  }
  assert.notDeepEqual(parts.map(m=>m.matrixWorld),start)
  Object.defineProperty(b,'reduced',{value:{matches:true}})
  pose(b,0,true)
  const held=parts.map(m=>m.matrixWorld.clone())
  pose(b,12,true)
  assert.deepEqual(parts.map(m=>m.matrixWorld),held)
 }finally{a.dispose();b.dispose()}
})
