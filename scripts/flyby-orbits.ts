// Build the deterministic 60 s reference integration only when redesigning
// the Earth departure. Run npx tsx scripts/flyby-orbits.ts before flyby-plan.
import {mkdirSync,writeFileSync} from 'node:fs'
import {Ephemeris} from '../src/sim/world'
const e=new Ephemeris(),rows=24*1450/2+1,record=e.snapshot().states.length*6
const series=new Float64Array(rows*record)
for(let i=0;i<rows;i++){
 e.at(7200*i)
 series.set(e.snapshot().states.flat(),i*record)
 if(i%2400===0)console.log(i/12,'days')
}
mkdirSync('checks/assist',{recursive:true})
writeFileSync('checks/assist/ephemeris.f64',new Uint8Array(series.buffer))
