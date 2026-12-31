import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {instruments} from '../src/sim/telemetry'
import {cross,orient} from '../src/sim/math'
import {EntryRecord} from '../src/sim/record'
import {HULL_LIMIT} from '../src/sim/columns'

for(const scenario of ['earth-entry','jupiter-entry'] as const){
 test(scenario+' history includes exact heating, load and terminal readings',()=>{
  const f=new Flight(scenario)
  for(let i=0;i<5000&&f.ap;i++)f.advance(.075)
  const log=f.record,rows=log.series()
  assert.equal(log.active,false)
  assert.equal(log.start,0)
  assert.equal(rows[0].t,0)
  assert.equal(log.world,f.s.primary)
  assert.ok(rows.length>800)
  assert.ok(rows.every((p,i)=>Object.values(p).every(Number.isFinite)&&(!i||p.t>rows[i-1].t)))
  assert.equal(Math.max(...rows.map(p=>p.heat)),f.s.peakHeat)
  assert.equal(Math.max(...rows.map(p=>p.load)),f.s.peakG)
  assert.equal(f.time,rows.at(-1)!.t)
  assert.ok(rows.some(p=>p.chute===1))
  assert.ok(rows.some(p=>p.chute===2))
  if(scenario==='jupiter-entry'){
   const delay=rows.find(p=>p.chute===2)!.t-rows.find(p=>p.chute===1)!.t
   assert.ok(delay>=1-1e-8&&delay<1.10)
   assert.ok(rows.at(-1)!.pressure>=HULL_LIMIT)
   assert.ok(rows.at(-1)!.alt< -500000)
  }else assert.ok(f.s.onGround&&rows.at(-1)!.air<1)
  const csv=log.csv().trim().split('\r\n')
  assert.equal(csv.length,rows.length+1)
  assert.ok(csv.every(row=>row.split(',').length===16))
  assert.equal(csv[0].split(',').at(-1),'east_wind_m_s')
  assert.ok(Math.abs(Number(csv.at(-1)?.split(',').at(-1))-f.d.wind)<1e-5)
  assert.ok(csv[1].startsWith(f.s.primary+',0,0,'))
  f.reset('io')
  assert.equal(f.record.count,0)
 })
}
test('Flight recorder skips orbit and planning, and bounds long histories',()=>{
 const f=new Flight()
 f.setRate(2000)
 for(let i=0;i<200;i++)f.advance(.1)
 assert.equal(f.record.count,0)
 const g=Flight.branch(new Flight('earth-entry').snapshot())
 g.advance(.1)
 assert.equal(g.record.count,0)
 const record=new EntryRecord()
 const h=new Flight('earth-entry')
 for(let i=0;i<40000;i++){
  h.s.load=i===395?21:1
  record.observe(i,h.d,h.s)
 }
 assert.ok(record.series().length<6404)
 assert.ok(record.series().some(s=>s.t===395&&s.load===21))
})

for(const scenario of ['earth-entry','jupiter-entry'] as const){
 test(scenario+' allows staged manual recovery with the same canopy limits',()=>{
  const f=new Flight(scenario)
  assert.match(f.setParachutes(true),/manual flight/)
  f.cancel()
  assert.match(f.setParachutes(true),/too thin|Slow down/)
  assert.equal(f.s.chuteStage,0)
  f.navigate('entry',scenario==='earth-entry'?'earth':'jupiter')
  for(let i=0;i<5000&&f.ap&&f.s.chuteStage===0;i++)f.advance(.002+Math.min(.045,Math.max(0,f.d.mach-1)))
  assert.equal(f.s.chuteStage,1)
  f.cancel()
  assert.match(f.setParachutes(true),/already/)
  const pilot=f.s.pilotTime
  for(let i=0;i<2000&&f.s.chuteStage===1;i++)f.advance(.1)
  assert.equal(f.s.chuteStage,2)
  assert.ok(f.s.chute>0)
  if(scenario==='jupiter-entry')assert.ok(pilot<=1)
  assert.match(f.setParachutes(false),/released/)
  assert.equal(f.s.chute,0)
  assert.equal(f.s.chuteStage,0)
  assert.ok(f.s.chutesSpent)
  assert.match(f.setParachutes(true),/No spare/)
  assert.equal(f.s.chuteStage,0)
  if(scenario==='earth-entry'){
   f.navigate('entry','earth')
   for(let i=0;i<5000&&f.ap;i++)f.advance(.075)
   assert.ok(f.s.onGround&&f.lastContact<1,'Main engines must recover an early cutaway')
  }
 })
}

test('The pilot can initiate canopy deployment, and cutting away is final',()=>{
 const f=new Flight('earth-entry')
 f.cancel()
 const {s,d}=f
 s.p.setLength(d.b.r+4500)
 s.u.copy(cross(d.b.pole,s.p)).multiplyScalar(d.b.spin).addScaledVector(d.n,-130)
 s.q.copy(orient(d.n,d.east))
 f.d=instruments(s,f.e)
 assert.match(f.setParachutes(true),/Drogue/)
 assert.equal(s.chuteStage,1)
 assert.equal(s.shieldOpen,false)
 f.advance(.25)
 assert.ok(s.chute>0)
 assert.match(f.setParachutes(false),/released/)
 assert.equal(s.chute,0)
 assert.match(f.setParachutes(true),/No spare/)
 f.reset('earth-entry')
 assert.equal(f.s.chutesSpent,false)
})
