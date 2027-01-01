import assert from 'node:assert/strict'
import test from 'node:test'
import {Color,InstancedMesh,Mesh,Raycaster,type Intersection} from 'three'
import {Flight} from '../src/sim/flight'
import {v} from '../src/sim/math'
import {VIPER_LAUNCH} from '../src/sim/viper'
import {Battlestar} from '../src/view/battlestar'

test('Starboard launch tube leaves the cockpit and chase paths open through the real carrier mesh',()=>{
 const model=new Battlestar()
 const hull=model.group.getObjectByName('Pressure hull, flight pods and armor')
 assert.ok(hull instanceof Mesh)
 model.group.updateMatrixWorld(true)
 const {startX,mouthX,y,z}=VIPER_LAUNCH
 for(const [offsetY,offsetZ] of [[0,0],[.7,0],[1.25,0],[1.25,1.3],[1.25,-1.3]]){
  const ray=new Raycaster(v(startX-4.2,y+offsetY,z+offsetZ),v(1),0,mouthX-startX+20)
  assert.equal(ray.intersectObject(hull).length,0)
 }
 const from=v(startX+24,y,z)
 for(const [axis,limit] of [[v(0,1),2.2],[v(0,-1),2.2],[v(0,0,1),3.5],[v(0,0,-1),3.5]] as const){
  const hit:Intersection|undefined=new Raycaster(from,axis,0,4.2).intersectObject(hull)[0]
  assert.ok(hit&&hit.distance>limit-.22&&hit.distance<limit+.02)
 }
 const pl01Runway=new Raycaster(v(213,-4,-38),v(0,0,1),0,76)
 assert.equal(pl01Runway.intersectObject(hull).length,0)
})

test('Launch guide lights advance down the tube and the shuttle follows the rail stroke',()=>{
 const model=new Battlestar(),f=new Flight('earth','galactica')
 const lights=model.group.getObjectByName('Sequenced catapult guide lights')
 const shuttle=model.group.getObjectByName('Catapult shuttle')
 assert.ok(lights instanceof InstancedMesh&&shuttle instanceof Mesh)
 function brightest(lamps:InstancedMesh){
  const shade=new Color()
  let best=-1,position=0
  for(let i=0;i<lamps.count;i+=4){
   lamps.getColorAt(i,shade)
   const brightness=shade.r+shade.g+shade.b
   if(brightness>best){best=brightness;position=i}
  }
  return position
 }
 f.launchViper()
 model.update(f)
 assert.equal(shuttle.position.x,VIPER_LAUNCH.startX)
 assert.equal(brightest(lights),0)
 f.advance(.5);f.advance(.5)
 model.update(f)
 assert.ok(brightest(lights)>20)
 assert.equal(shuttle.position.x,VIPER_LAUNCH.startX)
 f.advance(.5);f.advance(.5);f.advance(.5)
 model.update(f)
 const early=brightest(lights),near=shuttle.position.x
 f.advance(.5);f.advance(.5)
 model.update(f)
 assert.ok(brightest(lights)>early)
 assert.ok(shuttle.position.x>near&&shuttle.position.x<VIPER_LAUNCH.mouthX)
})
