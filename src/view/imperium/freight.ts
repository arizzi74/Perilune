import * as T from 'three'
import {smooth} from '../../sim/math'
import {Forms,polar,tau} from './forms'
import {landingDeck} from './landscape'
import {Site} from './site'
import {Vernii} from './hall'
import type {City} from './scenery'
import {shaftDepth,type VerniiLift} from '../../imperium/lift'

const cast=0x343a3e,graphite=0x171c22,bronze=0xad7550,alloy=0x7d817f,gold=0xff9941,arc=0xffe7c2
const rim=109.2

// One vessel platform, the same object on approach and in the city.
// Relative to the local mean radius the machine hall is at −960 m.
export class FreightDeck{
 readonly group=new T.Group()
 readonly pad=new T.Group()
 readonly rail=new T.Group()
 readonly shaft=new T.Group()
 private readonly doors=[new T.Group(),new T.Group()]
 hall?:Vernii
 private builder?:Worker
 private failed=false
 private wasAtDeck=false
 private readonly eye=new T.Vector3()
 constructor(private readonly outside:Site,readonly noise:T.Texture,readonly solar:T.Vector3){
  this.group.name='Vernii freight deck'
  this.group.add(this.pad,this.shaft)
  const deck=new Forms(),lights=new Forms()
  landingDeck({world:outside.world,dark:outside.dark,alloy:deck,lamps:lights,lamp:outside.lamp})
  deck.turn(cast,0,0,0,[[-9,0],[-9,105],[-7,109.7],[-4,109.7]],112)
  for(const r of [7,28,45,92,102])deck.turn(graphite,0,0,0,[[-8,r+1],[-12,r],[-11,r-2],[-8,r-2]],112)
  lights.turn(gold,0,0,0,[[-5,109.7,2],[-4.6,109.7,3]],128)
  const edge=new Forms()
  for(let i=0;i<108;i++){
   const a=tau*i/108,b=tau*(i+1)/108
   const [x,,z]=polar(a,rim,0)
   edge.block(i%3===0?bronze:cast,x,-.1,z,.133,1.34,.16,.102,.127,a)
   for(const h of [.46,1.16])edge.rod(cast,polar(a,rim,h),polar(b,rim,h),.055,.055,6)
  }
  this.pad.add(this.rail)
  outside.mount(deck,outside.materials.alloy,'Freight cradle',this.pad,24)
  outside.mount(lights,outside.materials.lamps,'Cradle markings',this.pad,1)
  outside.mount(edge,outside.materials.alloy,'Automatic deck barriers',this.rail,1)
  // Seal the two-metre clearance around the moving platform with a
  // chamfered lip. The sleeve below the lip is visible on the descent.
  const metal=new Forms(),glow=new Forms()
  metal.turn(alloy,0,0,0,[[-3,118],[-.96,116],[-.4,114],[-.16,110.58],[-2,110.58],[-4,115],[-260,115,.32],[-265,143,.32]],136)
  glow.turn(gold,0,0,0,[[-.63,110.48,2],[-1.24,110.48,2]],136)
  for(let i=0;i<10;i++){
   const height=-5-i*26
   metal.turn(i%3===2?bronze:cast,0,height,0,[[0,115],[0,112.6],[-1.2,112],[-2,112],[-2.5,114.3],[-24,114.3,.51],[-24,115]],100)
   glow.turn(i%4===0?arc:gold,0,height,0,[[-.89,111.97,1.65],[-1.24,111.97,2.4]],100)
   for(let j=0;j<24;j++){
    const t=j*tau/24
    metal.turn(j%4===0?alloy:graphite,0,height,0,[[-2,115],[-4,113],[-21,113,.57],[-22,115,.18]],5,1,false,t,.226)
    glow.turn(i%2===0?gold:arc,0,height,0,[[-4,112.92,1.96],[-5,112.92,2.3]],4,1,false,t+.017,.119)
    // Recessed windows on maintenance floors, floor indicators and pairs
    // of brass cable trays give the empty shaft a human scale.
    if((i+j)%3!==0){
     const n=(j+5*i)%2
     metal.turn(cast,0,height,0,[[-7,112.93],[-7.6,112.43],[-12.7,112.43],[-13.4,112.93]],5,1,false,t+.044,.159)
     metal.turn(graphite,0,height,0,[[-8,112.38],[-12.2,112.38]],5,1,false,t+.051,.143)
     for(let q=0;q<7;q++){
      const b=t+.058+q*.0195
      if((j+q*7+i*19)%9>2)
       glow.turn(n?0xffbe6e:0xc2e3ed,0,height,0,[[-9.14,112.32,.68],[-10.6,112.32,.52]],1,1,false,b,.016)
      metal.turn(q===0?bronze:cast,0,height,0,[[-8.26,112.21],[-11.8,112.21]],1,1,false,b-.002,.0017)
     }
     for(const e of [0,1]){
      const [x,,z]=polar(t+.065+e*.046,112.28,0)
      metal.block(e===1?bronze:cast,x,height-19,z,3.8,3.2,1.2,3.1,.7,t+.065+e*.046)
     }
    }else{
     for(let q=0;q<4;q++){
      const b=t+.071+.028*q
      metal.turn(q===0?bronze:graphite,0,height,0,[[-5,113],[-8,111.97],[-18,111.97],[-20,113]],1,1,false,b,.018)
     }
    }
    const marks=i+1
    for(let k=0;k<marks;k++){
     const v=-7-k*.95
     glow.turn(k%5===0?arc:gold,0,height,0,[[v,112.74,2.2],[v-.39,112.74,1.47]],1,1,false,t+.211,.01)
    }
    for(let k=0;k<3;k++){
     const [x,,z]=polar(t+.006+k*.017,112.46,0)
     metal.block(k===1?bronze:alloy,x,height-22,z,k===1?.79:.28,18,.69,undefined,undefined,t)
    }
   }
  }
  outside.mount(metal,outside.materials.alloy,'Vertical transit shaft',this.shaft,12)
  outside.mount(glow,outside.materials.lamps,'Service galleries',this.shaft)
  for(const [i,door] of this.doors.entries()){
   const plate=new Forms(),beacons=new Forms(),t=i*Math.PI
   plate.turn(cast,0,-12,0,[[0,0],[0,116],[3,116],[3,0]],96,1,false,t,Math.PI)
   for(const r of [12,26,68,77,99]){
    plate.turn(bronze,0,-12,0,[[1,r-2],[-1,r-2],[-1,r+1],[1,r+1]],96,1,false,t,Math.PI)
    beacons.turn(gold,0,-13.1,0,[[0,r-.7,2],[0,r,2.3]],96,1,false,t,Math.PI)
   }
   for(let j=0;j<20;j++){
    const a=t+Math.PI*(j+.5)/20
    plate.turn(graphite,0,-11,0,[[0,13],[-3,14],[-2,96],[0,96]],3,1,false,a,.038)
   }
   outside.mount(plate,outside.materials.alloy,'Pressure gate',door,18)
   outside.mount(beacons,outside.materials.lamps,'Pressure lock signals',door)
   this.shaft.add(door)
  }
 }
 private install(data?:City){
  const hall=this.hall=new Vernii(this.outside.world,this.noise,this.solar,data)
  hall.group.visible=false
  this.group.add(hall.group)
 }
 private cancel(){
  this.builder?.terminate()
  this.builder=undefined
 }
 // The rigging, cut rock and city blocks can take longer to build than
 // a frame. Prepare them as we reach the vents. If landing is cancelled
 // an old response must not recreate the vault in the abandoned scene.
 private prepare(){
  if(this.failed||this.builder||this.hall||typeof Worker==='undefined')return
  try{
   const pending=this.builder=new Worker(new URL('./scenery.worker.ts',import.meta.url),{type:'module'})
   const failed=()=>{
    if(this.builder!==pending)return
    this.failed=true
    this.cancel()
   }
   pending.onerror=event=>{event.preventDefault();failed()}
   pending.onmessageerror=failed
   pending.onmessage=({data}:{data:City|null})=>{
    if(this.builder!==pending)return
    if(!data?.parts){failed();return}
    this.cancel()
    this.install(data)
   }
   pending.postMessage('vernii')
  }catch{this.failed=true;this.cancel()}
 }
 private release(){
  this.cancel()
  this.hall?.group.removeFromParent()
  this.hall?.dispose()
  this.hall=undefined
 }
 update(lift:VerniiLift|undefined,time:number,eye:T.Vector3,low:boolean,day:number,altitude=Infinity,landed=false){
  const depth=lift?.depth??0
  this.pad.position.y=-depth
  const gap=117.1*(1-smooth(depth,132,238))+.032
  for(const [i,door] of this.doors.entries()){
   door.visible=depth>132;door.position.x=i===0?gap:-gap
  }
  this.rail.position.y=-1.52*(1-(lift?.railing??0))
  this.rail.visible=!!lift&&lift.railing>0
  if(landed||lift)this.wasAtDeck=true
  if(!lift&&!landed&&altitude>(this.wasAtDeck?110:590)){
   this.release()
   // After launch, don't start another job while climbing away.
   if(altitude>590)this.wasAtDeck=false
  }else if(!this.hall){
   // A saved game may start inside the vault. On a normal ride we have
   // several seconds before the doors close, even from a cold start.
   if(depth<=133&&(lift||landed||altitude<440))this.prepare()
   if(lift&&(!this.builder||depth>133)){
    this.cancel()
    this.install()
   }
  }
  if(this.hall){
   this.hall.group.visible=depth>184
   if(depth>184){
    this.eye.copy(eye).y+=shaftDepth
    this.hall.vault.update(time,this.eye,low,day)
    this.hall.update(time,this.eye,low,lift?.bridge??0)
   }
  }
 }
 dispose(){
  this.release()
  this.group.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()})
 }
}
