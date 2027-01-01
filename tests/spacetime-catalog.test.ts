import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import test from 'node:test'
import {chapters,families,chapter,chapterNumber,seconds,speeds,neighbour,arrivalAt,linkForScene} from '../src/expedition/spacetime/catalog'
import {flightShaders} from '../scripts/webgpu/library.mjs'
import {signature} from '../src/webgpu/signature.js'

const root=fileURLToPath(new URL('../',import.meta.url))
const sources=readFileSync(new URL('../public/sources.html',import.meta.url),'utf8')

test('spacetime catalog has four groups and sixteen uniquely addressable journeys',()=>{
 assert.equal(families.length,4)
 assert.equal(chapters.length,16)
 assert.equal(new Set(chapters.map(entry=>entry.id)).size,chapters.length)
 for(const entry of chapters){
  assert.equal(chapter(entry.id),entry)
  assert.ok(Number.isInteger(entry.family)&&entry.family>=0&&entry.family<families.length,entry.id)
 }
 assert.equal(chapter('missing'),undefined)
})

test('chapter numbering and neighbours preserve the circular sequence',()=>{
 assert.deepEqual(chapters.map(chapterNumber),chapters.map((_,i)=>String(i+1).padStart(2,'0')))
 for(let i=0;i<chapters.length;i++){
  const entry=chapters[i]
  assert.equal(neighbour(entry.id,1),chapters[(i+1)%chapters.length])
  assert.equal(neighbour(entry.id,-1),chapters[(i+chapters.length-1)%chapters.length])
  for(const offset of [-33,-17,-16,0,16,17,33]){
   const expected=(i+offset%chapters.length+chapters.length)%chapters.length
   assert.equal(neighbour(entry.id,offset),chapters[expected])
  }
 }
 assert.equal(seconds,20)
 assert.deepEqual(speeds,[.25,.5,1,2,4])
})

test('hero positions are valid seek points and seek parsing rejects invalid positions',()=>{
 for(const entry of chapters){
  assert.ok(Number.isFinite(entry.hero)&&entry.hero>=0&&entry.hero<=1,entry.id)
  const seek=Number(entry.hero.toFixed(4))
  assert.equal(arrivalAt(entry.hero.toFixed(4)),seek,entry.id)
 }
 assert.equal(arrivalAt('0'),0)
 assert.equal(arrivalAt('1'),1)
 assert.equal(arrivalAt(null),undefined)
 assert.equal(arrivalAt('  '),undefined)
 for(const value of ['-0.001','1.001','NaN','Infinity','not-a-position'])assert.equal(arrivalAt(value),undefined,value)
})

test('every journey has a matching sourced entry in the public reference',()=>{
 const listedIds=[...sources.matchAll(/<li\s+id="theory-([^"]+)"/g)].map(match=>match[1]).sort()
 const catalogIds=chapters.map(entry=>entry.id).sort()
 assert.deepEqual(listedIds,catalogIds)

 for(const entry of chapters){
  const item=sources.match(new RegExp(`<li\\s+id="theory-${entry.id}">([\\s\\S]*?)<\\/li>`))
  assert.ok(item,`source entry for ${entry.id}`)
  assert.match(item[1],new RegExp(`href="\\./\\?spacetime=${entry.id}&amp;renderer=webgpu"`),`source link for ${entry.id}`)
  assert.match(item[1],/href="https?:\/\//,`external reference for ${entry.id}`)
 }
})

test('flight chart opens all sixteen journeys in Pilot at their captured positions',()=>{
 const file=readFileSync(new URL('../public/spacetime-chart.pdf',import.meta.url),'latin1')
 assert.match(sources,/href="spacetime-chart\.pdf"/)
 const targets=[...file.matchAll(/\/URI\s*\((https:\/\/arizzi74\.github\.io\/perilune\/play\/\?spacetime=[^)]+)\)/g)]
 const routes=new Map<string,URLSearchParams>()
 for(const [,target] of targets){
  const params=new URL(target).searchParams
  routes.set(params.get('spacetime')!,params)
 }
 assert.equal(routes.size,chapters.length)
 for(const scene of chapters){
  const params=routes.get(scene.id)
  assert.ok(params,scene.id)
  assert.equal(arrivalAt(params.get('at')),scene.hero)
  assert.equal(params.get('pilot'),'1')
  assert.match(params.get('vehicle')!,/^(lyra|aurora|asterion)$/)
 }
})

test('each catalog ID resolves to scene GLSL and a compatible WebGPU signature record',()=>{
 // flightShaders builds registry records and signatures; this intentionally does not invoke the shader compiler.
 const registry=flightShaders(root)
 const vertex=readFileSync(new URL('../src/view/fold.vert',import.meta.url),'utf8')
 const sky=readFileSync(new URL('../src/expedition/spacetime/sky.glsl',import.meta.url),'utf8')
 const film=readFileSync(new URL('../src/expedition/spacetime/film.glsl',import.meta.url),'utf8')

 for(const entry of chapters){
  const scene=readFileSync(new URL(`../src/expedition/spacetime/scenes/${entry.id}.glsl`,import.meta.url),'utf8')
  assert.ok(scene.trim(),`nonempty GLSL scene for ${entry.id}`)
  const name=`spacetime-${entry.id}`
  const record=registry.get(name)
  assert.ok(record,`registered program for ${entry.id}`)
  assert.equal(record.vertex,vertex,`${name} vertex source`)
  assert.equal(record.fragment,[sky,scene,film].join('\n'),`${name} fragment source`)
  assert.equal(record.points,false,`${name} draw mode`)
  assert.deepEqual(record.defines,{PERILUNE_NATIVE:1},`${name} defines`)
  assert.equal(record.id,signature(record.vertex,record.fragment,{},record.points),`${name} signature`)
 }
})

test('scene share links retain only supported context and serialize seek state safely',()=>{
 const entry=chapters[0]
 const link=linkForScene(
  'https://perilune.example/flight.html?vehicle=aurora&renderer=webgpu&mission=moonshot&spacetime=old&at=0.7&ship=1&token=secret#crew',
  entry,.314159,false
 )
 assert.equal(link.origin,'https://perilune.example')
 assert.equal(link.pathname,'/flight.html')
 assert.equal(link.hash,'')
 assert.deepEqual([...link.searchParams.keys()],['vehicle','renderer','spacetime','at','ship'])
 assert.equal(link.searchParams.get('vehicle'),'aurora')
 assert.equal(link.searchParams.get('renderer'),'webgpu')
 assert.equal(link.searchParams.get('spacetime'),entry.id)
 assert.equal(link.searchParams.get('at'),'0.3142')
 assert.equal(link.searchParams.get('ship'),'0')
 for(const stale of ['mission','token'])assert.equal(link.searchParams.has(stale),false)

 const withShip=linkForScene('https://perilune.example/?ship=0&unknown=keep-out',entry,.625,true)
 assert.equal(withShip.searchParams.get('spacetime'),entry.id)
 assert.equal(withShip.searchParams.get('at'),'0.6250')
 assert.equal(withShip.searchParams.has('ship'),false)
 assert.equal(withShip.searchParams.has('unknown'),false)
})
