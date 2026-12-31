import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ids} from '../src/sim/world'
import {isGalaxyBody,type GalaxyId} from '../src/expedition/galaxy/ids'
import {ChartImages,chartImageLimits} from '../src/ui/map-images'

test('generated image eviction follows usage and preserves the entire static catalog',()=>{
 const images=new ChartImages<string>(2)
 const catalog=ids.filter(id=>!isGalaxyBody(id))
 for(const id of catalog)images.set(id,id)
 images.set('mw1a','A').set('mw2a','B')
 assert.equal(images.get('mw1a'),'A')
 images.set('mw3a','C')
 assert.ok(!images.has('mw2a'))
 images.set('mw1a','updated').set('mw4a','D')
 assert.ok(!images.has('mw3a'))
 assert.equal(images.get('mw1a'),'updated')
 assert.equal(images.size,catalog.length+2)
 for(const id of catalog)assert.equal(images.get(id),id)
 images.clear()
 images.set('mw2a','B').set('mw3a','C')
 assert.equal(images.size,2)
})

test('both endpoint systems fit in each cache after a long chart session',()=>{
 const route:GalaxyId[]=[]
 for(const n of [100,101]){
  route.push(`mw${n}a`,`mw${n}b`)
  for(let i=1;i<=7;i++)route.push(`mw${n}w${i}`)
 }
 for(const limit of Object.values(chartImageLimits)){
  const images=new ChartImages<string>(limit)
  for(let n=1;n<100;n++)images.set(`mw${n}a`,'earlier')
  for(const id of route)images.set(id,id)
  for(let n=0;n<6;n++)for(const id of route)assert.equal(images.get(id),id)
  assert.equal(images.size,limit)
 }
})
