import {imperiumWorlds,type ImperiumWorld,type ImperiumId} from './worlds'
import {imperialQuery,imperialTerms,placeKey as key} from './places'
export const collectionTypes={
 all:'All worlds',filmed:'On screen',landmarks:'Landmark views',original:'Original novels',expanded:'Expanded fiction',screen:'Adaptation only',reference:'Companions',found:'Recovered',unseen:'Unvisited'
} as const
// Worlds visited in Villeneuve’s trilogy or Dune: Prophecy. Their source
// labels still identify the books in which the worlds first appeared.
const filmed=new Set(['arrakis','caladan','giedi','salusa','kaitain','wallach','lankiveil','enfeil'])
export const landingPortraits:ReadonlySet<string>=new Set<ImperiumId>([
 'arrakis','ix','caladan','giedi','salusa','kaitain','tleilax','richese','wallach','enfeil',
 'chapterhouse','rossak','poritrin','junction','corrin','ecaz','hagal','tupile','lankiveil',
 'ginaz','buzzell','arvon','krelln','ven'
])
export type LibraryFilter=keyof typeof collectionTypes
export const collectionLabel=(w:ImperiumWorld)=>collectionTypes[w.source]
const words=imperiumWorlds.map(w=>{
 const places=imperialTerms(w).map(key)
 return {w,title:key(w.name),matches:[w.id,...w.aliases].map(key),places,
  terms:key([w.name,w.id,w.star,w.biome,w.parent,w.artifact,w.artifactKind,...w.aliases,...places].join(' '))}
})
export function findWorlds(query:string,filter:LibraryFilter='all',found:(w:ImperiumWorld)=>boolean=()=>false){
 const phrase=imperialQuery(query),q=phrase==='imperium'?'':phrase,search=q.split(' ')
 const score=({title,matches,places}:typeof words[number])=>title===q?0:matches.includes(q)?1:places.includes(q)?2:title.startsWith(q)?3:4
 const list=words.filter(({w,terms})=>{
  if(filter==='landmarks'?!landingPortraits.has(w.id):filter==='filmed'?!filmed.has(w.id):filter==='found'?!found(w):filter==='unseen'?found(w):filter!=='all'&&w.source!==filter)return false
  return !q||search.every(k=>terms.includes(k))
 })
 if(q)list.sort((a,b)=>score(a)-score(b))
 return list.map(m=>m.w)
}
