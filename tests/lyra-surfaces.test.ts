import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Mesh,Raycaster,Vector3,type Intersection} from 'three'
import {Flight} from '../src/sim/flight'
import {Lyra} from '../src/view/lyra'

test('Lyra’s inner sail tip has two separated faces through deployment',()=>{
 const model=new Lyra(),flight=new Flight('earth','lyra')
 for(const unfold of [0,.5,1]){
  model.update(flight,unfold)
  model.group.updateMatrixWorld(true)
  for(const [side,name] of [[-1,'port'],[1,'starboard']] as const){
   const wing=model.group.getObjectByName(`Lyra ${name} sail assembly`)
   const skin=wing?.getObjectByName('Pearlescent electromagnetic sails')
   assert.ok(skin instanceof Mesh)
   // Probe the inner sail three panels back from the tip where the old
   // color plate could cross the face beneath it.
   for(const [y,z] of [[2.5,-48.3],[2.8,-49],[3.3,-49.8]]){
    const origin=new Vector3(80*side,y,z).applyMatrix4(skin.matrixWorld)
    const direction=new Vector3(-side,0,0).transformDirection(skin.matrixWorld)
    const faces:Intersection[]=new Raycaster(origin,direction,0,9).intersectObject(skin)
    assert.equal(faces.length,2)
    assert.ok(faces[1].distance-faces[0].distance>.7)
   }
  }
 }
})
