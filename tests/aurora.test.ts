import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Color,Mesh,Raycaster,Vector3} from 'three'
import {Flight} from '../src/sim/flight'
import {Craft} from '../src/sim/ship'
import {instruments} from '../src/sim/telemetry'
import {portPosition} from '../src/sim/carrier'
import {carrierImpact} from '../src/sim/carrier-collision'
import {readFlightFile,writeFlightFile} from '../src/expedition/flight-file'
import {Aurora} from '../src/view/aurora'
import {v} from '../src/sim/math'

function completeJump(f:Flight){
 for(let i=0;i<20&&f.jump;i++)f.advance(.25)
 assert.equal(f.jump,undefined)
 assert.equal(f.s.destroyed,'')
}
test('Aurora thrust uses hydrogen and derates as the drive gets hot',()=>{
 const ship=new Craft('aurora'),cold=ship.available,fuel=ship.prop
 for(let i=0;i<600;i++)ship.impulseFor(ship.available,.5)
 assert.ok(ship.prop<fuel)
 assert.ok(ship.driveHeat>.75)
 assert.ok(ship.available<cold*.83)
 ship.updateDriveHeat(360)
 assert.ok(ship.driveHeat<.12)
 const flight=new Flight('earth','aurora')
 flight.s.driveHeat=.7
 assert.equal(readFlightFile(writeFlightFile({state:flight.snapshot()}))?.state.body.driveHeat,.7)
 const legacy=flight.snapshot()
 Reflect.deleteProperty(legacy.body,'driveHeat')
 assert.equal(readFlightFile(writeFlightFile({state:legacy}))?.state.body.driveHeat,0)
})
test('Aurora can deploy, rendezvous with and reboard its landing shuttle',()=>{
 const flight=new Flight('earth','aurora'),flagship=flight.s
 assert.ok(flight.canDeployLander,flight.landerUnavailable)
 const initial=flagship.mass
 const launch=flight.deployLander()
 assert.match(launch,/Aurora/)
 assert.equal(flight.s.vehicle,'pl01')
 assert.equal(flight.carrier,flagship)
 assert.ok(flight.canRecoverLander,flight.recoveryUnavailable)
 assert.equal(initial,flagship.mass+flight.s.mass+(flight.s.spec.propellant-flight.s.prop))
 flight.navigate('warp','moon')
 completeJump(flight)
 assert.equal(flight.s.primary,'moon')
 assert.ok(flight.canRendezvous,flight.rendezvousUnavailable)
 flight.rendezvousCarrier()
 completeJump(flight)
 assert.ok(flight.canRecoverLander,flight.recoveryUnavailable)
 flight.recoverLander()
 assert.equal(flight.s,flagship)
 assert.equal(flight.carrier,undefined)
 assert.ok(flagship.mass<initial)
})
test('Aurora respects minimum physical approach clearance and has a clear shuttle port',()=>{
 const f=new Flight('earth','aurora'),c=f.s
 const p=portPosition(c).sub(c.p)
 assert.equal(carrierImpact(c,p,p,c.q,c.q),undefined)
 assert.ok(carrierImpact(c,v(),v(),c.q,c.q)!==undefined)
 c.p.setLength(f.d.base+f.d.b.atmos+20)
 f.d=instruments(c,f.e)
 f.advance(.14)
 assert.match(c.destroyed,/Carrier entered the atmosphere/)
})
test('Aurora fold geometry deploys during the passage and stows on arrival',()=>{
 const f=new Flight('earth','aurora'),model=new Aurora()
 const coil=model.group.getObjectByName('Starboard fold coil')!
 model.update(f)
 const stowed=coil.rotation.y
 f.navigate('warp','moon')
 assert.ok(f.jump)
 f.advance(.5);f.advance(.5);f.advance(.5)
 model.update(f)
 assert.ok(coil.rotation.y<stowed*.3)
 completeJump(f)
 model.update(f)
 assert.equal(coil.rotation.y,stowed)
})
test('Aurora engine pads stay on the housings and have clear gaps between them',()=>{
 const model=new Aurora()
 const hull=model.group.getObjectByName('Opal ceramic pressure hull and thrust frame')
 assert.ok(hull instanceof Mesh)
 const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
 const facesAt=(x:number,y:number,z:number)=>{
  ray.ray.origin.set(x,60,z)
  return ray.intersectObject(hull).filter(hit=>Math.abs(hit.point.y-y)<.001)
 }
 // The misplaced pads used to present six conflicting faces at this hangar sightline.
 assert.deepEqual(facesAt(36,6.892,-52),[])
 for(const [x,y,z,r] of [[-63,-3,174,13.6],[63,-3,174,13.6],[0,-10,184,18]]){
  const yTop=y+r*.885+1.2
  for(const i of [-1,0,1]){
   const faces=facesAt(x+i*r*.25+.02,yTop,z+.23)
   assert.equal(faces.length,1)
   const face=faces[0].face!
   assert.ok(face.normal.y>.99)
   const color=new Color().fromBufferAttribute(hull.geometry.attributes.color,face.a)
   assert.equal(color.getHex(),i===0?0xa46432:0x22343e)
  }
  for(const i of [-.5,.5])assert.deepEqual(facesAt(x+i*r*.25,yTop,z+.23),[])
 }
})
