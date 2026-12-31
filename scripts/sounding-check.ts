// Compare the forecast to both direct orbital entry and an interstellar
// approach. A bad forecast should fail the run. A predicted heat-shield
// failure is a valid outcome for a high-energy entry on a massive giant.
import './terrain'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {Flight,soundings} from '../src/sim/flight'
import {forecast} from '../src/sim/forecast'
import {HULL_LIMIT,PRESSURE_LOSS} from '../src/sim/columns'
import {B} from '../src/sim/world'

const profiles=process.argv.includes('--profiles')
function fly(f:Flight,step:number){
 for(let i=0;i<24000&&f.ap;i++)f.advance(step)
 assert.equal(f.ap,false,f.scenario+' did not finish')
 for(const field of [f.time,f.d.alt,f.d.wind,f.s.windPhase,f.s.peakG,f.d.air.pressure])assert.ok(Number.isFinite(field),f.scenario)
 if(f.s.destroyed===PRESSURE_LOSS){
  assert.ok(f.d.air.pressure>=HULL_LIMIT&&f.s.chuteStage===0)
  assert.ok(f.record.series().some(p=>p.pressure>1.8e6&&p.pressure<8e7&&p.chute===0))
 }
}
if(profiles){
 mkdirSync('checks',{recursive:true})
 for(const start of ['earth-entry','jupiter-entry','saturn','uranus','neptune','kepler16b'] as const){
  const f=new Flight(start)
  if(start!=='earth-entry'&&start!=='jupiter-entry')f.navigate('entry',start)
  fly(f,.075)
  if(start==='earth-entry')assert.ok(f.s.onGround)
  else assert.equal(f.s.destroyed,PRESSURE_LOSS)
  const name=f.d.b.name.replaceAll(' ','')
  const rec=f.record,last=rec.series().at(-1)!
  writeFileSync('checks/Perilune-'+name+'-entry.csv',rec.csv())
  console.log(name,rec.count,'samples',last.t.toFixed(2),'s',rec.heaviest!.load.toFixed(3),'g',(last.alt/1000).toFixed(2),'km')
 }
}else{
 let deep=0
 for(const id of soundings){
  const prediction=forecast({seed:new Flight().snapshot(),course:{target:id,mode:'entry',km:B[id].orbit/1000},trajectory:false})
  const storm=new Flight(`${id}-storm`)
  fly(storm,.143)
  assert.equal(storm.s.destroyed,PRESSURE_LOSS,id)
  for(const start of [id,'earth'] as const){
   const f=new Flight(start)
   f.navigate('entry',id)
   assert.ok(f.ap,id)
   fly(f,.143)
   assert.equal(f.s.destroyed,prediction.error||PRESSURE_LOSS,id+' from '+start)
  }
  if(!prediction.error)deep++
  console.log(B[id].name,'·',Math.round(-storm.d.alt/1000),'km at hull limit · orbital entry ·',prediction.error||'reaches 1,000 bar')
 }
 console.log('PASS',soundings.length*3,'approaches,',deep,'successful orbital entries,',soundings.length,'deep soundings')
}
