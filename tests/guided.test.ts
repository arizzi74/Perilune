import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {planFor,plans} from '../src/expedition/missions/plans'
import {Tracker} from '../src/expedition/missions/tracker'
import {Journal} from '../src/expedition/journal'
import {setService,repair,configure} from '../src/expedition/survival'
import {setAssist,stationJob} from '../src/expedition/fleet/orbit'
import {phaseToApollo,boardApollo,releaseEagle,launchEagle} from '../src/expedition/fleet/sortie'
import {binaryId} from '../src/expedition/briefing'
import {scenicPass} from '../src/expedition/optics/routes'

function mission(key:string){
 const f=new Flight(),notices:string[]=[],m=new Tracker(f,s=>notices.push(s))
 const plan=planFor(key)!
 m.start(plan);m.tick()
 assert.equal(m.run?.data.stamps.length,0,key)
 function step(){
  f.advance(.143);m.tick()
 }
 function fly(){
  const moving=()=>f.ap||f.s.sortie?.transfer||f.s.station?.assist
  assert.ok(moving(),f.events[0]?.text)
  for(let i=0;i<13500&&moving();i++)step()
  assert.ok(!moving()&&!f.s.destroyed,f.s.destroyed||f.events[0]?.text)
 }
 function done(){
  assert.equal(m.run?.status,'complete',m.status())
  assert.equal(m.records[0].id,key)
  assert.equal(m.records[0].stamps.length,plan.steps.length)
  assert.equal(new Set(m.records.map(r=>r.id)).size,m.records.length)
  const count=notices.length
  for(let i=0;i<5;i++)m.tick()
  assert.equal(notices.length,count)
  assert.ok(notices.at(-1)?.includes('complete'))
 }
 return {m,f,step,fly,done}
}

test('All guided launches begin on the first step and reset cleanly',()=>{
 assert.equal(new Set(plans.map(p=>p.id)).size,plans.length)
 for(const p of plans){
  const {f,m}=mission(p.id)
  assert.ok(m.active)
  f.reset('io')
  m.tick()
  assert.ok(!m.active)
 }
})
test('Earthrise validates a continuous conventional return to Earth',()=>{
 const {m,f,fly,done}=mission('moonshot')
 f.navigate('transfer','moon',100)
 fly()
 assert.equal(m.run?.data.stamps.length,2)
 f.navigate('return','earth')
 fly();done()
 assert.match(m.records[0].stamps.at(-1)!.reading,/g peak/)
})
test('A jump cannot earn a conventional mission or alter earlier records',()=>{
 const {f,m,fly}=mission('moonshot')
 f.navigate('warp','moon')
 fly()
 assert.equal(m.run?.status,'failed')
 assert.ok(!m.records.length)
})
test('Station supply requires real docking, cargo, repair, assembly and separation',()=>{
 const {f,m,fly,done}=mission('dock')
 setAssist(f,true);f.setRate(5);fly()
 stationJob(f,'assemble');m.tick()
 assert.equal(m.run?.data.stamps.length,1)
 for(const action of ['deliver','repair','assemble','undock'] as const){stationJob(f,action);m.tick()}
 done()
})
test('An assisted, non-jump Apollo flight keeps its checklist after staging',()=>{
 const {f,m,fly,done}=mission('eagle')
 releaseEagle(f);m.tick()
 f.navigate('land','moon');fly()
 launchEagle(f);fly()
 phaseToApollo(f);fly()
 setAssist(f,true);f.setRate(5);fly()
 boardApollo(f);m.tick()
 done()
})
test('The carrier releases a lander then picks it up after an Io EVA',()=>{
 const {f,m,fly,done}=mission('carrier')
 m.tick({deck:true})
 f.deployLander();m.tick()
 f.navigate('land','io');fly()
 m.tick({feet:true})
 f.navigate('launch','io');fly()
 f.rendezvousCarrier();fly()
 f.recoverLander();m.tick()
 done()
})
test('Two suns can be surveyed from orbit, the surface and orbit again',()=>{
 const {f,m,fly,done}=mission('twins')
 f.navigate('warp',binaryId);fly()
 f.navigate('land',binaryId);fly()
 m.tick({feet:true})
 f.navigate('launch',binaryId);fly()
 done()
})
test('Polar progress is determined by the actual sun and dipole angle after each jump',()=>{
 const {f,m,step,fly,done}=mission('polar')
 let target=1
 for(const pass of ['sunrise','aurora','polar'] as const){
  f.navigate('warp','earth',undefined,undefined,scenicPass(f.e,pass))
  fly()
  for(let j=0;j<600&&m.run!.data.stamps.length<target;j++)step()
  assert.equal(m.run!.data.stamps.length,target++,pass)
 }
 done()
})
test('A diving probe has to scan all three sites before returning',()=>{
 const {m,done}=mission('rift')
 m.tick({feet:true});m.tick({feet:true,rift:0})
 m.tick({feet:true,rift:2});m.tick({cabin:true})
 assert.equal(m.run?.data.stamps.length,2)
 m.tick({feet:true,rift:3});m.tick({cabin:true})
 done()
})
test('Leak repair requires containment, a spacewalk and a restored hull',()=>{
 const {f,m,done}=mission('repair')
 setService(f,'isolate');m.tick()
 m.tick({outside:true})
 repair(f,'hull',1);m.tick({outside:true})
 m.tick({cabin:true});done()
 m.start(planFor('repair')!)
 configure(f.s,false);m.tick()
 assert.equal(m.run?.status,'failed')
})
test('The remote probe cannot complete the crewed horizon crossing',()=>{
 const {m,f,step,fly,done}=mission('signal')
 m.tick({probe:true});m.tick({probe:true,signalLost:true})
 assert.equal(m.run?.data.stamps.length,2)
 f.enterHorizon('cygnus');fly()
 for(let j=0;j<260&&!f.falling?.crossed;j++)step()
 assert.ok(f.falling?.crossed)
 done()
})
test('Jupiter returns every pressure reading before losing the capsule',()=>{
 const {m,f,step,done}=mission('storm')
 for(let j=0;j<16000&&m.active&&!f.s.destroyed;j++)step()
 assert.ok(!f.s.destroyed,f.s.destroyed)
 done()
})
test('A checkpoint restores observed mission progress and rejects invalid records',()=>{
 const {f,m}=mission('repair')
 const j=new Journal(f,m)
 setService(f,'isolate');m.tick();assert.ok(j.save())
 m.tick({outside:true})
 assert.equal(m.run?.data.stamps.length,2)
 f.reset('earth');m.tick()
 assert.ok(j.load(j.saves[0].id));assert.equal(m.run?.data.stamps.length,1)
 assert.equal(m.run?.plan.id,'repair')
 m.resume({id:'repair',stamps:[{time:NaN,reading:'bad'}],started:1})
 assert.ok(!m.run)
 m.resume({id:'constructor',stamps:[],started:0})
 assert.ok(!m.run)
})
