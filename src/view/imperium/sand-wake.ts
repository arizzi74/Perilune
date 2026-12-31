import * as T from 'three'
import {clamp,smooth,G0} from '../../sim/math'
import {randomSequence,tau} from './forms'
import type {Site} from './site'
import {burrowPhase} from '../../imperium/worm-path'
import {particles} from './weather'

const {field,plane,finish,animate}=particles
// The disturbance turns toward the basin, then dives before the road.
// Each particle remembers where the front passed at its own birth time.
const course=(z:number)=>355+.244*z+29*Math.sin(.0051*z)
const tangent=(z:number)=>.244+.1479*Math.cos(.0051*z)
const strength=(z:number)=>smooth(z,92,245)*smooth(z,1480,1230)
// The outer row of approach beacons runs from (294,245) to (360,635).
const margin=(x:number,z:number)=>x-Math.min(378,272+.17*Math.max(z,0))

// Sample only the sand beside the approach. The field extends beyond
// the widest spray, with planetary curvature matching the terrain grid.
function bed(s:Site,start=176,steps=48,rows=98){
 const pitch=16,stride=steps+1
 const heights=new Float32Array(stride*(rows+1))
 for(let i=0;i<=steps;i++)for(let j=0;j<=rows;j++){
  const x=start+i*pitch,z=j*pitch
  heights[i+j*stride]=s.ground(x,z)-(x*x+z*z)/(s.world.radiusKm*2000)
 }
 return (x:number,z:number)=>{
  const u=clamp((x-start)/pitch,0,steps-.01),v=clamp(z/pitch,0,rows-.01)
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=i+j*stride
  return (1-b)*((1-a)*heights[k]+a*heights[k+1])+b*((1-a)*heights[k+stride]+a*heights[k+stride+1])
 }
}

// A shallow trough, expanding curtains and the short ballistic spray
// share the creature's clock through both exposed and submerged phases.
export function sandWake(s:Site){
 const stain=field(s,'haze',108,'Scoured sand',0x8e532b,.19)
 const dust=field(s,'vapour',176,'Rolling sand',0xffffff,.53)
 const grit=field(s,'spice',624,'Sand spray',0xffda99,.83)
 grit.material.fog=true
 stain.renderOrder=1;dust.renderOrder=2;grit.renderOrder=3
 const random=randomSequence(s.grain+5824),overhead=new T.Vector3()
 const seeds=Float32Array.from({length:624*5},random)
 // Large, low clouds are in shadow. Fine dust at the crests catches the sun.
 const dark=new T.Color(0x9b582d),sun=new T.Color(0xffcc87)
 const colors=Array.from({length:176},(_,i)=>dark.clone().lerp(sun,seeds[i*5+2]**1.4))
 dust.setColorAt(0,dark)
 dust.instanceColor!.setUsage(T.DynamicDrawUsage)
 const g=s.world.gravity*G0
 let floor:ReturnType<typeof bed>|undefined
 animate(s,(time,eye,low,reduced)=>{
  const phase=burrowPhase(s.wormClock??time),head=1490-phase*54
  if(s.danger||reduced||s.thumperAge>=0||head< -620||eye.y>4800||Math.abs(eye.x-540)>4600||eye.z>6200||eye.z< -2750){
   finish(stain,0);finish(dust,0);finish(grit,0);return
  }
  floor??=bed(s)
  const light=.115+.885*s.day
  stain.material.color.setHex(0x8e532b).multiplyScalar(light)
  stain.material.opacity=low?.26:.19
  dust.material.color.setScalar(light)
  dust.material.opacity=low?.63:.53
  grit.material.color.setHex(0xffda99).multiplyScalar(light)
  const near=(x:number,y:number,z:number)=>smooth((eye.x-x)**2+(eye.y-y)**2+(eye.z-z)**2,45**2,182**2)
  // Lay a broken, slowly settling furrow against the dune. Crosswind
  // has very little influence on this dense sliding layer.
  let n=low?60:108,count=0
  for(let i=0;i<n;i++){
   const k=i*5,a=(phase/13+(i+seeds[k]*.78)/n)%1
   const z=head+702*a,side=seeds[k+1]-.5
   if(z<=92||z>=1480)continue
   const slope=tangent(z),offset=side*(42+135*a)+9*Math.sin(z*.041)
   const x=course(z)+offset,w=z-offset*slope
   const y=floor(x,w)+1.02+.72*seeds[k+4]
   const size=strength(z)*smooth(a,0,.03)*smooth(a,1,.42)*near(x,y,w)*smooth(margin(x,w),8,84)
   if(size<.012)continue
   overhead.set(x,y+100,w)
   plane(stain,count++,overhead,x,y,w,(75+seeds[k+3]*74)*size,(71+seeds[k+2]*74)*size,slope+side*.48,0,1)
  }
  finish(stain,count)
  // Broader overturning eddies lag the front. The trailing dust is
  // carried downwind as the two sides of the wake spread apart.
  n=low?86:176;count=0
  for(let i=0;i<n;i++){
   const k=i*5,side=i%2?1:-1,high=seeds[k+2],life=6.3+4.4*seeds[k+3]
   const age=(phase+life*seeds[k])%life,a=age/life
   const z=head+54*age,q=seeds[k+1]*tau,roll=q+1.4*age
   if(z<=92||z>=1480)continue
   const rim=(10+16*seeds[k+4])+(i%4<2?62+44*high:25)*(1-Math.exp(-.32*age))
   const shift=side*(rim+14*Math.sin(roll))
   const x=course(z)+shift+age*(2+3*high)
   const w=z-shift*tangent(z)+25*Math.cos(q)-12*age
   const y=floor(x,w)+7+high*(10+72*age*Math.exp(-.46*age))+5*Math.sin(roll)
   const size=strength(z)*smooth(age,0,.43)*smooth(a,1,.48)*near(x,y,w)*smooth(w,5,106)
   const width=Math.min(68+58*seeds[k+4]+54*a,margin(x,w)*1.3)*size
   if(width<1)continue
   dust.setColorAt(count,colors[i])
   plane(dust,count++,eye,x,y,w,width,width*(.44+.55*high),side*.37+.42*Math.cos(roll),1,.25*Math.sin(q))
  }
  if(count)dust.instanceColor!.needsUpdate=true
  finish(dust,count)
  // Coarse ejecta arc out of the crest and fall back under local gravity.
  // Elongate each spray along its instantaneous velocity.
  n=low?210:624;count=0
  for(let i=0;i<n;i++){
   const k=i*5,side=i%2?1:-1
   const life=2.1+4.6*seeds[k+1],age=(phase+life*seeds[k])%life
   const z=head+54*age,angle=tangent(z)
   if(z<=92||z>=1480)continue
   const vx=side*(14+21*seeds[k+2]),vz=-14-vx*angle
   const x=course(z)+side*(6+15*seeds[k+3])+vx*age
   const w=z+vz*age-32*seeds[k+4]
   const y=floor(x,w)+1+.5*g*age*(life-age)
   const size=strength(z)*smooth(age,0,.21)*smooth(life-age,0,.6)*near(x,y,w)
   const vy=g*(.5*life-age)
   const width=(.68+1.64*seeds[k+4])*size*smooth(margin(x,w),7,50)*smooth(w,6,80)
   if(width<.055)continue
   plane(grit,count++,eye,x,y,w,width,width*(1.9+.069*Math.hypot(vx,vy,vz)),vx,vy,vz)
  }
  finish(grit,count)
 })
}

// The front crosses the open strip between the two rows of approach
// beacons. Its centre passes the observer's meridian twelve seconds in.
const traverse=(time:number)=>20+(12-time)*62
const strip=(x:number)=>335+9*Math.sin(x*.015)+4*Math.sin(x*.037)
const passage=(x:number)=>smooth(x,686,420)*smooth(x,-518,-282)

function crossing(s:Site){
 const floor=bed(s,-560,82,28)
 const waves=field(s,'haze',76,'Ripples in the sand',0xc29259,.51)
 const cloud=field(s,'vapour',220,'Thumper dust front',0xffffff,.56)
 const jets=field(s,'spice',1024,'Ejected sand',0xffffff,.83)
 jets.material.fog=true
 waves.renderOrder=1;cloud.renderOrder=2;jets.renderOrder=3
 const random=randomSequence(s.grain+52178),g=s.world.gravity*G0
 const values=Float32Array.from({length:1024*6},random)
 const color=new T.Color(),shade=new T.Color(0x7e4523),lit=new T.Color(0xffda99)
 for(const layer of [cloud,jets]){
  layer.setColorAt(0,shade)
  layer.instanceColor!.setUsage(T.DynamicDrawUsage)
 }
 return (t:number,eye:T.Vector3,low:boolean)=>{
  if(t<0){
   finish(waves,0);finish(cloud,0);finish(jets,0);return
  }
  const daylight=.12+.88*s.day,end=smooth(t,24,21)
  waves.material.color.setHex(0xc29259).multiplyScalar(daylight)
  cloud.material.color.setScalar(daylight)
  cloud.material.opacity=low?.68:.54
  jets.material.color.setScalar(daylight)
  // Each stroke sends a shallow arc out across bare sand. Lift a thin
  // skin of grains beyond the pad before the disturbance reaches it.
  let count=0,n=low?20:38
  for(let i=0;i<2*n;i++){
   const beat=Math.floor(t/1.2)-Math.floor(i/n),age=t-beat*1.2
   if(beat<0||age>2.12)continue
   const k=((beat%5)*n+i%n)*6
   const angle=((i%n+values[k])/n-.5)*1.94
   const radius=age*175+7*Math.sin(angle*12)+9*values[k+1]
   const x=20+radius*Math.sin(angle),z=radius*Math.cos(angle)-14
   const size=smooth(z,122,151)*smooth(z,348,275)*smooth(Math.abs(x),189,113)*end
   if(size<.01||Math.hypot(x-eye.x,z-eye.z)<24)continue
   const y=floor(x,z)+.94+values[k+2]*1.24
   plane(waves,count++,eye,x,y,z,(26+34*values[k+3])*size,(2.3+4.2*values[k+4])*size,0,1,.05)
  }
  finish(waves,count)
  // The leading lip curls forward. Finer particles slow down, rise in
  // large rolling eddies and drift back into the shadow of the crest.
  n=low?108:220;count=0
  for(let i=0;i<n;i++){
   const k=i*6,lip=i%3===0,life=(lip?2.45:5.7)+values[k]*2.1
   const age=(t+life*values[k+1])%life,birth=t-age
   const origin=traverse(birth),strength=passage(origin)
   if(!strength)continue
   const rise=values[k+2],roll=values[k+3]*tau+age*1.63
   const x=origin-(lip?42:19)*(1-Math.exp(-age*1.26))+12*Math.sin(roll)
   const z=strip(origin)+(lip?-17:7)+(values[k+4]-.5)*42+7*Math.cos(roll)
   const blast=.84+.16*Math.cos(birth*tau/1.2)
   const loft=(lip?14:21+rise*54)*blast*age*Math.exp(-age*.56)*1.35
   const y=floor(x,z)+4+loft*(1+.22*Math.sin(roll*1.15))
   const distance=Math.hypot(eye.x-x,eye.y-y,eye.z-z)
   const size=end*strength*smooth(age,0,.26)*smooth(age/life,1,.57)*smooth(distance,44,124)
   const width=(lip?39:51+age*8)*(1+.63*values[k+5])*size
   if(width<.6)continue
   const highlight=lip?.095+.18*rise:.11+.73*rise**1.5+.09*Math.sin(roll)
   cloud.setColorAt(count,color.copy(shade).lerp(lit,highlight))
   plane(cloud,count++,eye,x,y,z,width,width*(lip?.58:.76+.23*rise),-.25+.51*Math.sin(roll),1,.21)
  }
  if(count)cloud.instanceColor!.needsUpdate=true
  finish(cloud,count)
  // The coarser jets detach in sheets. Their spray separates into
  // individual grains near the apex, then veils the cloud on descent.
  n=low?408:1024;count=0
  for(let i=0;i<n;i++){
   const k=i*6,life=1.9+5.85*values[k+1]
   const age=(t+life*values[k])%life,origin=traverse(t-age)
   const lift=passage(origin)*end*smooth(age,0,.2)*smooth(life-age,0,.62)
   if(lift<.01)continue
   const vx=-13-43*values[k+2],vy=(life*.5-age)*g,vz=5*(values[k+3]-.54)
   const x=origin+vx*age+17*(values[k+5]-.5)
   const z=strip(origin)-23+18*(values[k+4]-.5)+vz*age
   const y=floor(x,z)+1+.5*g*age*(life-age)
   const size=lift*passage(x)*smooth(Math.hypot(eye.x-x,eye.y-y,eye.z-z),14,65)
   const width=(.32+values[k+4]*.84)*size
   if(width<.045)continue
   jets.setColorAt(count,color.copy(shade).lerp(lit,values[k+5]**1.32))
   plane(jets,count++,eye,x,y,z,width,width*(1.9+.077*Math.abs(vy)),vx,vy,vz)
  }
  if(count)jets.instanceColor!.needsUpdate=true
  finish(jets,count)
 }
}

// Build only at the site where a thumper has actually been started.
export function thumperWake(s:Site){
 let draw:ReturnType<typeof crossing>|undefined
 const last=new T.Vector3()
 let age=-1,detail=false,day=-1
 s.animate.push((_,eye,low)=>{
  const t=s.reduced?.matches?-1:s.thumperAge
  if(t<0&&age<0||t===age&&detail===low&&last.equals(eye)&&day===s.day)return
  age=t;detail=low;last.copy(eye);day=s.day
  draw??=crossing(s)
  draw(t,eye,low)
 })
}
