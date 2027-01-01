import * as T from 'three'
import {Parts,P,standard} from './model'
import {Flight} from '../sim/flight'
import {v,V,seeded} from '../sim/math'
import {CrewDeck} from './cabin-deck'
import {CockpitDisplays} from './cabin-displays'
import {MissionCabin} from './cabin-mission'
import {ViperCockpit} from './viper-cockpit'
import {AuroraBridge} from './aurora-bridge'
import {LyraBridge} from './lyra-bridge'
import {AsterionBridge} from './asterion-bridge'
import {EnterpriseBridge} from './enterprise-bridge'
import {isExpeditionCraft,isDuneVehicle,type DuneVehicle} from '../sim/vehicles'
import {ImperialBridge} from './imperium/bridge'

export class Cabin{
 readonly group=new T.Group()
 private readonly instruments=new CockpitDisplays()
 private lander?:LanderCabin
 private upper?:CrewDeck
 private command?:CrewDeck
 private mission?:MissionCabin
 private fighter?:ViperCockpit
 private flagship?:AuroraBridge
 private choirVessel?:LyraBridge
 private warpVessel?:AsterionBridge
 private galaxyBridge?:EnterpriseBridge
 private bridges=new Map<DuneVehicle,ImperialBridge>()
 private current?:ViperCockpit|LanderCabin|CrewDeck|MissionCabin|AuroraBridge|LyraBridge|AsterionBridge|EnterpriseBridge|ImperialBridge
 private imperial(id:DuneVehicle){
  let bridge=this.bridges.get(id)
  if(!bridge){
   bridge=new ImperialBridge(id,this.instruments)
   this.bridges.set(id,bridge)
  }
  return bridge
 }
 update(f:Flight,eye:V,aspect=(globalThis.innerWidth||16)/(globalThis.innerHeight||9)){
  const id=f.s.vehicle
  if(this.mission&&this.mission.id!==id){
   this.mission.dispose()
   this.mission=undefined
  }
  const deck=isExpeditionCraft(id)?(this.mission??=new MissionCabin(id,this.instruments)):
   isDuneVehicle(id)?this.imperial(id):
   id==='viper'?(this.fighter??=new ViperCockpit(this.instruments)):
   id==='aurora'?(this.flagship??=new AuroraBridge(this.instruments)):
   id==='lyra'?(this.choirVessel??=new LyraBridge(this.instruments)):
   id==='asterion'?(this.warpVessel??=new AsterionBridge(this.instruments)):
   id==='enterprise'?(this.galaxyBridge??=new EnterpriseBridge(this.instruments)):
   id==='starship'?(this.upper??=new CrewDeck(false,this.instruments)):
   f.s.vehicle==='galactica'?(this.command??=new CrewDeck(true,this.instruments)):(this.lander??=new LanderCabin(this.instruments))
  if(this.current!==deck){
   this.group.clear()
   this.group.add(deck.group)
   this.current=deck
  }
  deck.update(f,eye,aspect)
 }
}

// The eye is inside the pressure shell, 5.5 m forward of the mass centre.
// Windshield posts and the glare shield rotate with the hull during free look.
class LanderCabin{
 group=new T.Group()
 annunciators=new T.MeshBasicMaterial({color:0x91e9fe})
 constructor(private instruments:CockpitDisplays){
  const p=new Parts()
  const shell=standard(0x2a3036,.36,.67,{side:T.DoubleSide,emissive:0x030507})
  const lining=standard(0x080c10,.14,.67,{side:T.DoubleSide})
  const alloy=standard(0x4b535d,.65,.37)
  const pad=standard(0x111921,.10,.73)
  const trim=standard(0xa56627,.54,.42,{emissive:0x160d03})
  const light=new T.MeshBasicMaterial({color:0x9caea8})
  const lamp=new T.MeshBasicMaterial({color:0xd59955})
  const dark=new T.MeshBasicMaterial({color:0x030b11})
  const rnd=seeded(9163)
  const forward=v(0,0,1)
  p.box([.98,.067,.441],[0,.611,-.802],shell,.018)
  p.box([.946,.027,.41],[0,.573,-.797],lining,.007)
  for(const s of [-1,1]){
   p.box([.224,.051,.365],[s*.322,.559,-.793],pad,.009)
   p.box([.13,.017,.278],[s*.322,.53,-.793],alloy,.007)
   p.box([.066,.007,.228],[s*.322,.518,-.793],this.annunciators,.003)
   for(let i=0;i<5;i++){
    p.box([.051,.023,.067],[s*.16,.554,-.967+.079*i],i===0?trim:pad,.008)
    p.box([.021,.009,.038],[s*.16,.539,-.967+.079*i],i===2?lamp:alloy,.003)
   }
  }
  for(let i=0;i<10;i++)p.box([.193,.018,.012],[0,.555,-.967+.034*i],alloy)
  for(const s of [-1,1]){
   const pt=(x:number,y:number,z:number):P=>[s*x,y,z]
   const join=(x0:number,x1:number,z0:number,z1:number,width:number,material:T.Material)=>{
    p.tube(pt(x0,-.626,z0),pt(x1,.875,z1),width,material,12,width*.87)
   }
   // The double seals enclose the structural post between the forward and side panes.
   join(1.31,.799,-1.389,-1.06,.067,lining)
   join(1.309,.799,-1.358,-1.032,.053,shell)
   join(1.277,.764,-1.369,-1.041,.014,alloy)
   join(1.345,.834,-1.357,-1.032,.012,alloy)
   join(1.345,.830,-1.312,-.991,.011,pad)
   p.tube(pt(1.39,-.74,-.08),pt(.89,.82,-.051),.121,lining,12,.089)
   for(let j=0;j<12;j++){
    const t=j/11,x=1.307-.507*t,y=-.61+t*1.471,z=-1.291+t*.322
    p.tube(pt(x,y,z),pt(x,y,z+.009),.0105,j===2?trim:alloy,6)
    p.tube(pt(x,y,z+.006),pt(x,y,z+.012),.005,lining,6)
   }
   p.tube(pt(0,.655,-1.142),pt(.88,.636,-1.123),.048,lining)
   p.tube(pt(0,.682,-1.132),pt(.88,.659,-1.104),.046,shell)
   p.tube(pt(0,.636,-1.106),pt(.88,.613,-1.085),.009,alloy)
   p.tube(pt(.899,.634,-1.115),pt(.92,.555,.33),.066,shell,12)
   p.face([pt(0,.665,-1.123),pt(.89,.65,-1.108),pt(.929,.568,.5),pt(0,.57,.5)],lining,v(0,-1))
   p.face([pt(1.25,-.61,-1.47),pt(1.25,-.48,.65),pt(1.18,-1,.61),pt(1.17,-1,-1.65)],shell,v(-s))
   p.tube(pt(1.39,-.49,-1.4),pt(1.18,-.34,.66),.095,shell)
   p.tube(pt(1.32,-.44,-1.4),pt(1.1,-.28,.66),.033,pad)
   p.tube(pt(1.29,-.433,-1.39),pt(1.08,-.27,.66),.012,alloy)
   // Sloped glare shield above the avionics rack.
   const top=[pt(0,-.49,-1.34),pt(.59,-.482,-1.34),pt(1.41,-.538,-1.423)]
   const front=[pt(0,-.368,-1.00),pt(.54,-.368,-1.00),pt(1.27,-.408,-1.04)]
   for(let i=0;i<2;i++){
    p.face([top[i],top[i+1],front[i+1],front[i]],shell,v(0,1))
    p.face([front[i],front[i+1],pt(i===0?.54:1.26,-1,-.68),pt(i===0?0:.54,-1,-.68)],lining,forward)
    p.tube(front[i],front[i+1],.029,pad,16)
    p.tube(top[i],top[i+1],.011,alloy)
   }
   p.tube(pt(.58,-.479,-1.34),pt(.54,-.36,-1),.012,lining)
   for(let i=0;i<9;i++){
    const x=.659+i*.061
    p.box([.023,.008,.102],pt(x,-.428-(x-.66)*.082,-1.198),lining,.003,[-.28,0,-s*.052])
   }
   // Guarded switch banks. Position lights report power and heat status.
   p.box([.511,.23,.032],pt(.858,-.55,-.936),shell,.015,[-.42,s*.055,-s*.044])
   p.box([.492,.077,.029],pt(.858,-.49,-.93),dark,.005,[-.42,s*.055,-s*.044])
   for(let i=0;i<8;i++){
    const x=.655+i*.058
    const z=-.913-(x-.85)*.055
    const y=-.480-(x-.85)*.046
    p.box([.039,.021,.005],pt(x,y,z),i===0?this.annunciators:rnd()>.74?light:lining,.002,[-.42,0,-s*.042])
    p.box([.032,.008,.007],pt(x,y-.025,z+.008),i===0?lamp:alloy)
    p.tube(pt(x,y-.086,z+.026),pt(x,y-.078,z+.052),.016,pad,12)
    p.tube(pt(x,y-.078,z+.052),pt(x,y-.071,z+.076),.009,alloy,8,.014)
   }
   p.box([.055,.058,.103],pt(1.159,-.53,-.985),trim,.01)
   p.box([.042,.057,.042],pt(1.158,-.51,-.942),pad,.005)
  }
  p.box([1.062,.53,.127],[0,-.67,-.82],shell,.022,[-.385,0,0])
  p.box([.97,.276,.074],[0,-.536,-.856],lining,.018,[-.385,0,0])
  for(const s of [-1,1]){
   p.box([.446,.241,.077],[s*.23,-.529,-.821],dark,.007,[-.385,0,0])
   for(let i=0;i<5;i++){
    const x=s*.48,y=-.592+i*.04
    p.box([.023,.022,.035],[x,y,-.784-(y+.527)*.41],i===3?trim:alloy,.004,[-.41,0,0])
   }
  }
  this.instruments.mount(p,.427,.207,.23,-.512,-.779,[-.385,0,0])
  p.finish(this.group,false)
  for(const child of this.group.children)child.receiveShadow=false
 }
 update(f:Flight,eye:V,aspect:number){
  const portrait=aspect<1
  this.group.quaternion.copy(f.s.q)
  this.group.position.set(0,portrait?-.32:-.076,0).applyQuaternion(f.s.q).add(eye)
  this.group.scale.set(portrait?Math.min(1,aspect*1.72):Math.min(1.22,aspect*.64),portrait?1.19:1,1)
  this.instruments.update(f,portrait)
  this.annunciators.color.setHex(f.s.skin>900||f.s.load>6?0xff653e:f.ap?0x8beeac:0x8dd3f6)
 }
}
