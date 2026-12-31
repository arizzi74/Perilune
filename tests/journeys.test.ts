import '../scripts/terrain'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {journeys,journeyPicture} from '../src/imperium/journeys'
import {stageJourney,matchingJourneys} from '../src/expedition/journey'
import {planFor} from '../src/expedition/missions/plans'
import {Tracker} from '../src/expedition/missions/tracker'
import {Journal} from '../src/expedition/journal'

test('Journey cards start distinct playable flights and keep unrelated gate pairs',()=>{
 assert.equal(new Set(journeys.map(j=>j.id)).size,journeys.length)
 const f=new Flight()
 for(const j of journeys){
  assert.ok(existsSync('public/'+journeyPicture(j)),j.id)
  assert.ok(existsSync('public/imperium/'+j.portrait+'.webp'),j.id)
  f.paused=true
  f.liners.connect('earth','mars')
  assert.ok(stageJourney(f,j))
  assert.equal(f.paused,false)
  assert.equal(f.s.vehicle,j.vehicle)
  assert.equal(f.liners.links.earth,'mars')
  assert.equal(f.s.primary,j.from??j.world)
  if(j.mode==='heighliner'){
   assert.ok(f.liners.pilot?.auto)
   assert.equal(f.liners.pilot.to,j.world)
   for(let i=0;i<320&&f.liners.pilot?.auto;i++)f.advance(.14)
   assert.equal(f.s.primary,j.world)
  }else{
   const p=f.port!
   assert.equal(p.id,j.world)
   assert.equal(p.lighting,j.light??'day')
   assert.equal(p.district.id,j.district??'shield')
   if(j.mode==='hunt')assert.ok(p.offPad&&p.hunt?.age===0)
   else if(j.mode==='lift')assert.ok(p.landed&&p.lift?.moving)
   else{
    assert.equal(p.auto,j.mode==='flyby')
    const start=p.range
    for(let i=0;i<25;i++)f.advance(.14)
    assert.ok(p.range<start)
   }
  }
 }
})

function landed(id:'vernii'|'thumper'){
 const f=new Flight(),m=new Tracker(f)
 m.start(planFor(id)!)
 const p=f.port!
 m.tick({feet:true,cabin:true,viewedWorks:true})
 assert.equal(m.target?.action,'port/land')
 p.guide()
 for(let n=0;n<1500&&!p.landed;n++)f.advance(.14)
 assert.ok(p.landed)
 m.tick({cabin:true})
 assert.equal(m.run?.data.stamps.length,1)
 return {m,f,p}
}
test('Vernii requires a complete lift ride, a survey on foot, reboarding and return to the surface',()=>{
 const {m,f,p}=landed('vernii')
 const ride=()=>{
  assert.equal(m.target?.action,'port/vernii')
  assert.ok(p.useLift())
  for(let n=0;n<500&&p.lift?.moving;n++){f.advance(.14);m.tick({cabin:true})}
 }
 m.tick({feet:true,viewedWorks:true})
 assert.equal(m.run?.data.stamps.length,1)
 ride()
 assert.equal(p.depth,960)
 assert.equal(m.target?.action,'spacewalk')
 m.tick({feet:true})
 m.tick({cabin:true})
 assert.equal(m.run?.data.stamps.length,3)
 m.tick({feet:true,viewedWorks:true})
 assert.equal(m.run?.data.stamps.length,4)
 m.tick({cabin:true})
 assert.equal(m.run?.data.stamps.length,5)
 ride()
 assert.equal(p.depth,0)
 assert.equal(m.run?.status,'complete')
})
test('Fremen ruins mission waits for deliberate thumper use and reboarding',()=>{
 const {m,p}=landed('thumper')
 assert.equal(p.district.id,'ruins')
 m.tick({feet:true})
 m.resume(m.checkpoint())
 m.tick({cabin:true})
 assert.equal(m.run?.data.stamps.length,2)
 assert.equal(p.thumperAge,-1)
 assert.ok(p.startThumper())
 m.tick({feet:true})
 assert.equal(m.run?.data.stamps.length,3)
 m.tick({cabin:true})
 assert.equal(m.run?.status,'complete')
})

test('Aliases, landing districts and on-foot activities lead to the relevant flight',()=>{
 assert.equal(matchingJourneys('').worlds.length,240)
 assert.equal(matchingJourneys('Dune').worlds.length,240)
 assert.equal(matchingJourneys('Rakis').worlds[0].id,'arrakis')
 assert.equal(matchingJourneys('Ix').trips[0].id,'vernii')
 assert.equal(matchingJourneys('Ix').missions[0].id,'vernii')
 assert.equal(matchingJourneys('Arrakis palace').district,'palace')
 assert.equal(matchingJourneys('Arrakis palace').trips[0].id,'palace')
 assert.equal(matchingJourneys('Windtrap field').district,'ruins')
 assert.equal(matchingJourneys('Windtrap field').missions[0].id,'thumper')
 const sample=matchingJourneys('thumper')
 assert.equal(sample.trips.length,0)
 assert.equal(sample.missions[0].id,'thumper')
 assert.equal(sample.worlds[0].id,'arrakis')
})

test('An in-progress lift ride restores at depth with the mission checklist',()=>{
 const {m,f,p}=landed('vernii')
 const journal=new Journal(f,m)
 assert.ok(p.useLift())
 for(let i=0;i<120;i++)f.advance(.14)
 assert.ok(p.lift?.moving)
 m.tick({cabin:true})
 assert.ok(journal.save())
 const depth=p.depth
 f.reset('io')
 m.tick()
 assert.ok(journal.load(journal.saves[0].id))
 assert.equal(f.port?.depth,depth)
 assert.equal(m.target?.action,'port/vernii')
 f.paused=false
 for(let i=0;i<500&&f.port?.lift?.moving;i++)f.advance(.14)
 m.tick({cabin:true})
 assert.equal(m.target?.action,'spacewalk')
})

test('All ten pre-expansion records survive earning a new flight card',()=>{
 const old=['moonshot','dock','storm','rift','repair','eagle','carrier','twins','polar','signal']
 const key='perilune.missions.1',values=new Map<string,string>()
 const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 const shelf=old.map(id=>({id,started:1,completed:2,stamps:planFor(id)!.steps.map((s,i)=>({time:i,reading:s.title}))}))
 values.set(key,JSON.stringify(shelf))
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v)
 }})
 try{
  const {m,f,p}=landed('thumper')
  assert.deepEqual(m.records,shelf)
  m.tick({feet:true});p.startThumper();m.tick({feet:true});m.tick({cabin:true})
  const restored=new Tracker(f)
  assert.equal(restored.records[0].id,'thumper')
  assert.deepEqual(restored.records.slice(1),shelf)
 }finally{
  if(prior)Object.defineProperty(globalThis,'localStorage',prior)
  else Reflect.deleteProperty(globalThis,'localStorage')
 }
})
