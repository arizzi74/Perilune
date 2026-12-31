import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {vehicles,ascentStage} from '../src/sim/vehicles'
import {launchEagle,releaseEagle,boardApollo,startSortie,jumpToApollo,leftOnSurface,parkedAt,phasingPlan,phaseToApollo} from '../src/expedition/fleet/sortie'
import {relativePort,setAssist} from '../src/expedition/fleet/orbit'
import {placeSite} from '../src/expedition/sites'

function fly(f:Flight,h=.17){
 for(let i=0;i<6000&&(f.ap||f.s.sortie?.transfer||f.s.station?.assist);i++)f.advance(h)
 assert.equal(f.s.destroyed,'')
 assert.ok(!f.ap&&!f.s.sortie?.transfer&&!f.s.station?.assist,f.events[0].text)
}
function park(){
 const f=new Flight()
 startSortie(f)
 assert.equal(f.s.vehicle,'apollo')
 const stack=f.s.mass
 const original=f.s.prop
 releaseEagle(f)
 assert.equal(f.s.vehicle,'eagle')
 assert.equal(stack,f.s.mass+original+vehicles.apollo.dry)
 const c=parkedAt(f.s.sortie!,f.time)
 assert.ok(Math.abs(f.s.p.distanceTo(c.p)-9.16)<.001)
 f.navigate('land','moon')
 fly(f)
 assert.equal(f.s.onGround,true)
 assert.ok(f.lastContact<1.6)
 const old=f.s
 launchEagle(f,1000)
 assert.equal(f.s,old)
 assert.equal(f.ap,false)
 const p=old.p.clone()
 f.navigate('launch','moon')
 assert.ok(f.ap)
 assert.equal(f.s.spec,ascentStage)
 assert.equal(f.s.prop,ascentStage.propellant)
 assert.deepEqual(f.s.descent?.p,p.toArray())
 fly(f)
 assert.equal(f.s.onGround,false)
 assert.ok(Math.abs(f.d.alt-45000)<200)
 assert.ok(leftOnSurface(f.s.descent!,f.time).p.distanceTo(p)>1)
 return f
}
test('staged sortie completes powered transfer and redocking without a jump',()=>{
 const f=park()
 const plan=phasingPlan(f),start=f.time,prop=f.s.prop
 assert.ok(plan.ready&&plan.cost<f.s.deltaV&&plan.wait>1000&&plan.duration>2000)
 phaseToApollo(f)
 const state=JSON.parse(JSON.stringify(f.snapshot()))
 const copy=Flight.branch(state)
 copy.s.sortie!.radial[0]+=1
 copy.s.sortie!.transfer!.wait+=100
 copy.s.descent!.p[0]+=200
 assert.deepEqual(f.snapshot().body.sortie,state.body.sortie)
 assert.deepEqual(f.snapshot().body.descent,state.body.descent)
 const resumed=new Flight()
 assert.equal(resumed.resumeSnapshot(state),true)
 assert.ok(resumed.paused)
 resumed.paused=false
 fly(resumed)
 assert.ok(resumed.time>start+plan.duration)
 assert.ok(resumed.s.prop<prop)
 assert.ok(!resumed.jump)
 const t=resumed.s.station!
 assert.equal(t.id,'csm')
 const port=relativePort(resumed.s,t)
 assert.ok(port.range>60&&port.range<145&&port.speed<1.75)
 setAssist(resumed,true);resumed.setRate(5);fly(resumed)
 assert.ok(t.docked&&resumed.s.deltaV>50)
 boardApollo(resumed)
 assert.equal(resumed.s.sortie?.phase,'complete')
 assert.equal(resumed.s.vehicle,'apollo')
 assert.equal(resumed.s.station,undefined)
 assert.equal(resumed.s.spec,vehicles.apollo)
})
test('rendezvous jump reaches the same moving CSM even after coasting',()=>{
 const f=park()
 f.setRate(500)
 for(let i=0;i<50;i++)f.advance(.35)
 jumpToApollo(f)
 assert.ok(f.jump)
 fly(f,.061)
 assert.equal(f.s.station?.id,'csm')
 assert.ok(relativePort(f.s,f.s.station!).range<110)
 setAssist(f,true);f.setRate(5)
 fly(f,.04)
 assert.ok(f.s.station!.docked)
})
test('manual input aborts powered phasing and preserves the ascent orbit',()=>{
 const f=park()
 phaseToApollo(f)
 f.translation.x=.4;f.advance(.1)
 assert.equal(f.s.sortie?.transfer,undefined)
 assert.equal(f.actualRate,1)
 assert.ok(!f.jump&&f.s.prop>0)
})
test('airless lander starts with intact gear and separates for an ordinary Moon launch',()=>{
 const f=new Flight()
 placeSite(f,'moon','eagle')
 f.navigate('launch','moon')
 fly(f)
 assert.ok(f.s.descent&&f.s.spec===ascentStage)
 assert.match(f.navigate('land','moon'),/ascent stage/)
 for(const id of ['shuttle','apollo','dragon','soyuz','nuclear','modular'] as const){
  f.reset('moon',id)
  assert.match(f.navigate('land','moon'),/orbital operations/)
  f.reset('earth-entry',id)
  assert.equal(f.s.vehicle,'pl01')
 }
})
