// Run from the source directory with node --import tsx scripts/imperium-audit.ts.
// Exercise real scene geometry and local flight logic without a GPU.
import * as T from 'three'
import {strict as assert} from 'node:assert'
import {districts} from '../src/imperium/districts'
import {imperialIds,worldOf} from '../src/imperium/orbits'
import {stagePort} from '../src/imperium/approach'
import {Flight} from '../src/sim/flight'
import {duneVehicles} from '../src/sim/vehicles'
import {ImperiumSite} from '../src/view/imperium'

const names=process.argv.slice(2)
const ids=names.length?imperialIds.filter(id=>names.includes(id)):imperialIds
for(const name of names)assert.ok(ids.find(id=>id===name),'No site named '+name)
const results:{id:string,triangles:number,draws:number,seconds:number}[]=[]
const start=performance.now()
let failed=0
for(const id of ids){
 const world=worldOf(id)
 for(const place of id==='arrakis'?districts:districts.slice(0,1)){
  const key=id==='arrakis'?id+'-'+place.id:id
  const site=new ImperiumSite(world,undefined,place.id)
  try{
   site.update(9.7,new T.Vector3(0,91,340),false)
   site.group.updateMatrixWorld(true)
   let draws=0,triangles=0
   site.group.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const g=o.geometry as T.BufferGeometry
    const points=g.getAttribute('position')
    assert.ok(o.matrixWorld.elements.every(Number.isFinite),key+' invalid transform '+o.name)
    if(o instanceof T.InstancedMesh){
     for(let i=0;i<o.count*16;i++)if(!Number.isFinite(o.instanceMatrix.array[i]))assert.fail(key+' invalid instance '+o.name)
    }
    const solid=o.parent===site.group&&['alloy','stone','rock','trees'].includes(o.name)
    for(let i=0;i<points.count;i++){
     const x=points.getX(i),y=points.getY(i),z=points.getZ(i)
     if(!Number.isFinite(x+y+z))assert.fail(key+' invalid vertex '+o.name)
     if(solid&&y>1&&(x*x+z*z<142**2||Math.abs(x)<220&&z>=0))assert.fail(key+' '+o.name+' obstructs the approach at '+[x,y,z])
    }
    if(!o.visible)return
    triangles+=(g.index?.count??points.count)*(o.count??1)/3
    draws++
   })
   assert.ok(triangles>=1000&&site.landmark.z< -142,key+' missing scenery')
   const f=new Flight()
   stagePort(f,id,duneVehicles[results.length%duneVehicles.length],'day',place.id)
   const p=f.port!
   p.heightAt=(x,z)=>site.heightAt(x-place.x,z)
   p.guide()
   let low=Infinity
   for(let i=0;!p.landed&&i<360;i++){
    f.advance(.25)
    if(p.range<680){
     low=Math.min(low,p.p.y)
     assert.ok(p.p.y-low<4,key+' climbed on final at '+p.range)
    }
   }
   assert.ok(p.landed&&!f.s.destroyed&&p.range<1&&p.touchdown<1.6,key+' landing failed at '+p.p.toArray())
   results.push({id:key,triangles,draws,seconds:p.elapsed})
   if(results.length%20===0)console.log('Verified',results.length,'sites, latest',key)
  }catch(e){failed++;console.error(key,e instanceof Error?e.message:e)}
  finally{site.dispose()}
 }
}
const max=(prop:'triangles'|'draws'|'seconds')=>results.toSorted((a,b)=>b[prop]-a[prop])[0]
console.log({worlds:ids.length,sites:results.length,failed,runtime:Math.round((performance.now()-start)/1000),
 mostGeometry:max('triangles'),mostDraws:max('draws'),longest:max('seconds')})
if(failed)process.exitCode=1
