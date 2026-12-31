import type {Flight} from '../sim/flight'
import {worldOf,isImperial} from './orbits'

export function grading(f:Flight){
 const id=f.s.primary
 if(!isImperial(id)||f.jump||f.s.deep)return 0
 if(id==='giedi')return 2
 if(!f.port)return 0
 const w=worldOf(id)
 if(w.biome==='desert')return 1
 if(w.biome==='storm'||w.biome==='ocean'||id==='ix')return 3
 return 4
}
let reduced:MediaQueryList|undefined
export function shimmerClock(f:Flight){
 if(typeof matchMedia==='function'&&(reduced??=matchMedia('(prefers-reduced-motion: reduce)')).matches)return -1
 return f.time%4000
}
