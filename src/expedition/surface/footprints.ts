import type {V} from '../../sim/math'
import type {Footprint} from './path'

// A long traverse can encounter thousands of trees. Index the whole
// footprint, rather than only its centre, for fast local collision tests.
const cell=32,slack=3
function key(i:number,j:number){return i*1048576+j}
const empty:Footprint[]=[]

export class Footprints{
 private bins=new Map<number,Footprint[]>()
 clear(){this.bins.clear()}
 add(c:Footprint){
  const r=c.r+slack
  const i0=Math.floor((c.x-r)/cell),j0=Math.floor((c.z-r)/cell)
  const i1=Math.floor((c.x+r)/cell),j1=Math.floor((c.z+r)/cell)
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
   const k=key(i,j),bin=this.bins.get(k)
   if(bin)bin.push(c)
   else this.bins.set(k,[c])
  }
 }
 nearby(x:number,z:number,r:number){
  if(r<=slack)return this.bins.get(key(Math.floor(x/cell),Math.floor(z/cell)))??empty
  const matches=new Set<Footprint>()
  for(let i=Math.floor((x-r)/cell);i<=Math.floor((x+r)/cell);i++){
   for(let j=Math.floor((z-r)/cell);j<=Math.floor((z+r)/cell);j++){
    for(const c of this.bins.get(key(i,j))??empty)matches.add(c)
   }
  }
  return [...matches]
 }
 resolve(p:V,radius:number){
  let moved=false
  for(const a of this.nearby(p.x,p.z,radius)){
   const dx=p.x-a.x,dz=p.z-a.z,r=a.r+radius
   if(Math.abs(dx)>=r||Math.abs(dz)>=r||dx*dx+dz*dz>=r*r)continue
   const d=Math.hypot(dx,dz)
   p.x=a.x+(d?dx/d:1)*r
   p.z=a.z+(d?dz/d:0)*r
   moved=true
  }
  return moved
 }
}
