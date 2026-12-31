import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {PortTerrain} from '../src/view/imperium/terrain-grid'
import {districts} from '../src/imperium/districts'
import {worldOf} from '../src/imperium/orbits'

test('Filtering an approach removes off-screen terrain while all three landing sites retain sealed, identical borders',()=>{
 const world=worldOf('arrakis')
 for(const low of [true,false]){
  const m=new T.ShaderMaterial(),grid=new PortTerrain(world,low,m)
  const shared=new Map<string,number[]>(),found=new Set<number>()
  let all=0,edges=0
  for(const tile of grid.tiles){
   const g=tile.geometry,pos=g.getAttribute('position'),normal=g.getAttribute('normal')
   assert.ok(g.index!.array instanceof Uint16Array&&pos.count<65536)
   all+=g.index!.count/3
   const box=g.boundingBox!
   for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    if(z===0&&districts.some(d=>d.x===x)){
     assert.ok(Math.abs(y+1.3+x*x/(world.radiusKm*2000))<.00001)
     found.add(x)
    }
    if(x!==box.min.x&&x!==box.max.x&&z!==box.min.z&&z!==box.max.z)continue
    const key=x+'/'+z,vertex=[y,normal.getX(i),normal.getY(i),normal.getZ(i)]
    const previous=shared.get(key)
    if(previous){edges++;assert.deepEqual(vertex,previous)}else shared.set(key,vertex)
   }
  }
  assert.equal(found.size,3)
  assert.ok(edges>1000)
  for(const site of districts){
   const c=new T.PerspectiveCamera(47,1.78,.23,72000)
   c.position.set(site.x,14,66)
   c.lookAt(site.x,1,0);c.updateMatrixWorld()
   grid.update(c)
   let drawn=0,deck=false
   for(const tile of grid.tiles)if(tile.visible){
    drawn+=tile.geometry.index!.count/3
    const b=tile.geometry.boundingBox!
    if(site.x>=b.min.x&&site.x<=b.max.x&&b.min.z<=0&&b.max.z>=0)deck=true
   }
   assert.ok(deck)
   assert.ok(drawn/all<.62,site.name+' '+drawn+' of '+all)
  }
  grid.dispose()
  assert.equal(grid.group.children.length,0)
 }
})

