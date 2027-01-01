import {Q,V,v} from './math'
import type {Craft} from './ship'
import {VIPER_LAUNCH} from './viper'

// Simplified pressure hulls in the metre coordinates of view/battlestar.
// The carrier holds a fixed inertial attitude between release and capture.
// Each adjacent pair of stations forms a convex, chamfered section.
type Station=[z:number,x:number,y:number,halfWidth:number,halfHeight:number,cutX:number,cutY?:number]
type Plane=[nx:number,ny:number,nz:number,limit:number]
const hull:Plane[][]=[]
const flagship:Plane[][]=[]
const signs=[-1,1]

function sections(parts:Plane[][],stations:Station[]){
 for(let i=1;i<stations.length;i++){
  const [z,x,y,w,h,a,b=a]=stations[i-1],[Z,X,Y,W,H,A,B=A]=stations[i]
  const planes:Plane[]=[[0,0,-1,-z],[0,0,1,Z]]
  // Use one bevel angle per facet. The two supports interpolate along z.
  function side(nx:number,ny:number,d0:number,d1:number){
   const nz=(d0-d1)/(Z-z),length=Math.hypot(nx,ny,nz)
   planes.push([nx/length,ny/length,nz/length,(d0+nz*z)/length])
  }
  for(const s of signs){
   side(s,0,w+s*x,W+s*X)
   side(0,s,h+s*y,H+s*Y)
   const u=b+B,t=a+A
   if(u&&t)for(const d of signs)
    side(s*u,d*t,u*(w+s*x)+t*(h+d*y)-Math.max(u*a,t*b),u*(W+s*X)+t*(H+d*Y)-Math.max(u*A,t*B))
  }
  parts.push(planes)
 }
}
function loft(...stations:Station[]){sections(hull,stations)}
function box(x:number,y:number,z:number,w:number,h:number,l:number){
 loft([z-l/2,x,y,w/2,h/2,0],[z+l/2,x,y,w/2,h/2,0])
}

// Bow, keel, spine, communications decks and stern.
loft([-720,0,-1,48,13,16,6],[-696,0,-2,83,23,26,10],[-589,0,-2,127,33,28,12],
 [-510,0,0,148,34,32,14],[-444,0,0,142,36,32,15],[-348,0,0,91,36,21,14],[-290,0,0,69,34,19,15])
loft([-702,0,-15,56,8,22,6],[-608,0,-30,105,19,36,15],[-494,0,-36,131,28,43,20],
 [-422,0,-35,118,27,42,19],[-333,0,-27,68,16,20,10],[-300,0,-21,56,14,18,10])
loft([-362,0,0,79,40,22,16],[-238,0,-1,69,38,18,14],[14,0,-1,63,36,17,13],
 [230,0,0,69,38,19,14],[392,0,1,92,46,25,17])
loft([-304,0,-37,23,12,7],[-181,0,-45,22,10,7],[240,0,-45,22,10,7],[383,0,-38,30,12,7])
loft([-381,0,31,24,12,8],[-264,0,38,53,18,14],[-148,0,43,49,15,12],[-25,0,37,25,12,8])
loft([-283,0,53,24,6,5],[-209,0,56,38,9,7],[-111,0,55,33,9,6],[-51,0,47,17,6,4])
box(0,69,-168,57,15,99)
box(0,79,-155,43,9,55)
loft([24,0,35,12,8,5],[89,0,43,27,13,8],[270,0,44,34,14,9],[355,0,41,48,15,10])
loft([319,0,0,75,38,21,16],[401,0,1,92,51,25,24],[499,0,0,88,57,24,24],
 [586,0,0,81,62,20,19],[675,0,0,72,61,15,14])
function drive(x:number,y:number,z:number,r:number){
 loft([z-1.6*r,x,y,r,r,.59*r],[z-5,x,y,r,r,.59*r])
}
for(const s of signs){
 loft([-714,s*34,9,29,9,11,6],[-675,s*51,18,43,18,20,13],[-576,s*76,28,66,24,28,18],
  [-511,s*86,31,76,29,35,22],[-458,s*85,31,74,28,32,21],[-385,s*65,27,54,24,23,17],
  [-325,s*49,22,39,19,16,12],[-298,s*36,19,29,15,12,10])
 loft([350,s*68,1,21,27,11,13],[440,s*92,0,39,39,18,21],[523,s*109,0,45,51,20,22],
  [595,s*110,0,46,54,20,24],[648,s*110,0,41,49,15,22],[663,s*110,0,37,44,12,16])
 drive(s*110,0,697,32)
 for(const d of signs){
  loft([431,s*33,d*42,20,12,10,7],[484,s*32,d*51,27,14,11,9],[555,s*34,d*49,32,24,15,13],
   [620,s*34,d*48,34,25,16,15],[672,s*34,d*45,33,23,14,14],[691,s*34,d*39,30,22,12,12])
  drive(s*34,d*30.4,720,28.5)
  drive(s*110,d*43,678,10.6)
 }
 // The swept transverse trusses run between substantial attachment blocks.
 for(const [z,sweep] of [[-255,-44],[-11,14],[244,55]]){
  box(s*76,-2,z,39,56,82)
  box(s*158,-4,z+sweep,30,54,94)
  const slope=sweep/96,n=Math.hypot(1,slope)
  hull.push([[s,0,0,165],[-s,0,0,-69],[0,1,0,18],[0,-1,0,24],
   [-s*slope/n,0,1/n,26+(z-69*slope)/n],[s*slope/n,0,-1/n,26-(z-69*slope)/n]])
 }
 // Each runway is open end to end. Separate the inboard wall from the
 // outer armor islands so the side galleries and transfer slot stay open.
 const x=s*213
 const roof:Station[]=[
  [-433,x,16,43,6,10,4],[-387,x,21,50,11,14,8],[-315,x,24,55,14,18,11],
  [-230,x,24,55,14,18,11],[-191,x,22,53,12,16,9],[185,x,22,53,12,16,9],
  [227,x,24,55,14,18,11],[348,x,24,55,14,18,11],[435,x,20,50,10,14,7],[472,x,16,43,6,10,4]]
 loft(...roof)
 loft(...roof.map(([z,c,,w,h,a,b]):Station=>[z,c,-19-h,w,h+2,a,b!+1]))
 box(s*176,-3.5,17,5,28,812)
 const middle=s>0?[[-68,-27],[27,67]]:[[-68,67]]
 for(const [a,b] of [[-383,-329],[-229,-189],...middle,[187,224],[342,433]])
  box(s*263,-3.5,(a+b)/2,12,32,b-a)
 const bays=[[-327,-227],[-184,-69],[70,184],[228,336]]
 if(s>0)bays.push([-26,26])
 for(const [a,b] of bays){
  for(const z of [a,b])box(s*256,-3.5,z,18,30,4)
  box(s*260,8,(a+b)/2,11,4,b-a)
  box(s*260,-15.5,(a+b)/2,11,4,b-a)
 }
}

// The cased starboard catapult occupies the lower part of the transfer
// aperture. The deck above retains the original PL-01 clearance.
{
 const {startX,mouthX,y,z,innerWidth,innerHeight,wall}=VIPER_LAUNCH
 const back=startX-5,length=mouthX-back,center=.5*(back+mouthX)
 for(const side of signs){
  box(center,y+side*(innerHeight+wall)/2,z,length,wall,innerWidth+2*wall)
  box(center,y,z+side*(innerWidth+wall)/2,length,innerHeight,wall)
 }
}

// Aurora's parked hull maintains stowed coils and radiator assemblies.
sections(flagship,[
 [-210,0,1,7,3,2],[-181,0,2,38,12,9],[-156,0,3,53,17,14],[-127,0,3,57,20,16],
 [-95,0,1,48,20,12],[-63,0,0,34,17,9],[13,0,0,30,17,9],[109,0,-4,45,20,11],
 [147,0,-6,50,21,14],[199,0,-10,36,19,10],[210,0,-10,18,16,5]
])
sections(flagship,[[-179,0,13,9,3,2],[-154,0,22,25,9,7],[-135,0,25,29,9,8],[-109,0,22,26,10,7],[-78,0,14,12,8,3]])
sections(flagship,[[-162,0,-12,13,5,4],[-136,0,-21,25,9,7],[-106,0,-23,27,9,7],[-50,0,-18,19,7,5],[-10,0,-15,11,4,3]])
for(const s of signs){
 sections(flagship,[[-101,s*34,-4,8,4,2],[-71,s*47,-5,14,9,3],[-42,s*53,-6,16,10,4],[-6,s*51,-6,13,9,3],[57,s*36,-6,4,4,1]])
 sections(flagship,[[28,s*27,1,7,9,2],[61,s*47,-1,13,10,3],[89,s*74,-4,20,10,4],[117,s*92,-8,20,10,4],[153,s*93,-10,17,8,4],[180,s*79,-10,12,7,3]])
 sections(flagship,[[137,s*54,-3,11,12,3],[157,s*63,-3,15,12,4],[200,s*63,-3,15,12,4]])
 sections(flagship,[[-46,s*78,-2,7,10,3],[-25,s*72,3,14,43,9],[19,s*53,5,13,48,6]])
 sections(flagship,[[51,s*44,-8,7,6,2],[88,s*69,20,17,27,7],[132,s*75,25,20,33,8],[182,s*65,13,15,22,4]])
}

// Clip the centre path against every face expanded by the probe radius.
// Return the earliest entry even when neither endpoint is inside.
function clip(a:V,b:V,radius:number,first:number,parts:Plane[][]){
 section:for(const planes of parts){
  let enter=0,exit=Math.min(1,first)
  for(const [x,y,z,limit] of planes){
   const start=a.x*x+a.y*y+a.z*z-limit-radius,end=b.x*x+b.y*y+b.z*z-limit-radius
   if(start>0){
    if(end>0)continue section
    enter=Math.max(enter,start/(start-end))
   }else if(end>0)exit=Math.min(exit,start/(start-end))
   if(enter>exit)continue section
  }
  first=enter
 }
 return first
}

// Sample PL-01's fuselage, nose, engines and both wings. Small probes let
// a level lander transit the decks and fly through the launch apertures.
const probes=[[0,-.2,-9,1.1],[0,0,-5.4,2.1],[0,0,-1.2,2.3],[0,0,3,2.2]]
for(const s of signs)probes.push([s*3.23,0,6.1,1.4],[s*6.3,.5,4,1.6],[s*6.5,2,4.7,1])
const viperProbes=[[0,-.1,-4.25,.74],[0,0,-2.46,.92],[0,.32,-.88,1.03],[0,0,1.1,1.08],[0,1.14,3.54,.81]]
for(const s of signs)viperProbes.push([s*.91,-.165,4.17,.82],[s*1.89,0,2.1,.55],[s*2.6,.02,2.74,.3])
export function carrierImpact(c:Craft,start:V,end:V,from:Q,to:Q,vehicle:Craft['vehicle']='pl01'):number|undefined{
 // Relative endpoints in one inertial frame. Reject distant trajectories
 // before doing any quaternion work, including long coast/forecast steps.
 if(Math.min(start.x,end.x)>780||Math.max(start.x,end.x)<-780||
    Math.min(start.y,end.y)>780||Math.max(start.y,end.y)<-780||
    Math.min(start.z,end.z)>780||Math.max(start.z,end.z)<-780)return
 const inv=c.q.clone().invert(),a=start.clone().applyQuaternion(inv),b=end.clone().applyQuaternion(inv)
 if(Math.min(a.x,b.x)>285||Math.max(a.x,b.x)<-285||Math.min(a.y,b.y)>105||Math.max(a.y,b.y)<-105)return
 const p=v(),q=v()
 const parts=c.vehicle==='aurora'?flagship:hull
 let first=Infinity
 for(const [x,y,z,r] of vehicle==='viper'?viperProbes:probes){
  p.set(x,y,z).applyQuaternion(from).applyQuaternion(inv).add(a)
  q.set(x,y,z).applyQuaternion(to).applyQuaternion(inv).add(b)
  first=clip(p,q,r,first,parts)
 }
 if(first<=1)return first
}

// Advisory only. Extrapolate relative velocity at fixed attitude, without
// advancing either craft, the ephemeris or any active guidance program.
export function collisionIn(c:Craft,s:Craft,horizon:number):number|undefined{
 if(c.primary!==s.primary||c.destroyed||s.destroyed||horizon<0||!Number.isFinite(horizon))return
 const a=s.p.clone().sub(c.p),b=s.u.clone().sub(c.u).multiplyScalar(horizon).add(a)
 const t=carrierImpact(c,a,b,s.q,s.q,s.vehicle)
 if(t!==undefined)return horizon*t
}
