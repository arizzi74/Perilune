// From the project root run npx tsx scripts/check-parking.ts
// Append IDs to limit the run, e.g. npx tsx scripts/check-parking.ts wasp12b
// For longer checks use PERIODS=12 npx tsx scripts/check-parking.ts cancrie
// A two-period coast from each scenario's launch epoch can reveal immediate
// losses. It does not establish long-term stability or cover every epoch.
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {B,ids,outerIds,type Id} from '../src/sim/world'
import {instruments} from '../src/sim/telemetry'
import {slot} from '../src/sim/warp'

const selected=process.argv.slice(2)
const periods=Number(process.env.PERIODS??2)
assert.ok(Number.isFinite(periods)&&periods>0,'PERIODS must be a positive number')
const cases:Id[]=[...ids,...outerIds,'mw51705241857w3']
for(const id of selected)assert.ok(cases.includes(id as Id),'Unknown parking check '+id)

function coast(id:Id,inc?:number){
 const f=new Flight(id,'pl01')
 assert.equal(f.d.id,id)
 if(inc!==undefined){
  const pose=slot(id,B[id].orbit,f.e,f.time,inc)
  f.s.place(id,pose.p,pose.u,pose.q)
  f.d=instruments(f.s,f.e)
 }
 const start=f.time,period=f.orbitPeriod,prop=f.s.prop,alt=f.d.alt
 const end=start+periods*period
 let low=alt,high=alt,warning=''
 // Use the ordinary integrator and speed limits. Keep measurements at
 // most 1/300 period apart, irrespective of the selected playback rate.
 f.setRate(Math.min(4000,period/75))
 while(end-f.time>.001){
  const previous=f.time
  f.advance(Math.min(.25,period/300,(end-f.time)/f.actualRate))
  const {s,d}=f
  assert.ok(Number.isFinite(d.alt+d.speed+f.time),id+' invalid trajectory')
  if(s.destroyed)warning=s.destroyed
  else if(d.id!==id)warning='crossed into '+d.id
  else if(s.onGround)warning='surface contact'
  else if(d.b.atmos>0&&d.alt<=d.b.atmos)warning='atmospheric entry'
  if(warning)break
  assert.ok(f.time>previous,id+' clock stalled')
  low=Math.min(low,d.alt)
  high=Math.max(high,d.alt)
 }
 assert.equal(f.s.prop,prop)
 const elapsed=f.time-start
 const name=id+(inc===undefined?'':' '+inc+'°')
 const km=(x:number)=>(x/1000).toFixed(2)
 console.log((warning?'WARN ':'OK   ')+name.padEnd(19),
  km(alt)+' km initial, '+km(low)+'–'+km(high)+' km sampled,',
  (elapsed/period).toFixed(3)+' periods in '+elapsed.toFixed(1)+' s',warning)
 const expected=id==='wasp12b'&&inc!==undefined&&(warning==='atmospheric entry'||warning==='crossed into wasp12')
 if(warning&&!expected)process.exitCode=1
 return !!warning
}

let count=0,warnings=0
for(const id of cases){
 if(selected.length&&!selected.includes(id))continue
 if(coast(id))warnings++
 count++
}
console.log(count+' default starts, '+warnings+' short passes.')
if(!selected.length||selected.includes('wasp12b')){
 console.log('Additional WASP-12 b inclinations at the default height')
 for(const inc of [0,45,90,135,180])coast('wasp12b',inc)
}
