import * as T from 'three'
import type {ImperiumWorld} from '../../imperium/worlds'
import {cityBuffers,type City} from './scenery'
import {Forms,polar,tau} from './forms'
import {Site} from './site'
import {MachineVault} from './vault'
import {vernii} from './vernii'
import {verniiTraffic} from './vernii-traffic'
import {shaftDepth} from '../../imperium/lift'

const cast=0x343a3e,graphite=0x171c22,bronze=0xad7550,alloy=0x7d817f,gold=0xff9941
const axis=new T.Vector3(.45,.83,.31).normalize()
// The vault has a fixed artificial sun and shares one static light bake
// between every arrival time. Flight collision ends at the freight deck.
export function buildVernii(world:ImperiumWorld){
 const noise=new T.Texture()
 const hall=new Vernii(world,noise,axis)
 const city=cityBuffers(hall.group,hall.sunDepth,hall.roof)
 hall.dispose()
 noise.dispose()
 return city
}

export class Vernii extends Site{
 readonly gates=new T.Group()
 readonly vault:MachineVault
 constructor(world:ImperiumWorld,noise:T.Texture,sun:T.Vector3,prepared?:City){
  super(world,axis,'shield',prepared,'vault')
  this.group.name='Vernii · machine works'
  this.group.position.y=-shaftDepth
  vernii(this)
  verniiTraffic(this)
  this.connections()
  this.vault=new MachineVault(this,noise,sun)
  this.bake()
 }
 private connections(){
  const m=this.alloy,l=this.lamps
  const tongues=new Forms()
  for(let i=0;i<4;i++){
   const yaw=tau*i/4,w=i===2?20:12
   const [x,,z]=polar(yaw,196,0)
   m.block(graphite,x,-13,z,w+5,9,128,w+2,128,yaw)
   m.block(alloy,x,-4,z,w,4,128,w,128,yaw)
   const [a,,b]=polar(yaw,121,0)
   tongues.block(bronze,a,-2,b,w,2,22,w,22,yaw)
   for(const side of [-1,1]){
    const p=(r:number,h:number)=>polar(yaw,r,h,side*(w*.5-.25)*Math.cos(yaw),-side*(w*.5-.25)*Math.sin(yaw))
    m.rod(cast,p(132,.8),p(260,.8),.16,.16,5)
    l.rod(gold,p(132,1),p(260,1),.093,.093,4)
    for(let j=0;j<20;j++){
     const r=132+6.6*j
     m.rod(bronze,p(r,-3.1),p(r,1.1),.18,.13,5)
    }
   }
  }
  this.mount(tongues,this.materials.alloy,'Docking tongues',this.gates)
  this.group.add(this.gates)
  for(let j=0;j<8;j++){
   const t=tau*(j+.5)/8+(j===3?-.259:j===4?.259:0)
   const [x,,z]=polar(t,120,0)
   m.turn(graphite,x,-470,z,[[0,21],[340,9],[443,8],[453,13],[464,11],[464,0]],18)
   l.turn(gold,x,0,z,[[-10,12,2],[-9.5,12,2]],16)
   for(const k of [-1,1]){
    const p=(h:number)=>polar(t+k*.019,117,h)
    m.rod(alloy,p(-9),p(700),.29,.29,7)
   }
  }
 }
 update(time:number,eye:T.Vector3,low:boolean,latched=0){
  this.gates.position.y=-3.6*(1-latched)
  super.update(time,eye,low,1)
 }
}
