import assert from 'node:assert/strict'
import {test} from 'node:test'
import {deepFromQuery,deepPreset} from '../src/expedition/deep/model'
import {Flight,startingScenario} from '../src/sim/flight'
import {atTime,chapters,endCard,fps,stamp,total} from '../src/tour/beyond'

test('Beyond matches the 42-second edit and its named posters',()=>{
 assert.equal(fps,24)
 assert.equal(total/fps,42)
 assert.equal(endCard,total)
 assert.equal(stamp(total/fps),'0:42')
 assert.deepEqual(chapters.map(c=>[c.at,c.clip]),[
  [0,'andromeda'],[6,'polar'],[11,'midpoint'],[15,'passage'],
  [21,'city'],[26,'transit'],[32,'lyra'],[37,'pelagos']
 ])
 assert.equal(chapters.reduce((n,c)=>n+c.length,0),total)
 for(const [i,c] of chapters.entries()){
  assert.equal(atTime(c.at),c)
  assert.equal(atTime((c.next-1)/fps),c)
  assert.equal(atTime(c.at-.01),chapters[Math.max(0,i-1)])
 }
 assert.equal(atTime(total/fps),chapters.at(-1))
})

test('Beyond opens the intended approaches and an available Pelagos orbit',()=>{
 const links=chapters.map(c=>new URL(c.route,'https://example.test/space/tour.html'))
 assert.deepEqual(links.map(link=>link.searchParams.get('vehicle')),[
  'aurora','aurora','aurora','aurora','aurora','aurora','lyra','lyra'
 ])
 const [first,polar,middle,passage,city,transit,lyra] = links.map(link=>deepFromQuery(link.searchParams))
 assert.equal(first?.id,'andromeda')
 assert.deepEqual(polar,deepPreset('whirlpool','pole'))
 assert.equal(links[1].searchParams.get('camera'),'cockpit')
 assert.equal(middle?.id,'midpoint')
 assert.equal(passage?.id,'andromeda')
 assert.equal(links[3].searchParams.get('beyond'),'choir')
 assert.equal(city?.id,'choir')
 assert.equal(transit?.id,'gate')
 assert.equal(lyra?.id,'sombrero')
 const orbit=startingScenario(links[7].search)
 assert.equal(orbit,'mw900000000001w2')
 const flight=new Flight(orbit,'lyra')
 assert.equal(flight.s.vehicle,'lyra')
 assert.equal(flight.d.b.name,'Pelagos')
})
