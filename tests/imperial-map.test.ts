import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {imperialBodies,imperialIds,imperialRegion,isImperial,isImperialRegion,worldOf} from '../src/imperium/orbits'
import {imperialPortrait} from '../src/imperium/portraits'
import {B,Ephemeris,regionOf,regions,systems} from '../src/sim/world'
import {slot,JUNCTION} from '../src/sim/warp'
import {parkingAltitude} from '../src/sim/carrier'
import {validMapJump} from '../src/sim/map-jump'
import {gateMatches} from '../src/ui/heighliner-search'
import {chartRegions,imperialMatches,featuredSystems} from '../src/ui/map-imperium'
import {ChartImages,chartImageLimits} from '../src/ui/map-images'

test('Atlas and map searches resolve every world, alias and host star',()=>{
 for(const id of imperialBodies){
  const queries=isImperial(id)?[id,B[id].name,...worldOf(id).aliases]:[id,B[id].name]
  for(const q of queries)assert.ok(imperialMatches(q).some(m=>m.id===id&&m.rank===0),q)
 }
 for(const [q,id] of Object.entries({Gammu:'giedi',Xuttuh:'ix','Dune Ix':'ix',Rakis:'arrakis',Dan:'caladan',Enfiel:'enfeil',Canopus:'dsarrakis','Arrakis II':'arvon'})){
  assert.equal(imperialMatches(q)[0]?.id,id,q)
 }
 assert.deepEqual(imperialMatches(''),[])
 assert.ok(imperialMatches('a').length<20)
})

test('Interstellar charts mix featured destinations with real systems and retain local and selected systems once',()=>{
 const current=imperialRegion.arrakis,remote=imperialRegion.ix
 assert.deepEqual(views('sol'),[...regions,...featuredSystems])
 function views(...args:Parameters<typeof chartRegions>){
  const list=chartRegions(...args)
  assert.equal(new Set(list).size,list.length)
  for(const key of [...regions,...featuredSystems])assert.ok(list.includes(key))
  return list
 }
 assert.equal(views('sol',current)[0],current)
 assert.equal(views(current,imperialRegion.krelln)[0],current)
 assert.deepEqual(views(current,remote).slice(0,2),[remote,current])
 assert.equal(views(current,'sol').filter(isImperialRegion).length,featuredSystems.length)
 const away=imperialRegion.richese
 assert.deepEqual(views(away,imperialRegion.wallach).slice(0,2),[imperialRegion.wallach,away])
})
test('Station searches distinguish the local tunnel network from the Choir and ordinary destinations',()=>{
 assert.equal(gateMatches('gate')?.length,imperialIds.length+8)
 for(const [text,expected] of [['Arrakis Heighliner','arrakis'],['highliner over Ix','ix'],['gate at Gammu','giedi'],['Earth orbital station','earth']])assert.equal(gateMatches(text)?.[0],expected)
 assert.equal(gateMatches('Choir Gate'),undefined)
 assert.equal(gateMatches('Gammu'),undefined)
 assert.deepEqual(gateMatches('Deimos gate'),[])
})

test('All Imperial search results have working map portraits and valid named arrival slots',()=>{
 const e=new Ephemeris()
 for(const target of imperialBodies){
  for(const path of ['thumbs','globes'])assert.ok(existsSync('public/'+path+'/'+imperialPortrait(target)+'.webp'),target+' '+path)
  const {p,u}=slot(target,parkingAltitude(target,'pl01'),e,JUNCTION)
  assert.ok(validMapJump({target,p,u},e,JUNCTION,'pl01'),target)
 }
})

test('Browsing the Imperium bounds chart memory and keeps both route endpoints',()=>{
 for(const limit of Object.values(chartImageLimits)){
  const images=new ChartImages<string>(limit)
  images.set('earth','earth')
  for(const id of imperialIds)images.set(id,id)
  const endpoints=['arrakis','ix'] as const
  for(const key of endpoints)for(const id of systems[regionOf(key)].members)images.set(id,id)
  assert.equal(images.size,limit+1)
  assert.equal(images.get('earth'),'earth')
  for(const key of endpoints)for(const id of systems[regionOf(key)].members)assert.ok(images.has(id))
 }
})
