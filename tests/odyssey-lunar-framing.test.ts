import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {Mesh,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {lunarCamera} from '../src/odyssey/lunar-camera'
import {lunarFocusOffset,lunarTarget,LUNAR_SITE} from '../src/odyssey/lunar-site'
import {stageMoon} from '../src/odyssey/stage'
import {Flight} from '../src/sim/flight'
import {shipExclusion} from '../src/sim/imperial-hulls'
import {setLunarHeights} from '../src/sim/terrain'
import {ImperialVessel} from '../src/view/imperium/vessel'

setLunarHeights(readFileSync('public/maps/lola.bin'))

test('the lunar pulse remains in clear sight past both broad freight decks',()=>{
 for(const id of ['lighter','ixian'] as const){
  const f=new Flight(),cam=new PerspectiveCamera()
  assert.ok(stageMoon(f,id))
  const vessel=new ImperialVessel(id),hull:Mesh[]=[]
  vessel.update(f)
  vessel.group.updateMatrixWorld()
  vessel.group.traverseVisible(mesh=>{if(mesh instanceof Mesh)hull.push(mesh)})
  assert.ok(hull.length)
  const {n,east,north}=f.d,base=lunarTarget(f)!,offset=lunarFocusOffset()
  const signal=base.clone().addScaledVector(east,offset.x).addScaledVector(n,offset.y+1).addScaledVector(north,-offset.z)
  const crown=base.clone().addScaledVector(n,LUNAR_SITE.height)
  for(const aspect of [360/900,390/844,1,1.3,16/9,21/9]){
   cam.aspect=aspect
   for(const age of [-1,8,11]){
    assert.ok(lunarCamera(cam,f,age))
    const pose=[id,aspect,age].join(' ')
    for(const point of [new Vector3(),base,crown,signal]){
     const q=point.clone().project(cam)
     assert.ok(Math.abs(q.x)<.95&&Math.abs(q.y)<.95,pose)
    }
    // Both the ship and the eclipse can project inside the frame even
    // when the nearest visible pixel is the side of a cargo hold.
    const ray=new Raycaster(cam.position,signal.clone().sub(cam.position).normalize(),cam.near,signal.distanceTo(cam.position))
    assert.equal(ray.intersectObjects(hull,false).length,0,pose)
   }
  }
  lunarCamera(cam,f,-1,true)
  const parked=cam.position.clone()
  lunarCamera(cam,f,8,true)
  assert.ok(cam.position.equals(parked))
  lunarCamera(cam,f,8,false,1,1.34,.49)
  assert.ok(cam.position.length()>shipExclusion(id))
 }
})
