import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {linerFrame} from '../src/sim/heighliner'
import {continuePassage,planFor} from '../src/expedition/missions/plans'
import {matchingJourneys} from '../src/expedition/journey'
import {Tracker} from '../src/expedition/missions/tracker'
import {reviewCheckpoint} from '../src/expedition/flight-file'
import {Journal} from '../src/expedition/journal'

function start(){
 const f=new Flight(),m=new Tracker(f)
 f.liners.connect('earth','mars')
 m.start(planFor('passage')!)
 m.tick()
 const step=(dt=.14)=>{f.advance(dt);m.tick()}
 function fly(){
  for(let i=0;i<12000&&f.ap;i++)step()
  assert.ok(!f.s.destroyed&&!f.ap)
 }
 return {f,m,step,fly}
}
test('High passage flies one Kite from Caladan orbit to touchdown at the Shield Wall',()=>{
 const {f,m,fly}=start()
 const ship=f.s,id=f.startCount,tank=ship.prop
 assert.equal(f.liners.links.earth,'mars')
 assert.equal(f.liners.links.caladan,'arrakis')
 assert.equal(f.s.vehicle,'ornithopter')
 assert.equal(f.gateTarget,'caladan')
 assert.ok(matchingJourneys('Caladan').missions.some(p=>p.id==='passage'))
 assert.ok(matchingJourneys('Heighliner').missions.some(p=>p.id==='passage'))
 assert.equal(m.target?.action,'gate-target/caladan/arrakis')
 const state=f.snapshot(),mission=m.checkpoint()
 assert.ok(reviewCheckpoint({state,mission}))
 assert.equal(reviewCheckpoint({state:new Flight().snapshot(),mission}),undefined)
 f.navigate('heighliner','caladan')
 fly()
 assert.equal(m.target?.action,'liner/guide')
 assert.equal(f.liners.pilot?.auto,false)
 assert.ok(f.e.sunDir('arrakis').dot(linerFrame('arrakis',f.time).p.normalize())>.5,'Arrakis in daylight through the bore')
 assert.ok(f.s.prop<tank)
 const gateFuel=f.s.prop
 assert.ok(continuePassage(f))
 fly()
 assert.equal(m.target?.action,'imperium-land')
 assert.equal(f.liners.arrived,'arrakis')
 assert.equal(f.s.prop,gateFuel)
 f.navigate('land','arrakis')
 fly()
 assert.ok(f.port?.landed)
 assert.equal(f.port.district.id,'shield')
 assert.ok(f.e.sunDir('arrakis').dot(f.e.axes('arrakis').x)>.12,'daylight landing')
 assert.ok(f.s.prop>0&&f.s.prop<gateFuel)
 assert.equal(f.s,ship)
 assert.equal(f.startCount,id)
 assert.equal(m.run?.status,'complete')
 assert.equal(m.records[0].stamps.length,4)
})
test('Leaving guidance at the hold, restoring a save and releasing beyond the midpoint all support recovery',()=>{
 const {f,m,fly,step}=start()
 f.navigate('heighliner','caladan')
 fly()
 f.releaseLiner()
 const journal=new Journal(f,m)
 assert.ok(journal.save())
 const origin=f.s.p.clone()
 f.reset()
 assert.ok(journal.load(journal.saves[0].id))
 assert.equal(m.target?.action,'liner/guide')
 assert.ok(continuePassage(f))
 assert.ok(f.s.p.distanceTo(origin)<1e-5)
 for(let i=0;i<250&&!f.liners.pilot?.crossed;i++)step()
 assert.equal(f.s.primary,'arrakis')
 assert.ok(f.inLiner)
 f.releaseLiner()
 m.tick()
 assert.equal(m.target?.action,'liner/guide')
 assert.ok(continuePassage(f))
 assert.equal(f.liners.pilot?.to,'arrakis')
 fly()
 assert.equal(f.s.primary,'arrakis')
 assert.equal(m.target?.action,'imperium-land')
})
test('A jump or a staged crossing cannot substitute for a powered departure on High passage',()=>{
 const {f,m,fly}=start()
 f.navigate('gate-jump','caladan')
 fly()
 assert.equal(m.run?.status,'failed')
 m.start(planFor('passage')!)
 f.chooseLiner('caladan','arrakis','auto')
 m.tick()
 assert.equal(m.run,undefined)
 assert.equal(m.records.length,0)
})

