import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {vehicleIds} from '../src/sim/vehicles'
import {destinations} from '../src/sim/catalog'
import {beginRescue} from '../src/expedition/fleet/rescue'
import {stationIds,startStation} from '../src/expedition/fleet/orbit'
import {startSortie,releaseEagle} from '../src/expedition/fleet/sortie'
import {Journal} from '../src/expedition/journal'
import {Tracker} from '../src/expedition/missions/tracker'
import {plans} from '../src/expedition/missions/plans'
import {configure} from '../src/expedition/survival'
import {placeSite,sites} from '../src/expedition/sites'
import {reviewCheckpoint,writeFlightFile,readFlightFile,maxFlightFile} from '../src/expedition/flight-file'

function copy(f:Flight,j=new Journal(f)){
 const where=[f.s.vehicle,f.d.id,f.phase].join(' · ')
 // Entry presets start under active guidance, which is not resumable.
 if(f.ap){assert.equal(j.save(),false);f.cancel()}
 assert.ok(j.canSave,where)
 const checkpoint={state:f.snapshot(),site:f.surfacePoint}
 assert.ok(reviewCheckpoint(checkpoint),where)
 assert.ok(j.save())
 j.add('private note')
 const file=j.file(j.saves[0].id)
 assert.ok(file,where)
 assert.ok(!file.data.includes('private note'))
 assert.ok(file.data.length<maxFlightFile)
 assert.equal(file.name.endsWith('.json'),true)
 const g=new Flight('moon','soyuz'),m=new Tracker(g,()=>{}),b=new Journal(g,m)
 assert.ok(b.save());b.add('leave me alone')
 const snap=g.snapshot(),rows=b.rows.slice(),saves=b.saves.slice()
 assert.ok(b.offer(file.data),where)
 assert.ok(b.pending,where)
 assert.equal(b.pending.location,f.d.b.name)
 assert.equal(b.pending.phase,f.phase)
 assert.equal(b.pending.at,f.elapsed)
 assert.deepEqual(g.snapshot(),snap)
 assert.ok(b.load('file'),where)
 assert.ok(g.paused)
 assert.equal(g.s.burn,0)
 assert.equal(g.d.id,f.d.id)
 assert.equal(g.scenario,f.scenario)
 assert.deepEqual(g.surfacePoint,f.surfacePoint)
 assert.ok(g.s.p.distanceTo(f.s.p)<1e-8)
 assert.ok(g.s.u.distanceTo(f.s.u)<1e-8)
 assert.equal(g.target,f.target)
 assert.equal(g.time,f.time)
 assert.equal(g.clockLag,f.clockLag)
 assert.equal(g.shipTime,f.shipTime)
 assert.equal(g.s.vehicle,f.s.vehicle)
 assert.equal(g.s.prop,f.s.prop)
 assert.equal(g.s.station?.id,f.s.station?.id)
 assert.equal(g.s.rescue?.crew,f.s.rescue?.crew)
 assert.equal(g.s.services?.crew,f.s.services?.crew)
 assert.equal(g.s.sortie?.phase,f.s.sortie?.phase)
 assert.equal(g.carrier?.vehicle,f.carrier?.vehicle)
 assert.deepEqual(b.saves,saves)
 assert.deepEqual(b.rows,rows)
 assert.equal(b.pending,undefined)
 return {g,m}
}
test('Flight files round-trip all named orbits, fleet, visible surfaces and storm descent',()=>{
 for(const id of destinations)copy(new Flight(id))
 for(const id of vehicleIds){
  const f=new Flight('earth',id)
  configure(f.s,true)
  f.advance(.14)
  copy(f)
 }
 for(const s of sites){
  const f=new Flight()
  placeSite(f,s.id)
  copy(f)
 }
 for(const scenario of ['earth-entry','jupiter-entry','saturn-storm','neptune-storm'] as const)copy(new Flight(scenario))
})
test('Station, rescue, carrier operations and separated Apollo stages retain their state',()=>{
 for(const id of stationIds){
  const f=new Flight()
  startStation(f,id)
  assert.ok(f.s.station)
  copy(f)
 }
 const lunar=new Flight()
 startSortie(lunar)
 copy(lunar)
 releaseEagle(lunar)
 assert.equal(lunar.s.vehicle,'eagle')
 copy(lunar)
 const carrier=new Flight('io','galactica')
 carrier.deployLander()
 assert.equal(carrier.s.vehicle,'pl01')
 copy(carrier)
 const rescue=new Flight()
 beginRescue(rescue)
 assert.ok(rescue.s.rescue)
 copy(rescue)
})
test('All active mission checklists can move to a new browser',()=>{
 for(const plan of plans){
  const f=new Flight(),m=new Tracker(f,()=>{})
  m.start(plan);m.tick()
  const journal=new Journal(f,m)
  // Suspensor controls are not part of a flight file. Touchdown is the
  // first resumable state of a local landing mission.
  if(plan.port){
   assert.equal(journal.save(),false)
   assert.equal(reviewCheckpoint({state:f.snapshot(),mission:m.checkpoint()}),undefined)
   f.port!.guide()
   for(let i=0;i<320&&!f.s.onGround;i++)f.advance(.5)
   m.tick()
   assert.equal(m.checkpoint()?.stamps.length,1)
   assert.equal(reviewCheckpoint({state:f.snapshot(),mission:{...m.checkpoint()!,id:plan.port==='ix'?'thumper':'vernii'}}),undefined)
  }
  const run=copy(f,journal)
  if(plan.port)assert.equal(run.g.port?.id,plan.port)
  assert.equal(run.m.run?.plan.id,plan.id)
  assert.deepEqual(run.m.run?.data,m.run?.data)
 }
})
test('A damaged or unsupported file cannot alter a flight or leave a stale preview available',()=>{
 const f=new Flight(),j=new Journal(f)
 const state=f.snapshot(),valid=writeFlightFile({state})
 assert.ok(j.offer(valid));const before=f.snapshot()
 for(const input of ['','not json','"busy"','null','[]',valid+' '.repeat(maxFlightFile),valid.replace('"version": 1','"version": 200')]){
  assert.equal(j.offer(input),false)
  assert.equal(j.load('file'),false)
  assert.deepEqual(f.snapshot(),before)
 }
 for(const edit of [
  (s:any)=>s.p=null,(s:any)=>s.q=[0,0,0,0],(s:any)=>s.u=[1,2],(s:any)=>s.body.gear='true',
  (s:any)=>s.body.control='missing',(s:any)=>s.body.station={id:'bad'},(s:any)=>s.body.destroyed='impact',
  (s:any)=>s.body.prop=-1,(s:any)=>s.body.unknown='abc',(s:any)=>s.body.vehicle='other',
  (s:any)=>s.body.burn=1,(s:any)=>s.body.throttle=.2,(s:any)=>s.body.services={enabled:true},
  (s:any)=>s.docked=1,(s:any)=>s.carrier=structuredClone(s),(s:any)=>s.target='mw123456789012a',
  (s:any)=>s.ephemeris.states=[[]],(s:any)=>s.ephemeris.states[1]=s.ephemeris.states[2],
  (s:any)=>s.ephemeris.time=1e66,(s:any)=>s.shipTime=1e47,(s:any)=>s.scenario='secret',
 ]){
  const data=JSON.parse(valid)
  edit(data.state)
  assert.equal(readFlightFile(JSON.stringify(data)),undefined,String(edit))
 }
 assert.equal(readFlightFile(writeFlightFile({state,site:{id:'earth',lat:-91,lon:1}})),undefined)
 assert.equal(readFlightFile(writeFlightFile({state,mission:{id:'none',started:0,stamps:[]}})),undefined)
})
