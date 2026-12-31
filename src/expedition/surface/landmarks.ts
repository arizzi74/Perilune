import {ridgeHeight} from './ridge-height'
import {clamp,mix,RAD,smooth,TAU,type V} from '../../sim/math'
import {noise} from '../../sim/terrain'
import type {Key} from '../../sim/world'
import {sites} from '../sites'
import {kind,type Landmark,type Layout,type P} from './batch'

const special=['alps','volcano','city','canyon','olympus'] as const
const named=sites.filter(s=>special.some(id=>s.id===id))
// Match on the rotating body, so flying manually into the same region
// reveals the same skyline as opening its shortcut in the expedition list.
export function nearby(id:Key,n:V):Landmark{
 if(id!=='mars'&&id!=='earth')return 'plain'
 const lat=Math.asin(clamp(n.y,-1,1))/RAD,lon=Math.atan2(n.z,n.x)/RAD
 for(const a of named){
  const reach=a.world==='mars'?.94:a.id==='city'?.118:a.id==='volcano'?.107:.194
  if(a.world===id&&Math.hypot(lat-a.lat,(lon-a.lon)*Math.cos(lat*RAD))<reach)return a.id as Landmark
 }
 return 'plain'
}
export function terrainType(id:Landmark){
 return id==='alps'?1:id==='volcano'?2:id==='city'?3:id==='olympus'?4:id==='canyon'?5:0
}

// Summit and scarp profiles start outside the landing field. The mesh
// now doubles as a walkable surface for the suit and suspension.
const alpine=Array.from({length:47},(_,j)=>[272+44*j+1.67*j*j,j===0?-108:j===46?-340:1])
const peaks=[
 [.005,1410,361,887],[.52,1620,608,917],[.73,2040,681,972],[1.13,3370,719,1720],
 [1.46,1890,674,1120],[1.97,1610,629,874],[2.43,2040,661,1431],[2.91,2994,945,1510],
 [3.65,1378,411,738],[4.07,2160,861,1307],[4.48,1810,678,1062],[5.16,1981,565,987],
 [5.52,1420,314,770],[6.02,2611,1078,1521]
].map(([a,d,h,r])=>({x:d*Math.cos(a),z:-d*Math.sin(a),h,r}))

function mountain(x:number,z:number,r:number){
 let rise=0
 for(const p of peaks){
  if(Math.abs(x-p.x)>p.r||Math.abs(z-p.z)>p.r)continue
  rise=Math.max(rise,p.h*(1-Math.hypot(x-p.x,z-p.z)/p.r))
 }
 const ridge=(d:number,q:number)=>1-Math.abs(2*noise(x/d,q,z/d)-1)
 const large=ridge(418,17),face=ridge(127,26),fracture=ridge(83,73)
 const ribs=.61*large+.27*face+.12*fracture
 return ((.72+.35*ribs)*rise+(.81*ribs+.17*large)*Math.min(201,r*.108))*smooth(r,275,682)
}
const escarpment=[
 [283,-114],[308,5],[371,16],[415,26],[471,51],[506,71],[534,94],[544,136],
 [551,172],[581,181],[634,192],[678,205],[701,239],[713,321],[718,339],
 [740,358],[813,374],[865,417],[887,486],[895,527],[935,531],[1003,538],
 [1217,565],[1588,631],[1854,714],[1960,875],[2155,919],[2276,948],[3318,505],[3764,-295]]
const flank=[
 [274,-217],[334,7],[406,14],[520,29],[644,62],[782,96],[996,136],[1221,205],[1495,294],
 [1761,401],[1974,522],[2281,639],[2517,747],[2779,861],[3143,962],[3720,620],[4385,-170]]

function peak(a:number,c:number,w:number){
 const theta=Math.abs(Math.atan2(Math.sin(a-c),Math.cos(a-c)))
 return Math.pow(Math.max(0,1-theta/w),1.2)
}
export function horizon(l:Layout){
 const {landmark:id,height,rock:g}=l
 const alps=id==='alps',volcano=id==='volcano',olympus=id==='olympus',canyon=id==='canyon'
 if(!alps&&!volcano&&!olympus&&!canyon)return
 const profile=alps?alpine:volcano?flank:escarpment
 const sections=l.small?167:326
 const start=g.count
 const base=height(l.x,l.z)
 const rings:P[][]=[]
 let previous:P[]=[]
 for(const [j,[radius,rise]] of profile.entries()){
  const ring:P[]=[]
  for(let i=0;i<sections;i++){
   const a=TAU*i/sections,dx=Math.cos(a),dz=-Math.sin(a)
   const range=radius*.001
   const uplift=noise(dx*3,2.24+range*.47,dz*3)
   const ridge=1-Math.abs(2*noise(dx*10,range*.65,dz*10)-1)
   const valley=noise(dx*28,range*1.41,dz*28)
   const crest=noise(dx*57,range*2.7,dz*57)
   let r=radius,h=rise
   if(alps){
    r+=radius*(.13*(uplift-.5)+.03*(valley-.5)+.033*(ridge-.6))
    if(rise>0)h=mountain(dx*r,dz*r,r)
   }else if(volcano){
    const cone=.98*peak(a,1.39,1.49)+.71*peak(a,.74,.72)+.34*peak(a,2.61,.91)
    h*=.19+.57*cone+.29*uplift+.14*ridge+.053*valley
    r+=Math.max(0,radius-370)*.11*(uplift-.5)
   }else{
    // Valles opens along two opposed reaches. Olympus has the more
    // continuous, stepped, concentric walls of a collapse caldera.
    const axis=Math.abs(Math.sin(a-1.11))
    const opening=canyon?smooth(axis,.033,.62):1
    const front=noise(dx*5,41,dz*5)
    const cut=noise(dx*18,53,dz*18)
    const shore=.18+.82*opening
    const erosion=.84+.14*front+.06*ridge+.063*valley+.046*(crest-.5)
    const terrace=olympus?.58-.27*peak(a,1.57,.51):.76
    const wt=smooth(radius,283,535)
    r+=wt*((front-.51)*209+(cut-.43)*64+23*(crest-.5)+21*valley)
    if(canyon)r+=wt*radius*(1-opening)*.79
    h*=shore*erosion*terrace
    h+=wt*(8*valley+18*(ridge-.47)+9*crest)
   }
   r=Math.max(269,r)
   const x=l.x+dx*r,z=l.z+dz*r
   const floor=height(x,z)
   const local=mix(floor,base+clamp(floor-base,-91,123)*.51,smooth(radius,305,650))
   ring.push([x,local+h,z])
  }
  if(previous.length){
   const palette=alps?0x838991:volcano?0x554643:olympus?0x946752:0xad5231
   const type=alps?kind.summit:volcano?kind.rock:kind.layer
   g.tint(palette,.96+.071*Math.sin(j*4.3),type).join(previous,ring)
  }
  rings.push(ring)
  previous=ring
 }
 if(l.level<=1)l.field.relief=ridgeHeight(rings,l.x,l.z)
 g.smoothSince(start)
}
