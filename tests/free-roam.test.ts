import '../scripts/terrain'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Flight} from '../src/sim/flight'
import {RoamBook,safeStop,steadyOrbit} from '../src/expedition/roam'
import {supply,supplyLimit} from '../src/expedition/port-service'
import {stagePort} from '../src/imperium/approach'
import {instruments} from '../src/sim/telemetry'

class Device{
 value=''
 writes=0
 getItem(){return this.value||null}
 setItem(key:string,value:string){
  assert.equal(key,'perilune.free-roam.1')
  this.value=value;this.writes++
 }
}
function tick(f:Flight,seconds:number,book?:RoamBook){
 for(let i=0;i<Math.round(seconds*20);i++){f.advance(.05);book?.observe(f)}
}
function arrive(f:Flight,id:'moon'|'ix'|'mars',book:RoamBook){
 f.route({mode:'orbit',propulsion:'jump',target:id,km:340})
 tick(f,6,book)
 assert.equal(f.s.primary,id)
}
test('Safe stops are separate from Journal slots and preserve pins, links, location, tank and flight time',()=>{
 const device=new Device(),book=new RoamBook(device),f=new Flight()
 assert.equal(steadyOrbit(f),true)
 assert.equal(book.places(f).nearby[0].id,'moon')
 assert.equal(book.places(f).gate?.id,'earth')
 assert.equal(book.toggle('moon'),true)
 assert.equal(book.toggle('arrakis',true),true)
 assert.equal(book.toggle('io',true),false)
 assert.equal(book.capture(f),true)
 f.liners.connect('earth','arrakis')
 f.s.prop-=7654
 arrive(f,'moon',book)
 const saved=new RoamBook(device)
 assert.equal(saved.stops.length,2)
 assert.equal(saved.stops[0].location,'Moon')
 assert.equal(saved.stops[1].location,'Earth')
 assert.equal(saved.marked('arrakis',true),true)
 assert.equal(saved.marked('moon'),true)
 assert.deepEqual(saved.recent,['moon','earth'])
 const h=new Flight('io')
 assert.equal(saved.restore(h),true)
 assert.equal(h.s.primary,'moon')
 assert.equal(h.liners.links.earth,'arrakis')
 assert.equal(h.time,saved.stops[0].state.ephemeris.time)
 assert.equal(h.s.prop,f.s.prop)
 assert.ok(h.paused&&!h.s.throttle&&!h.ap)
 assert.ok(saved.restore(h,1))
 assert.equal(h.s.primary,'earth')
 assert.equal(saved.toggle('arrakis',true),true)
 assert.equal(new RoamBook(device).pins.length,1)
})
test('Opening a preset, a fresh home page, a mission or a crash cannot overwrite the last safe stop',()=>{
 const device=new Device(),book=new RoamBook(device),f=new Flight('caladan','ornithopter')
 assert.ok(book.capture(f))
 const original=device.value
 const newSession=new RoamBook(device),g=new Flight('earth')
 tick(g,80,newSession)
 newSession.observe(g,false,true)
 assert.equal(device.value,original)
 g.reset('mars','starship')
 tick(g,4,newSession);assert.equal(device.value,original)
 g.select('io')
 newSession.observe(g,true,true)
 assert.equal(device.value,original)
 g.s.destroyed='Collision'
 assert.equal(newSession.capture(g),false)
 assert.equal(newSession.restore(g),true);assert.equal(g.s.primary,'caladan')
 assert.equal(g.s.vehicle,'ornithopter')
 const unchanged=g.snapshot()
 device.value='{"stops":[{"atUtc":900,"state":{"body":{"primary":"sun"}}}],"pins":[{"id":"__proto__"}],"recent":[false]}'
 const bad=new RoamBook(device)
 assert.ok(!bad.restore(g));assert.deepEqual(g.snapshot(),unchanged)
 assert.deepEqual(bad.pins,[]);assert.deepEqual(bad.recent,[])
})
test('Unsafe descents, pointing changes and active passages cannot be autosaved',()=>{
 const f=new Flight('earth')
 f.axes.x=.1;assert.ok(!safeStop(f));f.axes.x=0
 f.route({target:'mars',mode:'orbit',propulsion:'jump',km:400})
 assert.ok(!safeStop(f))
 f.cancel()
 f.s.u.setScalar(0)
 f.d=instruments(f.s,f.e)
 assert.ok(!safeStop(f))
 assert.ok(!new RoamBook().capture(f))
 f.reset('arrakis','ornithopter')
 f.chooseLiner('arrakis','earth','approach')
 assert.ok(!safeStop(f))
})
test('Unavailable storage preserves safe recovery in memory without claiming persistence',()=>{
 const book=new RoamBook({getItem:()=>{throw Error('disabled')},setItem(){throw Error('full')}})
 const f=new Flight('moon','asterion')
 assert.ok(book.capture(f));assert.equal(book.persistent,false)
 f.reset('io')
 assert.ok(book.restore(f));assert.equal(f.s.primary,'moon')
})
test('Partial orbital deliveries survive a cutoff, with unchanged vehicle and no position reset',()=>{
 const f=new Flight('earth','pl01'),s=f.s,serial=f.startCount,tank=s.spec.propellant
 s.prop=tank*.15
 const p=s.p.clone()
 assert.equal(supplyLimit(f),'')
 supply(f);assert.ok(f.ap&&f.tender)
 assert.equal(s.prop,tank*.15);assert.ok(s.p.equals(p));assert.ok(!safeStop(f))
 tick(f,5);assert.equal(s.prop,tank*.15)
 tick(f,5);assert.ok(s.prop>tank*.2&&s.prop<tank*.85)
 assert.ok(f.time>=79.9&&f.time<80.1)
 const delivered=s.prop
 f.cancel();tick(f,3)
 assert.equal(s.prop,delivered)
 assert.ok(!f.ap&&!f.tender)
 assert.ok(s.p.distanceTo(p)>450000)
 assert.ok(steadyOrbit(f));assert.equal(f.s,s);assert.equal(f.startCount,serial)
 supply(f);tick(f,20)
 assert.equal(s.prop,tank);assert.ok(!f.ap)
 assert.match(supplyLimit(f),/full/)
})
test('Refuelling stays at serviced ports or stable local orbits and does not erase the landing state',()=>{
 const f=new Flight('proximab','asterion')
 f.s.prop=865
 assert.match(supply(f),/No local fuel/)
 assert.equal(f.s.prop,865)
 stagePort(f,'ix','ixian')
 const p=f.port!
 f.s.prop-=4444
 assert.ok(supplyLimit(f))
 p.guide()
 for(let n=0;n<5500&&!p.landed;n++)f.advance(.12)
 assert.ok(p.landed)
 f.s.ablation=.5
 const {time,s,startCount}=f,place=s.p.clone()
 assert.match(supply(f),/Spaceport service/)
 assert.equal(f.s,s);assert.equal(f.startCount,startCount);assert.ok(f.s.p.equals(place))
 assert.equal(f.time,time);assert.equal(s.ablation,0);assert.equal(s.prop,s.spec.propellant)
 assert.ok(p.useLift());assert.ok(supplyLimit(f))
})
