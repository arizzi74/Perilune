import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {setWaterMask,setEarthHeights,setLunarHeights} from '../src/sim/terrain'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {instruments} from '../src/sim/telemetry'
import {alarm,configure,damage,emergency,incidents,irradiance,repair,serviceShip,setService,survival,updateServices} from '../src/expedition/survival'
import {placeSite,placeSurface,sites,siteAt,fieldKey,chooseField,otherSites} from '../src/expedition/sites'
import {stream} from '../src/expedition/galaxy/spatial'
import {Journal} from '../src/expedition/journal'
import {soundtrack} from '../src/expedition/score'

test('all field trips begin stably on the rotating surface and can be revisited',()=>{
 setWaterMask(readFileSync('public/maps/coast.bin'))
 setEarthHeights(gunzipSync(readFileSync('public/maps/etopo.gz')))
 setLunarHeights(readFileSync('public/maps/lola.bin'))
 const f=new Flight()
 for(const a of sites){
  assert.ok(placeSite(f,a.id))
  assert.equal(f.d.id,a.world)
  assert.equal(siteAt(f)?.id,a.id)
  assert.equal(fieldKey(f),a.id)
  assert.equal(f.d.water,a.id==='ocean'||a.id==='mare',a.label)
  assert.ok(Math.abs(f.d.height)<.001,a.label)
  assert.ok(f.d.rel.length()<.001,a.label)
  assert.equal(f.phase,f.d.water?'Splashdown':'Landed')
  const n=f.d.n.clone()
  for(let i=0;i<30;i++)f.advance(.05)
  assert.equal(f.s.destroyed,'')
  assert.ok(f.s.onGround&&Math.abs(f.d.height)<.01)
  assert.equal(f.d.id,a.world)
  assert.ok(n.angleTo(f.d.n)<.001)
  assert.equal(f.surfacePoint?.id,a.world)
 }
 f.reset()
 assert.equal(f.surfacePoint,undefined)
 assert.equal(placeSite(f,'?'),false)
 assert.equal(placeSurface(f,'neptune',0,0),false)
 assert.equal(placeSurface(f,'moon',NaN,0),false)
 assert.equal(placeSurface(f,'mars',105,88),false)
})
test('a landing link reproduces terrain coordinates after the world turns',()=>{
 const f=new Flight(),g=new Flight()
 assert.equal(fieldKey(f),undefined)
 for(const key of ['mw4w3,-76,-82','mw226w2,52,142','mw24w3,-76,-168','mw4r4,-76,128','mw3r5,-74,-106','mw226w2,-74,66','earth,13.4,39.12','bennu,0,-12.47','venus,78.11597,180']){
  assert.ok(placeSite(f,key),key)
  for(let i=0;i<60;i++)f.advance(.1)
  const shared=fieldKey(f)!
  assert.ok(placeSite(g,shared),key)
  assert.equal(f.d.id,g.d.id)
  assert.equal(g.s.onGround,true)
  assert.equal(g.s.vehicle,'pl01')
  assert.ok(Math.abs(g.surfacePoint!.lat-f.surfacePoint!.lat)<1e-7)
  const dx=Math.abs(g.surfacePoint!.lon-f.surfacePoint!.lon)
  assert.ok(Math.min(dx,Math.abs(360-dx))<1e-7)
  assert.equal(g.d.water,f.d.water)
 }
})
test('invalid surface links leave an existing flight alone',()=>{
 const f=new Flight(),state=f.snapshot()
 for(const key of ['toString,1,1','constructor,1,1','mw0r4,12,0','mw4r3,0,1','mw176g2,0,0','jupiter,0,0','sun,1,1','earth,±0,1','earth,1e1,1','earth,,1','earth,1,','earth,0,0,0','earth,89,-181','earth,-91,180','moon, 0,1','moon,0.12,3&start=sun','mw200000000000r1,1,1','cygnus,0,0']){
  assert.equal(placeSite(f,key),false,key)
  assert.deepEqual(f.snapshot(),state)
 }
})
test('all five galactic field trips start at their advertised locations',()=>{
 const f=new Flight()
 for(const a of otherSites){
  const key=[a.world,a.lat,a.lon].join(',')
  assert.ok(placeSite(f,key))
  assert.equal(f.d.id,a.world)
  assert.equal(f.d.b.name,a.name)
  assert.equal(siteAt(f)?.id,a.id)
  assert.equal(f.d.water,a.id==='riuniel-d')
  assert.ok(fieldKey(f)?.startsWith(a.world+','))
 }
})
test('random field trips find reproducible daylight, with stationary contact',()=>{
 const f=new Flight(),rng=stream(29386653,3492)
 const names=new Set<string>()
 for(let i=0;i<100;i++){
  const key=chooseField(rng)
  assert.ok(placeSite(f,key),key)
  const light=f.e.sunDir(f.d.id).dot(f.d.n)
  assert.ok(light>.17&&light<.82,key+' '+light)
  assert.ok(f.s.onGround&&Math.abs(f.d.height)<.001&&f.d.rel.length()<.001)
  assert.equal(fieldKey(f),key)
  names.add(f.d.id)
 }
 assert.equal(names.size,100)
})
test('uncrewed flight keeps the bare flight model and ignores emergencies',()=>{
 const f=new Flight(),t=new Flight()
 assert.equal(f.s.services,undefined)
 assert.equal(emergency(f,'solar'),false)
 for(let i=0;i<20;i++){f.advance(.1);t.advance(.1)}
 assert.deepEqual(t.snapshot(),f.snapshot())
 const h=configure(f.s,true)!
 h.oxygen-=2;h.parts-=1
 const o=h.oxygen
 configure(f.s,false)
 assert.equal(survival(f),undefined)
 f.advance(.5)
 assert.equal(configure(f.s,true)!.oxygen,o)
 assert.equal(h.parts,3)
 f.reset('moon')
 assert.equal(survival(f),undefined)
})
test('isolation buys time to make a component repair, which consumes one kit',()=>{
 const f=new Flight()
 const h=configure(f.s,true)!
 f.setRate(5000);f.paused=true
 assert.ok(emergency(f,'hull'))
 assert.equal(f.rate,1)
 assert.equal(f.paused,true)
 assert.equal(damage(f)[0].location,'starboard')
 updateServices(f,70)
 assert.ok(h.pressure<80&&h.pressure>68)
 setService(f,'isolate')
 updateServices(f,240)
 assert.ok(h.pressure>95)
 assert.equal(h.parts,4)
 assert.ok(!repair(f,'hull',NaN)&&!repair(f,'unknown',1))
 for(let i=0;i<5;i++)assert.ok(repair(f,'hull',.2))
 assert.equal(h.parts,3)
 assert.ok(!repair(f,'hull',1))
 assert.ok(!h.isolated)
 assert.equal(alarm(h),'')
 h.parts=0
 emergency(f,'engine')
 assert.equal(f.s.available,0)
 assert.equal(repair(f,'engine',1),false)
 serviceShip(f.s)
 assert.ok(f.s.available>0)
 assert.equal(h.parts,4)
})
test('the power bus can fail, backup guidance spends power and low power extends life',()=>{
 const f=new Flight(),h=configure(f.s,true)!
 emergency(f,'avionics')
 assert.match(f.navigate('warp','moon'),/offline/)
 setService(f,'backup')
 assert.equal(h.battery,h.capacity-1)
 assert.ok(h.health[3]>.25)
 emergency(f,'power')
 updateServices(f,100)
 const load=h.energyRate
 setService(f,'power')
 updateServices(f,100)
 assert.ok(load<h.energyRate&&h.energyRate<0)
 h.battery=0
 updateServices(f,100)
 assert.equal(f.s.available,0)
 assert.equal(h.battery,0)
 assert.ok(!f.ap)
 assert.match(f.navigate('warp','moon'),/offline/)
 repair(f,'power',1)
 updateServices(f,10)
 assert.ok(h.battery>0)
})
test('decompression, heating and particle exposure have distinct mitigations and consequences',()=>{
 for(const item of incidents){
  const f=new Flight()
  const h=configure(f.s,true)!
  assert.ok(emergency(f,item.id))
  assert.ok(alarm(h))
  if(item.id==='solar'){
   const safe=Flight.branch(f.snapshot())
   setService(safe,'shelter')
   for(let j=0;j<600;j++)updateServices(safe,1)
   assert.ok(survival(safe)!.exposure<12)
   assert.equal(survival(safe)!.storm,0)
   assert.equal(survival(safe)!.danger,0)
  }
  if(['solar','hull','radiator','life support'].includes(item.id)){
   let end=''
   for(let t=0;t<50000&&!end;t+=5)end=updateServices(f,5)
   assert.match(end,/Crew incapacitated/)
  }
 }
})
test('local frame occultation reduces collector input',()=>{
 const f=new Flight()
 const light=f.e.sunDir('earth').normalize()
 f.s.p.copy(light).multiplyScalar(7200e3);f.d=instruments(f.s,f.e)
 const noon=irradiance(f)
 f.s.p.negate();f.d=instruments(f.s,f.e)
 assert.ok(noon>.95&&noon<1.06)
 assert.equal(irradiance(f),0)
})
test('forecasts and checkpoints keep each module independent, including a deployed lander',()=>{
 const f=new Flight('moon','galactica')
 const h=configure(f.s,true)!
 emergency(f,'power')
 const original=f.snapshot(),trial=Flight.branch(original)
 assert.ok(repair(trial,'power',1))
 assert.equal(h.health[1],0)
 assert.equal(original.body.services!.health[1],0)
 assert.equal(original.body.services!.parts,24)
 f.deployLander()
 assert.ok(f.carrier)
 assert.equal(f.s.spec.name,'PL-01')
 assert.equal(survival(f)!.health[1],1)
 assert.equal(f.carrier.services!.health[1],0)
 const journal=new Journal(f)
 assert.ok(journal.save())
 const id=journal.saves[0].id
 const p=f.s.p.clone()
 f.reset('earth','starship')
 assert.ok(journal.load(id))
 assert.ok(f.paused&&!f.ap&&f.carrier)
 assert.ok(f.s.p.equals(p))
 assert.equal(f.carrier.services!.health[1],0)
 assert.equal(f.s.vehicle,'pl01')
})
test('journal records real transitions once, limits saves and preserves notes',()=>{
 const f=new Flight()
 const j=new Journal(f)
 j.rows=[];j.saves=[]
 for(let n=0;n<40;n++)j.tick('','')
 assert.equal(j.rows.length,1)
 j.tick('Spacewalk','Cabin leak')
 j.tick('Spacewalk','Cabin leak')
 assert.equal(j.rows.length,3)
 assert.equal(j.add(' '),false)
 j.add('Permanent observation')
 for(let n=0;n<420;n++)j.add('Telemetry '+n,'science')
 assert.equal(j.rows.length,400)
 assert.ok(j.rows.some(e=>e.text==='Permanent observation'))
 for(let n=0;n<10;n++){f.advance(.1);assert.ok(j.save())}
 assert.equal(j.saves.length,5)
 f.navigate('warp','mars')
 assert.ok(f.jump)
 assert.ok(!j.save())
 const snap=j.saves[2]
 f.reset('moon')
 assert.ok(j.load(snap.id))
 assert.ok(f.paused)
 assert.equal(f.s.primary,'earth')
 assert.equal(f.time,snap.state.ephemeris.time)
 j.forgetSave(snap.id)
 assert.ok(!j.load(snap.id))
})
test('music responds to actual environmental and propulsion states',()=>{
 const f=new Flight('earth')
 assert.equal(soundtrack(f),'Traces')
 assert.equal(soundtrack(f,true),'Meridian')
 f.navigate('warp','gargantua')
 assert.equal(soundtrack(f),'Passage')
 f.reset('gargantua')
 assert.equal(soundtrack(f),'Redshift')
 f.reset('earth')
 configure(f.s,true);emergency(f,'radiator')
 assert.equal(soundtrack(f),'Aerobrake')
 placeSite(f,'europa')
 assert.equal(soundtrack(f),'Meridian')
})
