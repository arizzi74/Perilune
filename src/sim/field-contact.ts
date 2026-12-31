import {clamp,v} from './math'
import {B,type Ephemeris} from './world'
import {addedIds} from './solar'
import {heightAt,irregular,terrainHeightAllowance} from './terrain'
import type {Craft} from './ship'

const rocks=addedIds.filter(irregular).map(id=>({id,outer:B[id].r+terrainHeightAllowance(id)}))

// Cutting a field cannot cancel ordinary momentum. Check a fast coast
// across a small body even when neither endpoint enters its sphere of
// influence. Use the same relief and hull radius as the flight instruments.
export function rockContact(s:Craft,e:Ephemeris,dt:number){
 const origin=e.get(s.primary),hull=s.spec.gearHeight
 let hit:{id:typeof rocks[number]['id'],time:number}|undefined
 for(const {id,outer} of rocks){
  const body=e.get(id),limit=outer+hull
  const x=s.p.x+(origin.p.x-body.p.x),dx=(s.u.x+(origin.v.x-body.v.x))*dt
  if(Math.abs(x)>limit+Math.abs(dx))continue
  const y=s.p.y+(origin.p.y-body.p.y),dy=(s.u.y+(origin.v.y-body.v.y))*dt
  if(Math.abs(y)>limit+Math.abs(dy))continue
  const z=s.p.z+(origin.p.z-body.p.z),dz=(s.u.z+(origin.v.z-body.v.z))*dt
  if(Math.abs(z)>limit+Math.abs(dz))continue
  const p=v(x,y,z),travel=v(dx,dy,dz),length2=travel.lengthSq()
  // The ship and the body follow linear paths over one short drift.
  const centre=length2?-p.dot(travel)/length2:0
  if(p.clone().addScaledVector(travel,clamp(centre)).lengthSq()>limit*limit)continue
  const normal=v(),b=B[id],axes=e.axes(id)
  const half=length2?Math.sqrt(Math.max(0,limit*limit-normal.copy(p).addScaledVector(travel,centre).lengthSq())/length2):1
  const start=clamp(centre-half),end=clamp(centre+half)
  const strikes=(t:number)=>{
   normal.copy(p).addScaledVector(travel,t)
   const range=normal.length()
   if(range<=hull)return true
   normal.divideScalar(range).applyAxisAngle(b.pole,-b.spin*t*dt)
   return range<=hull+b.r+heightAt(id,normal,b.r,axes,e.time+dt*t)
  }
  // Sample only the short chord inside the terrain envelope. Refine the
  // first contact rather than dropping the ship at the far endpoint.
  const count=Math.max(2,Math.ceil(48*(end-start)*Math.sqrt(length2)/limit))
  let left=start
  for(let i=0;i<=count;i++){
   let right=start+(end-start)*i/count
   if(strikes(right)){
    for(let n=0;n<16;n++){
     const mid=(left+right)*.5
     if(strikes(mid))right=mid
     else left=mid
    }
    if(!hit||dt*right<hit.time)hit={id,time:dt*right}
    break
   }
   left=right
  }
 }
 return hit
}
