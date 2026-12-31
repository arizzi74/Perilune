import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {vehicleClearance} from '../src/sim/carrier'
import {Lyra} from '../src/view/lyra'
import {B} from '../src/sim/world'

test('Lyra launches from ordinary orbit and burns modeled plasma propellant',()=>{
 const f=new Flight('earth','lyra'),s=f.s,cap=s.prop
 assert.equal(s.vehicle,'lyra')
 assert.ok(vehicleClearance('earth','lyra')>B.earth.atmos)
 assert.match(f.navigate('land','moon'),/supports orbital operations/)
 f.setThrottle(.72)
 f.advance(.5)
 assert.ok(s.prop<cap)
 assert.ok(s.burn>.70&&s.burn<.73)
 f.setThrottle(0)
 f.navigate('warp','moon')
 for(let i=0;i<20&&f.jump;i++)f.advance(.25)
 assert.equal(f.s.primary,'moon')
 assert.equal(f.s.vehicle,'lyra')
 assert.equal(f.s.destroyed,'')
})
test('Lyra lights the magnetic nozzle under power and deploys the sails during a jump',()=>{
 const f=new Flight('earth','lyra'),model=new Lyra()
 const wing=model.group.getObjectByName('Lyra starboard sail assembly')!
 const plume=model.group.getObjectByName('Hydrogen plasma · magnetic expansion')!
 model.update(f)
 const stowed=wing.rotation.z
 const inactiveLength=plume.scale.z
 assert.equal(plume.visible,false)
 f.setThrottle(.62)
 f.advance(.12)
 model.update(f)
 assert.equal(plume.visible,true)
 assert.ok(plume.scale.z>2.5*inactiveLength)
 f.setThrottle(0)
 f.navigate('warp','moon')
 for(let i=0;i<3;i++)f.advance(.5)
 model.update(f)
 assert.equal(plume.visible,false)
 assert.ok(wing.rotation.z>stowed+.15)
 for(let i=0;i<20&&f.jump;i++)f.advance(.25)
 model.update(f)
 assert.equal(wing.rotation.z,stowed)
})
