import test from 'node:test'
import assert from 'node:assert/strict'
import {imperiumWorlds,imperiumById} from '../src/imperium/worlds'
import {imperiumSources} from '../src/imperium/sources'
import {addedIds} from '../src/sim/solar'
import survey from '../src/sim/survey-data.json'

const fold=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'')

test('Each Imperial landing, artifact and search spelling identifies one world',()=>{
 const existing=new Set<string>(['sun','earth','moon','jupiter','io','europa','ganymede','callisto','sol','kepler',
  'miller','mann','edmunds','gargantua',...addedIds,...Object.keys(survey.stars),...Object.keys(survey.planets)])
 const names=new Map<string,string>()
 assert.equal(imperiumById.size,imperiumWorlds.length)
 assert.ok(imperiumWorlds.length>=240)
 for(const w of imperiumWorlds){
  assert.match(w.id,/^[a-z][a-z0-9]*$/)
  assert.ok(!existing.has(w.id),w.id)
  assert.equal(imperiumById.get(w.id),w)
  for(const name of [w.id,w.name,...w.aliases]){
   const key=fold(name)
   assert.ok(key)
   assert.equal(names.get(key)??w.id,w.id,name)
   names.set(key,w.id)
  }
  for(const value of [w.site,w.artifact,w.description])assert.ok(value.trim(),w.id)
 }
 for(const field of ['site','artifact','description'] as const){
  assert.equal(new Set(imperiumWorlds.map(w=>w[field])).size,imperiumWorlds.length,field)
 }
 for(const [name,id] of Object.entries({Dune:'arrakis',Rakis:'arrakis',Gammu:'giedi',Dan:'caladan',
  Xuttuh:'ix','Rodale IX':'ix','Wallach IX':'wallach',Enfiel:'enfeil',Tlulax:'tleilax',Krlln:'krelln'})){
  assert.equal(names.get(fold(name)),id,name)
 }
})

test('Model parameters support surface flight and parented satellite landings',()=>{
 for(const w of imperiumWorlds){
  const check=(n:number,min:number,max:number)=>assert.ok(n>=min&&n<=max,w.id+' '+n)
  check(w.dayHours,13,100)
  check(w.temperature,170,420)
  assert.match(w.color,/^#[a-f0-9]{6}$/i)
  if(w.parent){
   const parent=imperiumById.get(w.parent)!
   assert.ok(parent&&!parent.parent&&parent.star===w.star,w.id)
   check(w.radiusKm,700,2050)
   check(w.gravity,.1,.32)
   check(w.pressure,0,50)
  }else if(w.gasGiant){
   check(w.radiusKm,18000,45000)
   check(w.gravity,.6,1.6)
   assert.equal(w.pressure,100000)
   assert.match(w.description,/platform/)
  }else{
   check(w.gravity,.45,1.45)
   check(w.radiusKm,3200,9500)
   if(w.pressure!==0)check(w.pressure,3000,270000)
  }
  const centrifugal=w.radiusKm*1000*(2*Math.PI/(w.dayHours*3600))**2
  assert.ok(centrifugal<w.gravity*9.80665,w.id)
 }
 const moons=imperiumWorlds.filter(w=>w.parent==='arrakis')
 assert.deepEqual(moons.map(w=>w.id),['arvon','krelln'])
 assert.ok(moons[0].radiusKm<moons[1].radiusKm)
 assert.equal(new Set(imperiumWorlds.map(w=>w.biome)).size,10)
 assert.equal(new Set(imperiumWorlds.map(w=>w.artifactKind)).size,6)
})

test('Imperial provenance distinguishes the original books, later works and reconstructions',()=>{
 assert.equal(imperiumById.get('ix')?.source,'original')
 assert.equal(imperiumById.get('qelso')?.source,'expanded')
 assert.equal(imperiumById.get('draconis')?.source,'screen')
 assert.equal(imperiumById.get('krelln')?.source,'reference')
 assert.equal(new Set(imperiumSources.map(x=>x.url)).size,imperiumSources.length)
 for(const {title,url} of imperiumSources){
  assert.ok(title.trim())
  assert.equal(new URL(url).protocol,'https:')
 }
})
