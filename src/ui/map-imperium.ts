import {imperialRegion,imperialBodies,imperialHosts,imperialIds,isImperial,isImperialRegion,isImperialStar,worldOf,type ImperialBody} from '../imperium/orbits'
import {regions,type Region} from '../sim/world'
import {imperialQuery,imperialTerms} from '../imperium/places'

export const searchKey=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'')
type Match={id:ImperialBody,rank:number,alias?:string}
const names=imperialBodies.map(id=>{
 const star=isImperialStar(id)
 const body=star?imperialHosts[id]:worldOf(id)
 const aliases=isImperial(id)?worldOf(id).aliases:[]
 const places=isImperial(id)?imperialTerms(worldOf(id)).map(searchKey):[]
 return {id,name:searchKey(body.name),places,aliases:aliases.map(label=>({label,key:searchKey(label)}))}
})

// Both charts use the same alias ranking. Keep broad queries compact without
// losing an exact name, even when it overlaps a more famous place.
export function imperialMatches(input:string):Match[]{
 const q=searchKey(imperialQuery(input))
 if(q==='dune'||q==='imperium')return imperialIds.slice(0,8).map((id,i)=>({id,rank:i?2:0,alias:q==='dune'&&!i?'Dune':undefined}))
 if(!q)return []
 const matches:Match[]=[]
 for(const {id,name,aliases,places} of names){
  const score=(s:string)=>s===q?0:s.startsWith(q)?1:s.includes(q)?2:3
  let rank=id===q?0:score(name),alias:string|undefined
  for(const a of aliases)if(score(a.key)<rank){rank=score(a.key);alias=a.label}
  // Return the world, without presenting a city or a house as its alias.
  if(rank>0&&places.includes(q)){rank=1;alias=undefined}
  else if(rank>2&&q.length>=4&&places.some(k=>k.includes(q)))rank=2
  if(rank<3)matches.push({id,rank,alias})
 }
 return matches.sort((a,b)=>a.rank-b.rank).slice(0,18)
}

// Keep a few recognizable destinations in the same chart as real
// systems. Plot other systems when selected to avoid obscuring nearby stars.
export const featuredWorlds=['arrakis','ix','caladan','giedi'] as const
export const featuredSystems=featuredWorlds.map(id=>imperialRegion[id])
// Additional systems are charted on demand. A selected remote system and
// the pilot's current one must both stay visible when planning a crossing.
export function chartRegions(current:Region,selected?:Region):Region[]{
 const extra=(r:Region)=>isImperialRegion(r)||r.startsWith('mw')
 const chart=extra(current)?[current,...regions]:[...regions]
 if(selected&&selected!==current&&extra(selected))chart.unshift(selected)
 return [...new Set([...chart,...featuredSystems])]
}
