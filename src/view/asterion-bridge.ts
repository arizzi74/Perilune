import * as T from 'three'
import type {Flight} from '../sim/flight'
import {clamp,mix,v,type V} from '../sim/math'
import {Parts,standard,type P} from './model'
import type {CockpitDisplays} from './cabin-displays'

const sides=[-1,1]
const lit=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
const trim=(color:number,emissive:number,roughness:number,metalness=.28)=>
 standard(color,metalness,roughness,{emissive,side:T.DoubleSide})
const fieldTint=new T.Color(0x79d9ff),fieldPeak=new T.Color(0xc0fbff)

export class AsterionBridge{
 readonly group=new T.Group()
 private readonly field=Array.from({length:11},()=>lit(0x173342))
 private readonly status=lit(0x92e4ff)
 constructor(private displays:CockpitDisplays){
  this.group.name='Asterion · survey flight deck'
  const p=new Parts()
  const ceramic=trim(0xd5cfbf,0x474137,.39)
  const titanium=trim(0x798795,0x212b39,.37,.57)
  const copper=trim(0xb7805e,0x472719,.37,.53)
  const panel=trim(0x354961,0x111d2b,.58)
  const rubber=trim(0x111625,0x0b111c,.75,.12)
  const lining=trim(0x263244,0x192132,.67)
  const pale=lit(0xd3f6ff),blue=lit(0x78d6f0),amber=lit(0xffc07e)
  for(const s of sides){
   const pt=(x:number,y:number,z:number):P=>[s*x,y,z]
   const crown=[
    pt(0,.66,-1.88),pt(.48,.69,-1.90),pt(1.03,.76,-1.78),
    pt(1.55,.65,-1.46),pt(1.97,.44,-.92),pt(2.06,.40,.65),
   ]
   const sill=[
    pt(0,-.60,-1.92),pt(.48,-.59,-1.93),pt(1.11,-.52,-1.84),
    pt(1.65,-.43,-1.55),pt(2.02,-.40,-.92),pt(2.09,-.42,.65),
   ]
   const lip=([x,y,z]:P):P=>[x,y+.068,z+.059]
   const fascia=([x,y,z]:P):P=>[x,y-.12,z+.14]
   for(let i=1;i<crown.length;i++){
    const a=crown[i-1],b=crown[i],c=sill[i-1],d=sill[i]
    p.face([a,b,lip(b),lip(a)],ceramic,v(0,0,1))
    p.tube(a,b,.021,rubber,8)
    p.face([lip(a),lip(b),[b[0],.92,.88],[a[0],.92,.88]],lining,v(0,-1))
    if(i<5){
     p.tube([a[0],a[1]+.095,a[2]+.072],[b[0],b[1]+.095,b[2]+.072],.015,copper,8)
    }
    p.face([c,d,fascia(d),fascia(c)],ceramic,v(0,0,1))
    p.face([fascia(c),fascia(d),[d[0],-1.42,d[2]+.13],[c[0],-1.42,c[2]+.13]],panel,v(0,0,1))
    p.tube(c,d,.019,rubber,8)
    p.tube([c[0],c[1]-.061,c[2]+.091],[d[0],d[1]-.061,d[2]+.091],.008,i===4?amber:blue,8)
   }
   // The swept piers frame the forward pane and carry the outer canopy.
   for(const [a,b,width] of [[crown[2],sill[3],.09],[crown[4],sill[4],.105]] as const){
    const inboard=([x,y,z]:P,k:number):P=>[x-s*width*k,y,z+.035*k]
    p.face([a,b,inboard(b,1.26),inboard(a,1)],ceramic,v(0,0,1))
    p.face([a,b,[b[0]+s*.08,b[1],b[2]-.035],[a[0]+s*.09,a[1],a[2]-.04]],titanium,v(0,0,1))
    p.tube(inboard(a,1.05),inboard(b,1.30),.015,rubber,8)
    p.tube(inboard(a,.69),inboard(b,.92),.007,copper,8)
    for(let i=0;i<4;i++){
     const t=.16+i*.23
     p.box([.023,.022,.021],[mix(a[0],b[0],t)-s*width*.4,mix(a[1],b[1],t),mix(a[2],b[2],t)+.026],titanium,.004,[0,0,s*.42])
    }
   }
   // Recesses in the overhead cladding stay legible in side view.
   const overhead=(x:number,t:number,d:number):P=>pt(x,.80+t*.09+d,-1.58+t*2.15)
   for(const [x,w] of [[.28,.34],[.83,.40],[1.39,.33]]){
    p.face([overhead(x,.16,-.02),overhead(x+w,.16,-.02),overhead(x+w,.76,-.029),overhead(x,.76,-.029)],panel,v(0,-1))
    p.tube(overhead(x+.062,.171,-.032),overhead(x+w-.061,.171,-.032),.009,pale,8)
    for(let i=0;i<5;i++){
     const t=.286+i*.051
     p.tube(overhead(x+.073,t,-.039),overhead(x+w-.077,t,-.039),.009,rubber,6)
    }
   }
   // Angled side banks leave the centre console and sightline unobstructed.
   const shelf=(u:number,t:number,rise=0):P=>pt(1.02+u*.88,-.707+u*.134-t*.27+rise,-1.48+u*.76+t*.69)
   p.face([shelf(0,0),shelf(1,0),shelf(1,1),shelf(0,1)],panel,v(0,1))
   p.face([shelf(0,1),shelf(1,1),pt(1.89,-1.35,.04),pt(.97,-1.35,-.65)],lining,v(0,0,1))
   p.tube(shelf(.04,.04,.027),shelf(.98,.04,.027),.016,copper,8)
   p.tube(shelf(.06,.93,.018),shelf(.93,.93,.018),.023,rubber,9)
   for(let i=0;i<7;i++){
    const u=.13+.11*i,angle:[number,number,number]=[-.29,s*.58,0]
    p.box([.076,.042,.098],shelf(u,.32,.044),rubber,.008,angle)
    p.box([.041,.014,.045],shelf(u,.30,.070),i===0?amber:i%3===0?blue:titanium,.004,angle)
    p.box([.061,.026,.057],shelf(u,.53,.024),titanium,.006,angle)
   }
   const handle=(u:number,t:number,h:number)=>shelf(u,t,h)
   for(const d of [-1,1])p.tube(handle(.71+d*.10,.69,.01),handle(.71+d*.10,.66,.132),.017,titanium,8)
   p.tube(handle(.61,.66,.132),handle(.81,.66,.132),.022,rubber,10)
   p.tube(handle(.68,.66,.139),handle(.73,.66,.139),.023,copper,9)
   p.face([sill[4],sill[5],pt(2.04,-1.4,.74),pt(1.97,-1.4,-.92)],lining,v(-s))
   p.tube(pt(2.021,-.51,-.85),pt(2.079,-.53,.61),.012,pale,8)
   for(let i=0;i<4;i++)p.box([.158,.23,.198],pt(1.89,-.95,-.56+i*.31),i===1?titanium:panel,.018,[0,s*.12,0])
   const bulkhead=(x:number,t:number,lift=0):P=>pt(x,-.86-t*.53,-1.12+t*.28+lift)
   p.face([bulkhead(.09,0),bulkhead(.86,0),bulkhead(.62,1),bulkhead(.09,1)],lining,v(0,0,1))
   p.tube(bulkhead(.79,.12,.021),bulkhead(.62,.85,.021),.016,titanium,8)
   for(let i=0;i<6;i++)p.tube(bulkhead(.23,.32+i*.061,.018),bulkhead(.49,.32+i*.061,.018),.012,rubber,8)
  }
  const angle=-.41,rotation:P=[angle,0,0],c=Math.cos(angle),q=Math.sin(angle)
  const gauge=(x:number,y:number,z:number):P=>[x,-.643+y*c-z*q,-1.27+y*q+z*c]
  p.box([1.82,.47,.19],gauge(0,0,-.08),ceramic,.066,rotation)
  p.box([1.73,.416,.062],gauge(0,0,.026),rubber,.035,rotation)
  for(const s of sides){
   p.box([.752,.337,.044],gauge(s*.397,.004,.068),titanium,.022,rotation)
   p.box([.724,.311,.031],gauge(s*.397,.004,.093),rubber,.015,rotation)
   p.box([.265,.024,.024],gauge(s*.502,-.17,.102),copper,.004,rotation)
  }
  const screen=gauge(0,.004,.112)
  this.displays.mount(p,.693,.284,.397,screen[1],screen[2],rotation)
  p.box([.104,.318,.041],gauge(0,.001,.109),panel,.014,rotation)
  for(let i=0;i<5;i++)p.box([.035,.022,.013],gauge(0,-.098+i*.045,.142),i%3===0?blue:titanium,.005,rotation)
  // The drive's field indicator follows the live jump intensity.
  p.box([.506,.109,.114],gauge(0,.271,-.018),rubber,.027,rotation)
  p.box([.465,.074,.025],gauge(0,.275,.046),panel,.017,rotation)
  for(const [i,lamp] of this.field.entries())p.box([.031,.020,.013],gauge((i-5)*.037,.277,.067),lamp,.003,rotation)
  p.box([.112,.014,.016],gauge(0,.304,.062),this.status,.006,rotation)
  p.box([.436,.081,.235],[0,.767,-1.77],rubber,.019)
  for(const s of sides)p.box([.165,.013,.142],[s*.115,.719,-1.771],pale,.006)
  p.box([4.32,.13,3.55],[0,-1.48,-.48],rubber,.043)
  p.finish(this.group,false)
  for(const part of this.group.children)part.receiveShadow=false
 }
 update(f:Flight,eye:V,aspect:number){
  const portrait=aspect<1
  this.group.quaternion.copy(f.s.q)
  this.group.position.set(0,portrait?-.115:0,0).applyQuaternion(f.s.q).add(eye)
  this.group.scale.set(portrait?Math.min(.94,aspect*1.40):1,1,1)
  const charged=clamp(f.jump?.intensity??0)
  this.status.color.setHex(f.jump?0xe6fcff:f.s.driveHeat>.86?0xffab71:f.ap?0x9bfdcd:0x92e4ff)
  for(const [i,lamp] of this.field.entries()){
   const strength=clamp(charged*this.field.length-i)
   lamp.color.setHex(0x173342).lerp(i>7?fieldPeak:fieldTint,strength)
  }
  this.displays.update(f,portrait)
 }
}
