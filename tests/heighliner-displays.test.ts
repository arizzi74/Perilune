import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Flight} from '../src/sim/flight'
import {approachZ,clearRadius,linerClearance} from '../src/sim/heighliner'
import {bridgeHeighliner} from '../src/view/cabin-displays'

test('the bridge reports lane-relative speed, route, range, and clearance during guidance',()=>{
 const f=new Flight('earth','asterion')
 assert.equal(bridgeHeighliner(f),undefined)
 assert.ok(f.chooseLiner('earth','saturn','auto'))
 const pilot=f.liners.pilot!
 pilot.p.set(300,400,0)
 pilot.velocity.set(300,400,-1200)
 const display=bridgeHeighliner(f)!
 assert.equal(display.route,'EARTH → SATURN')
 assert.equal(display.status,'GUIDED')
 assert.equal(display.speed,'1.30 km/s')
 assert.equal(display.range,'22.0 km')
 assert.equal(display.progress,.5)
 assert.equal(display.clearance,Math.round(clearRadius-linerClearance(f.s)-500)+' m')
 assert.equal(display.reversing,false)
 f.releaseLiner()
 assert.equal(bridgeHeighliner(f),undefined)
})

test('manual displays retain the passage route through a crossing and retarget when reversing',()=>{
 const f=new Flight('earth','pl01')
 assert.ok(f.chooseLiner('earth','neptune','approach'))
 const pilot=f.liners.pilot!
 pilot.p.set(0,0,-approachZ+1000)
 pilot.velocity.set(0,0,-80)
 pilot.crossed=true
 pilot.write(f.s,f.time)
 assert.equal(f.s.primary,'neptune')
 const arrival=bridgeHeighliner(f)!
 assert.equal(arrival.route,'EARTH → NEPTUNE')
 assert.equal(arrival.status,'MANUAL')
 assert.equal(arrival.range,'1000 m')
 assert.equal(arrival.speed,'80.0 m/s')
 assert.equal(arrival.reversing,false)
 pilot.reverse()
 const returning=bridgeHeighliner(f)!
 assert.equal(returning.route,'NEPTUNE → EARTH')
 assert.equal(returning.range,'43.0 km')
 assert.ok(Math.abs(returning.progress-(1-arrival.progress))<1e-12)
 assert.equal(returning.reversing,true)
})
