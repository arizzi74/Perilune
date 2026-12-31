import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {ports,solarPorts} from '../src/sim/heighliner'
import {duneVehicles} from '../src/sim/vehicles'
import {imperiumWorlds} from '../src/imperium/worlds'
import {matchingPorts} from '../src/ui/heighliner-search'

test('Gate searches rank exact aliases first and preserve the route list across region filters',()=>{
 assert.deepEqual(matchingPorts(''),ports)
 assert.deepEqual(matchingPorts('','imperium'),imperiumWorlds.map(w=>w.id))
 assert.deepEqual(matchingPorts('','solar'),ports.filter(k=>k==='moon'||solarPorts.some(s=>s===k)))
 for(const [text,expected] of [['  ix ','ix'],['Rakis','arrakis'],['Dune','arrakis'],['giedi-prime','giedi'],['Tleilax VII','tleilax7'],['planet of the handlers','handlers']]){
  assert.equal(matchingPorts(text)[0],expected,text)
 }
 assert.deepEqual(matchingPorts('Caladan','solar'),[])
 assert.equal(matchingPorts('Castle Caladan')[0],'caladan')
 assert.equal(matchingPorts('Vernii')[0],'ix')
 assert.deepEqual(matchingPorts('Earth','imperium'),[])
 assert.deepEqual(matchingPorts('zzzzzz'),[])
})

test('All three Imperial hulls can pass between the Solar System and Ix, then on to Arrakis',()=>{
 for(const id of duneVehicles){
  const f=new Flight('earth',id)
  for(const [from,to] of [['earth','ix'],['ix','arrakis']] as const){
   assert.ok(f.chooseLiner(from,to,'auto'))
   for(let i=0;i<1200&&f.liners.pilot;i++)f.advance(.05)
   assert.ok(!f.liners.pilot&&!f.s.destroyed)
   assert.equal(f.s.primary,to)
   assert.equal(f.s.vehicle,id)
   assert.equal(f.liners.links[to],from)
  }
 }
})
