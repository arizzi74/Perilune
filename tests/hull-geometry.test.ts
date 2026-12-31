import {test} from 'node:test'
import assert from 'node:assert/strict'
import {inspectGeometry} from '../scripts/mesh-contact.mjs'
import {Flight} from '../src/sim/flight'
import {Battlestar} from '../src/view/battlestar'
import {Starship} from '../src/view/starship'

test('Galactica flight pod plating and braces have separated surfaces',()=>{
 const model=new Battlestar()
 const flight=new Flight('earth','galactica')
 model.update(flight)
 assert.equal(inspectGeometry(model.group,flight.s.spec.length).coincident,0)
})

test('Starship actuator collars, access covers and moving legs have separated surfaces',()=>{
 const model=new Starship()
 const flight=new Flight('earth','starship')
 flight.s.burn=.82
 flight.axes.set(.9,-.85,.88)
 for(const gear of [.5,1]){
  flight.s.gear=gear
  flight.clock+=.5
  model.update(flight)
  assert.equal(inspectGeometry(model.group,flight.s.spec.length).coincident,0,`gear extension ${gear}`)
 }
})
