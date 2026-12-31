import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Flight} from '../src/sim/flight'
import {ascentStage,vehicles} from '../src/sim/vehicles'
import {GroundPlume} from '../src/view/ground-plume'
import {placeSite} from '../src/expedition/sites'
import {launchEagle} from '../src/expedition/fleet/sortie'
import {eagleOffset,descentExit,ascentExit} from '../src/expedition/fleet/eagle-dimensions'

test('both Eagle stages illuminate a centered exhaust footprint above lunar terrain',()=>{
 const f=new Flight(),plume=new GroundPlume()
 assert.ok(placeSite(f,'moon','eagle'))
 assert.ok(descentExit<vehicles.eagle.gearHeight)
 assert.ok(ascentExit<ascentStage.gearHeight)
 assert.ok(Math.abs(vehicles.eagle.gearHeight-ascentStage.gearHeight-eagleOffset)<1e-10)
 for(const ascent of [false,true]){
  if(ascent){
   f.s.burn=0
   launchEagle(f)
   assert.ok(f.s.descent)
   f.advance(1/24)
  }else f.s.burn=.33
  plume.update(f)
  assert.ok(plume.group.visible)
  const [sheet,grains]=plume.group.children as T.Mesh[]
  assert.ok(sheet.visible&&grains.visible)
  const {position,openSky}=sheet.geometry.attributes
  assert.ok(Math.hypot(position.getX(0),position.getZ(0))<.1)
  assert.ok(Math.abs(position.getY(0)+f.d.height+f.d.contact)<.12)
  assert.ok(openSky.getX(0)>.95,'An underground nozzle blocks the ejecta sheet')
  const parcels=grains.geometry as T.InstancedBufferGeometry
  assert.ok(parcels.instanceCount>0)
  for(const attr of ['origin','sweep','style'])assert.ok(parcels.attributes[attr].array.every(Number.isFinite))
 }
})
