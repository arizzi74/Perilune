import type {Flight} from '../sim/flight'

// This timeline lives on the flight clock. Pausing, accelerating time and
// restoring a recording must all reproduce exactly the same encounter.
export const ENCLOSURE=56
export const SECOND_SUN=ENCLOSURE+40
export type Odyssey={chapter:'landing'|'moon'|'jupiter',since:number,guided:boolean}
type Clock=Pick<Flight,'time'|'odyssey'>

export function validOdyssey(o:unknown,time:number):o is Odyssey{
 if(!o||typeof o!=='object'||Array.isArray(o))return false
 const a=o as Odyssey
 return Object.keys(o).length===3&&(a.chapter==='landing'||a.chapter==='moon'||a.chapter==='jupiter')&&
  typeof a.guided==='boolean'&&Number.isFinite(a.since)&&a.since>=0&&a.since<=time
}
export const lunarAge=({time,odyssey:o}:Clock)=>o?.chapter==='moon'?Math.max(0,time-o.since):-1
export const swarmAge=({time,odyssey:o}:Clock)=>o?.chapter==='jupiter'?Math.max(0,time-o.since):-1
export const novaAge=(f:Clock)=>swarmAge(f)-ENCLOSURE
