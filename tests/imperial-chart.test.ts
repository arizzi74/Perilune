import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {worldOf} from '../src/imperium/orbits'
import {districts} from '../src/imperium/districts'
import {ImperiumSite} from '../src/view/imperium'
import {buildChart,chartBuffers} from '../src/view/imperium/scenery-build'
import {installWeathering} from '../src/view/imperium/site'
import {PortTerrain} from '../src/view/imperium/terrain-grid'

test('A transferred landing chart keeps the same buildings, roof heights, shadows, animations and terrain',()=>{
 for(const id of ['arrakis','ix'] as const){
  const sun=new T.Vector3(-.2,.43,.81).normalize()
  const w=worldOf(id),packet=buildChart({id,low:true,sun})
  // A real worker owns its own texture bank. Do not detach the Node
  // runtime's shared data textures when emulating a separate realm.
  packet.textures=packet.textures.map(a=>a.slice()) as typeof packet.textures
  const chart=structuredClone(packet,{transfer:chartBuffers(packet)})
  assert.equal(packet.cities[0].roof.byteLength,0)
  assert.equal(packet.grid[0].positions.byteLength,0)
  assert.equal(chart.cities.length,id==='arrakis'?3:1)
  installWeathering(chart.textures)
  const grid=new PortTerrain(w,true,new T.ShaderMaterial(),chart.grid)
  assert.equal(grid.tiles.length,chart.grid.length)
  assert.equal(grid.tiles[0].geometry.attributes.position.array,chart.grid[0].positions)
  grid.dispose()
  for(const [i,city] of chart.cities.entries()){
   const place=districts[i].id
   const cold=new ImperiumSite(w,sun,place),warm=new ImperiumSite(w,sun,place,city)
   try{
    assert.deepEqual(cold.landmark,warm.landmark)
    assert.deepEqual(cold.sunDepth,warm.sunDepth)
    for(let x=-1700;x<1700;x+=79)for(let z=-1730;z<930;z+=53)assert.equal(cold.heightAt(x,z),warm.heightAt(x,z))
    const sample=(site:ImperiumSite)=>{
     site.update(13.875,new T.Vector3(430,125,649),false)
     site.group.updateMatrixWorld(true)
     const records:unknown[]=[]
     site.group.traverse(g=>{
      const mesh=g instanceof T.Mesh?g:undefined
      records.push([g.name,g.visible,...g.matrixWorld.elements,mesh?.geometry.attributes.position.count])
     })
     return records
    }
    assert.deepEqual(sample(cold),sample(warm))
   }finally{cold.dispose();warm.dispose()}
  }
 }
})
