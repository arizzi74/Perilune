// Optional numerical validation. Run npx tsx scripts/check-tidal-entry.ts
// for full descents, or --windows to check only ignition plans.
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {slot} from '../src/sim/warp'
import {B} from '../src/sim/world'
import {instruments} from '../src/sim/telemetry'
import {entryWindow} from '../src/sim/tidal-entry'
import {PRESSURE_LOSS} from '../src/sim/columns'
import {surveyPeriod} from '../src/sim/survey'

const id='wasp12b',planet=B[id],onlyWindows=process.argv.includes('--windows')
const epochs=20,offsets=24
let windows=0,later=0,longest=0,flightCount=0
function start(epoch:number,alt:number,inc?:number){
 const f=new Flight(id)
 f.e.at(epoch)
 const a=slot(id,alt,f.e,epoch,inc)
 f.s.place(id,a.p,a.u,a.q)
 f.d=instruments(f.s,f.e)
 f.setRate(2000)
 return f
}
function drift(f:Flight,end:number){
 for(let i=0;f.time<end-1e-5;i++){
  assert.ok(i<5000&&f.d.alt>planet.atmos&&f.d.id===id&&!f.s.destroyed,'Lost parking orbit')
  f.advance(Math.min(.2,(end-f.time)/f.actualRate))
 }
}
for(const height of [3e7,3.3e7,planet.orbit,36131000]){
 for(let i=0;i<epochs;i++){
  const t=surveyPeriod(id)!*i/epochs
  const f=start(t,height),step=f.orbitPeriod/offsets
  for(let n=0;n<offsets;n++){
   drift(f,t+n*step)
   const plan=entryWindow(f.s,f.time)
   assert.ok(plan&&plan.dv<f.s.deltaV&&plan.delay>=0&&plan.delay<f.orbitPeriod,'No entry window '+[height,i,n])
   windows++
   if(plan.delay)later++
   longest=Math.max(plan.delay,longest)
  }
 }
}
console.log(windows,'windows,',later,'delayed. Longest wait',longest.toFixed(1),'s')
function descend(height:number,inc?:number,coast=0,epoch=0){
 const f=start(epoch,height,inc)
 drift(f,epoch+coast)
 f.setTimeAuto()
 f.navigate('entry',id)
 assert.ok(f.ap,f.events[0].text)
 const delay=(f.guidance?.tidalIgnition??f.time)-f.time
 for(let i=0;i<13500&&f.ap&&!f.s.destroyed;i++)f.advance(.143)
 const bar=f.d.air.pressure/100000
 const status=[height/1000,inc??'Auto',coast.toFixed(0),delay.toFixed(0),f.s.impulse.toFixed(1),f.s.peakG.toFixed(1),f.s.ablation.toFixed(3),bar.toFixed(2),f.s.destroyed||f.events[0].text].join('\t')
 console.log(status)
 assert.equal(f.d.id,id,status)
 assert.equal(f.s.destroyed,PRESSURE_LOSS,status)
 assert.ok(bar>=1000&&bar<1001,status)
 flightCount++
}
if(!onlyWindows){
 console.log('km\tplane\tcoast\twait\tm/s\tpeak g\twear\tbar\tresult')
 for(const height of [26087000,3e7,planet.orbit]){
  for(const inc of [undefined,0,45,90,135,180])descend(height,inc)
 }
 for(const coast of [1200,3600,11000,14300,17000,24000,30000,51700])descend(planet.orbit,undefined,coast)
 for(let i=1;i<=8;i++)descend(planet.orbit,undefined,i*3423,i*surveyPeriod(id)!/9)
 console.log(flightCount,'successful full descents')
}
