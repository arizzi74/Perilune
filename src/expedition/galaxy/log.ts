import {isGalaxyBody,GalaxyId,galaxyAddress} from './ids'
import {bodyAt,systemAt,validSystemAddress} from './model'

type RecordEntry={id:GalaxyId,bookmark?:boolean,landed?:boolean,visited?:boolean}
const galaxyStorage='perilune.galaxy.v1'
export class DiscoveryLog{
 private entries=new Map<string,RecordEntry>()
 stored=true
 constructor(){
  try{
   const json=JSON.parse(localStorage.getItem(galaxyStorage)??'[]')
   if(!Array.isArray(json))return
   for(const a of json){
    if(!a||typeof a.id!=='string'||!isGalaxyBody(a.id)||!validSystemAddress(galaxyAddress(a.id)!))continue
    this.entries.set(a.id,{id:a.id,bookmark:a.bookmark===true,landed:a.landed===true,visited:a.visited===true})
   }
  }catch{this.stored=false}
 }
 private put(entry:RecordEntry){
  this.entries.delete(entry.id)
  if(entry.bookmark||entry.visited)this.entries.set(entry.id,entry)
  try{
   localStorage.setItem(galaxyStorage,JSON.stringify([...this.entries.values()]))
   this.stored=true
  }catch{this.stored=false}
 }
 get visitedCount(){
  let count=0
  for(const entry of this.entries.values())if(entry.visited)count++
  return count
 }
 has(id:string){return !!this.entries.get(id)?.bookmark}
 toggle(id:GalaxyId){
  this.put({...this.entries.get(id),id,bookmark:!this.has(id)})
  return this.has(id)
 }
 visit(id:GalaxyId,landed:boolean){
  const before=this.entries.get(id)
  if(before?.visited&&(!landed||before.landed))return false
  this.put({...before,id,visited:true,landed})
  return true
 }
 seen(id:string){return this.entries.get(id)}
 list(mode:'saved'|'visited'){
  const all=[...this.entries.values()].reverse()
  return all.filter(e=>mode==='saved'?e.bookmark:e.visited).flatMap(entry=>{
   const system=systemAt(galaxyAddress(entry.id)!),body=bodyAt(system,entry.id)
   return body?[{system,body}]:[]
  })
 }
}
