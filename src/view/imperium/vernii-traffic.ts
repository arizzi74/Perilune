import * as T from 'three'
import {Forms,tau,type P} from './forms'
import type {Site} from './site'

const black=0x161c21,iron=0x34414b,steel=0x69767a,brass=0xc48b44,gilt=0xecc379
const ember=0xfe8428,amber=0xffce73,ice=0xdce9ee
const sides=[-1,1]
const pitch=6.17,rail=1.35,roller=.86

// The two opposed cars share the same haulage loop. Track coordinates
// are distance from midspan, height above the lower deck, and offset.
function line(x:number,z:number,y:number,half:number,rise:number,sag:number,yaw:number,rate:number,phase:number){
 const c=Math.cos(yaw),s=Math.sin(yaw)
 const at=(u:number,h:number,w:number):P=>[x+c*u+s*w,h,z-s*u+c*w]
 const height=(u:number)=>y+rise*u/half+sag*((u/half)**2-1)
 const grade=(u:number)=>(rise+2*sag*u/half)/half
 // Arc length of the parabolic approximation to a tensioned cable.
 const distance=(u:number)=>{
  const m=grade(u)
  return half**2*(m*Math.sqrt(1+m*m)+Math.asinh(m))/(4*sag)
 }
 return {at,height,grade,distance,yaw,half,rate,phase}
}
type Line=ReturnType<typeof line>
const routes=[
 line(-174,0,248,115,112,5,-Math.PI/2,.083,-.89),
 line(8,-174,194,119,28,11,0,.104,1.42),
 line(175,-4,-260,120,79,7,-Math.PI/2,.093,.05)
]

function terminals(s:Site,line:Line){
 const {at,height,half,yaw}=line,a=s.alloy,lit=s.lamps
 for(const d of sides){
  const u=d*half,y=height(u)
  const box=(f:Forms,tint:number,offset:number,h:number,w:number,l:number,v:number,b:number)=>{
   f.block(tint,...at(u+offset,y+h,w),l,v,b,l,b,yaw)
  }
  // An open slot under each tram allows it to arrive at either grade.
  for(const w of [-13.84,0,13.84]){
   const b=w?5.9:2.86
   box(a,iron,0,-22.21,w,23,2.41,b)
   box(a,brass,0,-19.8,w,23.1,.19,b+.08)
   for(let j=-4;j<=4;j++){
    box(a,steel,j*2.52,-23.14,w,1.36,.98,b)
    if(j%2)box(lit,amber,j*2.52,-19.61,w,1.61,.12,b-.13)
   }
  }
  box(a,iron,0,16,0,23,2.88,33.9)
  box(a,steel,0,18.86,0,25,.89,35)
  for(const sign of sides){
   const w=sign*14.63
   box(a,black,0,-19.6,w,21,5.1,3.8)
   box(a,brass,0,-14.5,w,22,.58,4.14)
   for(let i=0;i<12;i++){
    box(lit,i%4?amber:ember,i*1.63-8.94,-17.2,w,1.16,1.39,3.96)
   }
   for(const end of sides){
    const p=end*9.66,b=at(u+p,y+18,w)
    box(a,steel,p,-22.1,w,1.24,38.2,2.9)
    box(a,brass,p,12,w,1.91,2.61,3.4)
    a.rod(iron,at(u+p,y-17,w),at(u-p,y+2,w),.57,.61)
    a.rod(iron,at(u+p,y+2,w),at(u-p,y+16,w),.57,.51)
    // Tension rods run all the way to the cavern ceiling. The lower
    // pair pass through the deck level well outside the four bridges.
    a.rod(black,b,[b[0],701,b[2]],.49,.89,7)
    a.turn(steel,b[0],y+19.7,b[2],[[0,1.78],[2,1.63],[3.1,.98],[8,.89],[11,.53]],10)
    lit.turn(ember,b[0],y+19.7,b[2],[[3.71,1.03,1.8],[4.28,1.03]],10)
   }
   const end=u+7.4*d,high=height(end)
   a.rod(iron,at(end,high,sign*pitch),at(end,y+16,sign*pitch),.74,.81,6)
   a.block(steel,...at(end,high-1.6,sign*pitch),3.7,3.3,4.66,3.4,4.3,yaw)
   a.block(brass,...at(end,high-.6,sign*pitch),3.94,1.08,4.82,3.97,4.81,yaw)
  }
  box(a,iron,0,19.71,0,17,1.22,15)
  for(let i=-3;i<=3;i++)box(a,steel,i*2.33,20.93,0,1.61,1.87,14.4)
 }
 for(const sign of sides)for(const d of sides){
  const w=pitch*sign+d*rail,limit=half+7.4
  let prev=at(-limit,height(-limit),w)
  for(let i=1;i<=32;i++){
   const u=limit*(i/16-1),p=at(u,height(u),w)
   a.rod(iron,prev,p,.147,.147,5)
   prev=p
  }
 }
}

// Twin passenger galleries, a brass centre door and an open truss
// reaching the hanging pivot. Distances are in metres, with Y up.
function carriage(){
 const a=new Forms(),lit=new Forms(),shoe=new Forms(),wheel=new Forms()
 a.block(iron,0,-22,0,16.3,2.4,5.6,19.7,7.88)
 a.block(black,0,-19.6,0,19.7,6.51,7.82,18.09,7.6)
 for(let j=0;j<3;j++){
  const h=-19.64+3.26*j
  a.block(j===1?iron:brass,0,h,0,20.08-j*.7,.42,8.29,20.04-j*.7,8.16)
 }
 a.block(steel,0,-12.7,0,19,.74,8.36,15,6.2)
 a.block(iron,0,-11.96,0,13,.68,5.2)
 for(const d of sides){
  const w=d*3.93
  for(let i=-6;i<=6;i++){
   const x=i*1.34
   if(!i)continue
   for(let j=0;j<2;j++){
    const c=(i+3*j+d+8)%5
    const h=-18.48+3.26*j,z=w+d*.064
    lit.face(c===1?ember:c?amber:0x9a622b,[x-.56,h,z],[x+.56,h,z],[x+.56,h+1.37,z],[x-.56,h+1.37,z],.41,.43,1.3,1.11)
    if(c===2||c===4)a.block(iron,x+.16,-18.52+3.26*j,w*1.02,.089,1.48,.093)
   }
   a.block(iron,x+Math.sign(x)*.63,-19.51,w,.122,6.41,.4)
   a.block(black,x,-21.97,d*2.98,.83,1.1,.48)
  }
  a.block(brass,0,-19.43,w,1.59,6.32,.39)
  for(const sign of sides){
   a.block(iron,sign*.354,-19.39,w*1.05,.64,5.91,.132)
   lit.block(amber,sign*.354,-15.73,w*1.07,.42,1.94,.11)
   a.rod(steel,[sign*6.37,-11.8,d*2.44],[sign*1.1,-1.69,d*.73],.38,.26,6)
   a.rod(iron,[sign*4.3,-11.46,d*1.89],[sign*6.39,-11.46,d*2.42],.42)
   a.block(iron,sign*6.19,-11.96,d*2.31,1.47,1.14,1.32)
   for(let j=0;j<2;j++){
    const x=d*(9.77-j*.39)
    lit.block(j?amber:ember,x,-18.54+j*3.24,sign*1.52,.46,1.56,2.64,.46,2.64,0,-d*.19)
   }
   lit.block(ice,d*9.81,-19.31,sign*3.21,.38,.28,.59)
  }
  a.block(steel,d*4.71,-22.94,0,5.43,1.01,4.48)
  a.block(iron,0,-11.74,d*.71,3.47,10.36,1,1.63,.67)
  shoe.block(iron,0,-1.71,d*rail,8.54,.99,.86)
  shoe.block(brass,0,-.8,d*rail,8.7,.32,.72)
 }
 a.block(brass,0,-3.18,0,2.44,1.39,3.51)
 shoe.block(steel,0,-1.9,0,2.25,1.63,3.68)
 for(const d of sides){
  shoe.block(iron,d*2.95,-1.23,0,1.57,2.53,1.99)
  shoe.rod(steel,[d*2.95,roller,-1.71],[d*2.95,roller,1.71],.29,.29,9)
 }
 wheel.turn(black,0,0,0,[[-.38,0],[-.38,.86],[-.22,.86],[-.14,.718],
  [.14,.718],[.22,.86],[.38,.86],[.38,0]],13,1,true)
 for(const d of sides){
  wheel.turn(brass,0,0,0,d<0?[[-.48,0],[-.48,.37],[-.37,.44]]:[[.37,.44],[.48,.37],[.48,0]],9,1,true)
  for(let i=0;i<3;i++){
   const t=i*tau/3
   wheel.rod(steel,[0,0,.4*d],[.76*Math.sin(t),.76*Math.cos(t),.4*d],.113,.092,4)
  }
 }
 return {a,lit,shoe,wheel}
}

function trams(s:Site){
 if(!s.prepared)for(const route of routes)terminals(s,route)
 const {a,lit,shoe,wheel}=carriage()
 const batch=(f:Forms,n:number,m:T.Material,name:string)=>{
  const mesh=new T.InstancedMesh(f.geometry(5),m,n)
  mesh.name=name;mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  s.group.add(mesh)
  return mesh
 }
 const n=routes.length*2
 const coach=batch(a,n,s.materials.alloy,'Vernii · passenger galleries')
 const windows=batch(lit,n,s.materials.lamps,'Tram windows')
 const bogie=batch(shoe,n,s.materials.alloy,'Cable trucks')
 const rollers=batch(wheel,n*4,s.materials.alloy,'Traction wheels')
 const pivot=new T.Object3D(),local=new T.Matrix4(),posed=new T.Matrix4()
 const meshes=[coach,windows,bogie,rollers]
 let stamp=NaN
 s.animate.push(time=>{
  const t=s.reduced?.matches?0:time
  if(stamp===t)return
  stamp=t
  let i=0
  for(const line of routes){
   const {at,height,half,yaw,grade,distance}=line
   const angle=((line.rate*t+line.phase)%tau+tau)%tau
   // Leave time for boarding. Ease to rest at the end of each run.
   const progress=T.MathUtils.smoothstep(Math.abs(angle/Math.PI-1),.064,.936)
   for(const sign of sides){
    const u=sign*half*(1-2*progress),w=sign*pitch
    pivot.position.set(...at(u,height(u),w))
    pivot.rotation.set(0,yaw,0,'YXZ')
    pivot.updateMatrix()
    coach.setMatrixAt(i,pivot.matrix);windows.setMatrixAt(i,pivot.matrix)
    pivot.rotation.z=Math.atan(grade(u));pivot.updateMatrix()
    bogie.setMatrixAt(i,pivot.matrix)
    const rotation=-distance(u)/.718
    for(const end of sides)for(const across of sides){
     local.makeRotationZ(rotation).setPosition(2.95*end,roller,rail*across)
     posed.multiplyMatrices(pivot.matrix,local)
     rollers.setMatrixAt(i*4+(end>0?2:0)+(across>0?1:0),posed)
    }
    i++
   }
  }
  for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true
 })
}

// A blunt teardrop bow carries the bridge and two passenger levels.
// The aft pressure shell draws down to a single recessed exhaust.
function tender(){
 const a=new Forms(),lit=new Forms(),flatten=.704
 const profile:[number,number][]=[[-28,1.31],[-24,2.1],[-18,3.88],[-11,6.66],[-4,8.86],
  [2,10.16],[7,10.66],[11,10.52],[15,9.76],[18,8.56],[21,6.84],[23,4.79],[24,2.8],[24.54,0]]
 a.turn(black,0,0,0,profile,32,flatten,true)
 for(let i=0;i<16;i++){
  const t=i*tau/16+.01
  const p=profile.slice(i%2?2:1,12).map(([z,r])=>[z,r+.16] as const)
  a.turn(i===7||i===8?brass:i%3===2?steel:iron,0,0,0,p,3,flatten,true,t,tau/16-.02)
 }
 for(const [z,r] of [[-23.95,2.22],[-10.81,6.94],[-3.93,9.12],[2,10.43],[14.78,10.02]]){
  a.turn(z===2?steel:brass,0,0,0,[[-.39+z,r-.51],[z,r+.15],[z+.51,r+.19],[z+.69,r-.38]],32,flatten,true)
 }
 a.turn(gilt,0,0,0,[[-29,.81],[-29,1.43],[-28.52,1.81],[-26,1.79],[-25,2.01]],18,.84,true)
 lit.turn(ember,0,0,0,[[-28.9,0,2.7],[-28.9,1.28,1.9]],16,.84,true)
 // The recessed strip glazing is divided by dark leads, each just a
 // fraction of a metre wide. Running lamps outline the two keels.
 for(const d of sides){
  for(const angle of [1.32,1.73]){
   const t=d>0?angle:tau-angle-.161
   a.turn(black,0,0,0,[[2.9,10.6],[7,11.02],[11,10.91],[14.41,10.3]],3,flatten,true,t,.161)
   for(let i=0;i<11;i++){
    const z=3.1+i,r=11.11-.017*(8-z)**2
    lit.turn(i%4?amber:ember,0,0,0,[[z,r],[z+.68,r+(8-z)*.026]],1,flatten,true,t+.031,.098)
   }
  }
  for(const z of [-8,5.7,14.4]){
   const w=d*(z<0?4.7:6.14),y=z<0?-4.23:-6.24
   a.turn(iron,w,y,0,[[z-4,.26],[z-2,1.18],[z+2,1.66],[z+3.1,1.17],[z+4,0]],10,.78,true)
   lit.turn(ember,w,y,z,[[.28,1.59,2],[-.18,1.54,1.8]],10,.78,true)
  }
  a.rod(brass,[d*1.77,1.73,-21],[d*5.9,3.87,-7],.19,.33)
  a.rod(gilt,[d*5.9,3.87,-7],[d*9,3.99,2],.33,.16)
  a.rod(iron,[d*4.4,-3.94,-8],[d*6.05,-5.91,16],.75,.93)
  a.rod(steel,[d*2.7,6.4,1],[d*2.7,9.34,-3],.38,.078)
  lit.block(ice,d*2.7,9.32,-3,.29,.26,.29)
 }
 const visor=[ [16,9.99],[18,9.23],[21,7.36],[23.16,4.87] ] as const
 a.turn(black,0,0,0,visor,21,flatten,true,2.08,2.12)
 for(let i=0;i<27;i++){
  const t=2.15+i*.073
  lit.turn(i%4?amber:ice,0,0,0,[[18.57,9.03],[19.68,8.38]],1,flatten,true,t,.052)
 }
 for(let i=0;i<9;i++){
  const z=-17.5+i*1.47
  a.block(i%3?steel:brass,0,2.76+i*.373,z,2.43,.57,.97,2.11,.87)
 }
 return {a,lit}
}

// [height, scale, angular speed, pass time]. Circular rights of way
// under the cars and inside the load cables leave the lift clear. The
// lower and upper groups run in opposite directions.
const tenders=[
 [67,1,.115,84],[59,.34,.115,87.7],[77,.47,.115,88.43],
 [449,.91,-.129,63],[434,.48,-.129,60.06],
 [-104,1,-.114,79],[-115,.67,-.114,83],[-394,.86,.143,93]
]
function traffic(s:Site){
 const {a,lit}=tender()
 const hull=new T.InstancedMesh(a.geometry(12),s.materials.alloy,tenders.length)
 const lamps=new T.InstancedMesh(lit.geometry(1),s.materials.lamps,tenders.length)
 hull.name='Vernii · teardrop tenders';lamps.name='Tender portholes'
 for(const mesh of [hull,lamps]){
  mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  s.group.add(mesh)
 }
 const pose=new T.Object3D()
 let stamp=NaN,coarse=false
 s.animate.push((time,_,low)=>{
  const t=s.reduced?.matches?0:time
  if(stamp===t&&low===coarse)return
  stamp=t;coarse=low
  let count=0
  for(let i=0;i<tenders.length;i++){
   const [height,size,omega,pass]=tenders[i]
   if(low&&size<.66)continue
   const theta=(t-pass)*omega,side=Math.sign(omega)
   const r=164+4*size+1.05*Math.cos(theta*2.7+i)
   const phase=theta*2.14+i*1.4
   pose.position.set(Math.sin(theta)*r,height+3.2*Math.sin(phase),-Math.cos(theta)*r)
   pose.rotation.set(-side*.041*Math.cos(phase),side*Math.PI/2-theta,
    side*Math.atan(r*omega*omega/10.1)+.028*Math.sin(phase),'YXZ')
   pose.scale.setScalar(size);pose.updateMatrix()
   hull.setMatrixAt(count,pose.matrix);lamps.setMatrixAt(count++,pose.matrix)
  }
  hull.count=lamps.count=count
  hull.instanceMatrix.needsUpdate=lamps.instanceMatrix.needsUpdate=true
 })
}

export function verniiTraffic(s:Site){
 trams(s)
 traffic(s)
}
