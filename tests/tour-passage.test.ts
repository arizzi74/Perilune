import assert from 'node:assert/strict'
import {test} from 'node:test'
import {practiceAt} from '../src/expedition/burn/practice'
import {availableDestination} from '../src/sim/catalog'
import {startingScenario} from '../src/sim/flight'
import {atTime,chapters,endCard,fps,stamp,total} from '../src/tour/passage'

test('Passage chapter boundaries match its 18-second film',()=>{
 assert.equal(fps,24)
 assert.equal(total,432)
 assert.equal(endCard,total)
 assert.equal(stamp(total/fps),'0:18')
 assert.deepEqual(chapters.map(c=>c.frame),[0,96,180,276])
 assert.deepEqual(chapters.map(c=>c.at),[0,4,7.5,11.5])
 assert.deepEqual(chapters.map(c=>c.length),[96,84,96,156])
 for(const [i,c] of chapters.entries()){
  assert.equal(atTime(c.at),c)
  assert.equal(atTime((c.next-1)/fps),c)
  assert.equal(atTime(c.at-.01),chapters[Math.max(0,i-1)])
 }
 assert.equal(atTime(total/fps),chapters.at(-1))
})

test('Passage links to the four matching interactive flights',()=>{
 assert.deepEqual(chapters.map(c=>c.route),[
  './?practice=plasma',
  './?start=jupiter&weather=1',
  './?rings=1',
  './?start=earth&plan=cygnus'
 ])
 const [entry,weather,,jump]=chapters.map(c=>new URL(c.route,'https://example.test/space/tour.html'))
 assert.ok(practiceAt(entry.searchParams.get('practice')))
 assert.equal(startingScenario(weather.search),'jupiter')
 assert.equal(startingScenario(jump.search),'earth')
 assert.ok(availableDestination(jump.searchParams.get('plan')??''))
})
