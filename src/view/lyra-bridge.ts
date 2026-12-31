import * as T from 'three'
import {Parts,standard,type P} from './model'
import {mix,smooth,v,type V} from '../sim/math'
import type {Flight} from '../sim/flight'
import type {CockpitDisplays} from './cabin-displays'

const sides=[-1,1]
const opal=0xd6c6bf,brass=0xc8a464,aubergine=0x291e34
const solid=(color:number,emissive:number)=>standard(color,.33,.41,{side:T.DoubleSide,emissive})
const lit=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})

export class LyraBridge{
 readonly group=new T.Group()
 private wave=lit(0xe5a9ff)
 private status=lit(0xffe1b5)
 constructor(private instruments:CockpitDisplays){
  const p=new Parts()
  const shell=solid(opal,0x44313e),trim=solid(brass,0x4c3127),lining=solid(aubergine,0x171023)
  const glow=lit(0xe6a8ff),dull=lit(0x754767),cream=lit(0xffe2b9)
  for(const s of sides){
   const outline=(a:number,rear:number):P=>[s*(1.55+rear*.25)*Math.sin(a),.06+.77*Math.cos(a)-rear*.008,-1.69+rear+.19*Math.sin(a)**2]
   for(let i=0;i<16;i++){
    const a=i/16*Math.PI,b=(i+1)/16*Math.PI
    const front=outline(a,0),next=outline(b,0),back=outline(a,.18),tail=outline(b,.18)
    p.tube(front,next,.055,lining,10,.053)
    p.tube(back,tail,.04,shell,10,.039)
    p.face([front,next,tail,back],trim,v(0,0,1))
    if(i>1&&i<14)p.tube([back[0],back[1],back[2]+.034],[tail[0],tail[1],tail[2]+.034],i===7?.019:.008,i%4===0?cream:this.wave,10)
    if(i<5)p.face([back,tail,[tail[0]*1.17,.77,.57],[back[0]*1.17,.77,.57]],lining,v(0,-1))
    if(i>11)p.face([back,tail,[tail[0]*1.17,-1.25,.57],[back[0]*1.17,-1.25,.57]],lining,v(0,1))
   }
   const a:P=[s*.95,-.57,-1.35],b:P=[s*1.50,-.22,-1.44],c:P=[s*1.54,.34,-1.3],d:P=[s*1.87,.51,-.22]
   p.tube(a,b,.055,lining,12,.041)
   p.tube(b,c,.046,shell,12,.034)
   p.tube(c,d,.047,trim,12,.043)
   p.tube([s*1.49,-.18,-1.39],[s*1.54,.27,-1.29],.012,glow,10)
   p.face([[s*.06,-.695,-1.63],[s*1.23,-.522,-1.31],[s*1.26,-.77,-.88],[s*.08,-1.16,-.81]],shell,v(0,1))
   p.tube([s*.08,-.696,-1.59],[s*1.23,-.514,-1.29],.018,trim,10)
   for(let i=0;i<7;i++){
    const x=.94+i*.067,y=mix(-.611,-.49,i/7),z=mix(-1.26,-.89,i/7)
    p.box([.046,.028,.14],[s*x,y,z],i===6?trim:lining,.011,[0,-s*.55,0])
    p.box([.019,.011,.078],[s*x,y+.021,z],i%3===0?cream:dull,.003,[0,-s*.55,0])
   }
   p.tube([s*.37,-.781,-1.09],[s*1.53,-.431,-.71],.026,trim,12,.017)
   p.tube([s*.63,-1.08,-1.23],[s*.63,-.69,-1.23],.084,lining,12,.045)
  }
  p.box([1.62,.38,.16],[0,-.8,-1.09],lining,.07,[-.5,0,0])
  p.box([1.53,.357,.057],[0,-.81,-.998],trim,.047,[-.5,0,0])
  this.instruments.mount(p,.706,.306,.372,-.804,-.963,[-.5,0,0])
  p.box([.093,.052,.09],[0,-.607,-1.151],this.status,.021,[0,.72,.72])
  p.box([.074,.095,.082],[0,.695,-1.47],cream,.014,[0,.72,.72])
  p.finish(this.group,false)
  for(const part of this.group.children)part.receiveShadow=false
 }
 update(f:Flight,eye:V,aspect:number){
  const portrait=aspect<1
  this.group.position.set(0,portrait?-.17:0,0).applyQuaternion(f.s.q).add(eye)
  this.group.quaternion.copy(f.s.q)
  this.group.scale.set(portrait?Math.min(.86,aspect*1.6):1,1,1)
  this.instruments.update(f,portrait)
  this.wave.color.setHex(f.jump?0xeebbff:0x9d58b7).multiplyScalar(1+smooth(f.s.burn,0,1)*.64)
  this.status.color.setHex(f.s.burn>.01?0xe6a7ff:0xffe2b9)
 }
}
