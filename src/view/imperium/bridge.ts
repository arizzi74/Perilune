import * as T from 'three'
import {clamp,mix,TAU,v,type V} from '../../sim/math'
import {hullAttitude} from '../../sim/ship'
import type {DuneVehicle} from '../../sim/vehicles'
import type {Flight} from '../../sim/flight'
import type {CockpitDisplays} from '../cabin-displays'
import {Parts,type P,standard} from '../model'

const lit=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
const panel=(color:number,emissive:number)=>standard(color,.54,.42,{emissive})

// Three different pressure frames share a paired navigation display. Two
// mechanical needles above the switch banks indicate thrust and propellant.
export class ImperialBridge{
 readonly group=new T.Group()
 private status=lit(0xfde5b5)
 private needles:T.Group[]=[]
 constructor(id:DuneVehicle,private displays:CockpitDisplays){
  const ix=id==='ixian',cargo=id==='lighter',kite=id==='ornithopter',p=new Parts()
  const shell=panel(ix?0x354845:cargo?0x625548:0x433f36,ix?0x0d1e1a:0x130f0a)
  const trim=panel(ix?0xeabc72:cargo?0xba7650:0xc2a16a,0x28170d)
  const lining=panel(0x171719,0x090807),grip=panel(0x3c3028,0x110b09),steel=panel(0x888684,0x13151b)
  const lamp=lit(ix?0x9fe5d6:cargo?0xffab77:0xffcb88),faint=lit(ix?0x396353:0x704d32)
  const glass=lit(0x070806)
  const half=ix?1.68:cargo?1.595:1.55,top=cargo?.493:.735
  const sill=ix?-.5:cargo?-.462:-.563
  for(const s of [-1,1]){
   const pt=(x:number,y:number,z:number):P=>[s*x,y,z]
   const corner=pt(half,sill,-1.426),crown=pt(cargo?1.46:1.055,top,-1.302)
   if(ix){
    const arc=(t:number):P=>pt(.14+(half-.14)*Math.sin(t),-.03+.724*Math.cos(t),-1.446+.103*Math.sin(t))
    for(let i=0;i<18;i++){
     const a=arc(i*.131),b=arc((i+1)*.131)
     p.tube(a,b,.073,shell,12)
     p.tube([a[0],a[1],a[2]+.064],[b[0],b[1],b[2]+.064],.017,trim,10)
     if(i%3===0)p.ball([a[0],a[1],a[2]+.085],.0145,lamp)
    }
    p.tube(pt(.144,.694,-1.446),pt(0,.691,-1.45),.074,shell,12)
   }else{
    const width=cargo?.114:.069
    p.tube(corner,crown,width,lining,10,width*.9)
    p.tube(pt(half+.016,sill,-1.38),pt(cargo?1.468:1.064,top,-1.249),width*.826,shell,10)
    p.tube(pt(half-.038,sill,-1.333),pt(cargo?1.404:1.011,top,-1.217),.013,trim,8)
    p.tube(crown,pt(0,top,-1.359),width*.97,shell,10)
    p.tube(pt(1.386,kite?.751:.593,-.191),pt(1.607,-.47,-.177),.095,shell,10)
    for(let i=0;i<12;i++){
     const t=.04+i*.082
     const x=mix(half,cargo?1.46:1.055,t),y=mix(sill,top,t),z=mix(-1.424,-1.296,t)
     p.tube(pt(x,y,z+.077),pt(x,y,z+.129),.013,i%4?steel:trim,6)
    }
    if(!cargo){
     // A second brace behind each shoulder of the multi-pane canopy.
     p.tube(corner,pt(1.205,.717,-.14),.057,shell,12,.037)
     p.tube(pt(1.086,.658,-1.295),pt(1.205,.717,-.14),.038,steel,10)
    }
   }
   p.tube(corner,pt(.487,-.584,-1.295),.055,lining,12)
   p.tube(pt(half,sill+.015,-1.382),pt(.457,-.551,-1.252),.021,trim,10)
   p.face([corner,pt(.56,-.58,-1.287),pt(.47,-1.285,-.666),pt(1.781,-1.124,-.526)],shell,v(0,1,1))
   if(kite){
    // Close the pressure shell behind the switch banks. At full side
    // gaze the shoulder rail and the floor both enter the pilot's field.
    const end=pt(1.394,-.272,1.53)
    p.face([pt(1.563,sill,-1.53),end,pt(1.528,-1.50,1.53),pt(1.66,-1.50,-1.53)],lining,v(-s))
    p.tube(pt(half,sill,-1.412),end,.085,grip,12,.072)
    p.tube(pt(1.485,sill-.022,-1.412),pt(1.332,-.298,1.51),.019,trim,10)
    p.tube(pt(1.282,.72,1.03),pt(1.44,-.34,.874),.096,shell,12)
    p.tube(pt(1.36,.682,-.20),pt(1.239,.682,1.53),.046,steel,10)
    for(let i=0;i<5;i++){
     const x=1.453-.013*i,y=-.644+.021*i,z=-.681+.363*i
     p.box([.118,.357,.315],pt(x,y-.162,z),shell,.019,[.019,-s*.039,s*.095])
     p.box([.045,.159,.265],pt(x-.075,y-.146,z),lining,.011,[.019,-s*.039,s*.095])
     for(let j=0;j<4;j++)p.box([.018,.012,.19],pt(x-.097,y-.092-.033*j,z),j===0&&i===1?lamp:grip,.004,[0,-s*.039,0])
     p.tube(pt(x-.092,y,z),pt(x-.119,y,z),.018,steel,6)
    }
   }else{
    p.face([pt(half,sill,-1.428),pt(1.405,-.336,.534),pt(1.44,-1.31,.65),pt(1.65,-1.21,-1.379)],lining,v(-s))
    p.tube(pt(half,sill,-1.412),pt(1.42,-.295,.33),.087,grip,10)
   }
   // Circular gauge with an index mark, brass bezel and real moving pointer.
   const x=s*.834,y=-.568,z=-.995
   p.tube([x,y,z-.18],[x,y,z-.04],.144,lining,28,.134)
   p.rim([x,y,z-.05],.117,.012,trim,undefined,36)
   p.tube([x,y,z-.066],[x,y,z-.026],.107,glass,32)
   for(let j=0;j<21;j++){
    const t=-2.41+j*.241
    p.box([.006,j%5?.011:.022,.005],[x+.091*Math.sin(t),y+.091*Math.cos(t),z-.023],j%5?faint:lamp,0,[0,0,-t])
   }
   p.tube([x,y,z-.032],[x,y,z-.005],.023,trim,12)
   const needle=new T.Group()
   needle.add(new T.Mesh(new T.ConeGeometry(.009,.095,6).translate(0,.033,0),lamp))
   needle.position.set(x,y,z-.011)
   this.needles.push(needle);this.group.add(needle)
   p.box([.321,.192,.125],pt(1.119,-.607,-.959),lining,.022,[-.28,-s*.2,0])
   for(let j=0;j<5;j++){
    const u=.99+j*.061,w=-.958+.012*j
    p.box([.041,.021,.029],pt(u,-.556,w+.061),j===3?lamp:faint,0,[-.27,-s*.16,0])
    p.tube(pt(u,-.63,w+.073),pt(u,-.618,w+.121),.013,j%3?steel:trim,8)
   }
   p.box([.19,.084,.162],pt(.135,top-.036,-1.227),lining,.012)
   p.box([.135,.018,.076],pt(.127,top-.077,-1.193),lamp,.004)
  }
  const pitch=-.495,rot:P=[pitch,0,0]
  const at=(x:number,y:number,z:number):P=>[x,-.645+y*Math.cos(pitch)-z*Math.sin(pitch),-1.024+y*Math.sin(pitch)+z*Math.cos(pitch)]
  p.box([1.51,.463,.242],at(0,-.041,-.133),lining,.04,rot)
  p.box([1.439,.36,.078],at(0,-.01,-.013),shell,.019,rot)
  p.box([1.401,.333,.028],at(0,-.004,.024),trim,.01,rot)
  p.box([1.388,.321,.018],at(0,-.003,.036),glass,.007,rot)
  const [,y,z]=at(0,0,.048)
  this.displays.mount(p,.648,.294,.347,y,z,rot)
  p.box([.019,.289,.027],at(0,0,.055),trim,.004,rot)
  p.box([.167,.048,.077],at(0,.192,.006),lining,.012,rot)
  p.box([.114,.011,.029],at(0,.191,.043),this.status,.003,rot)
  if(kite){
   p.box([3.78,.317,3.126],[0,top+.139,0],lining,.05)
   p.box([3.52,.092,3.2],[0,-1.53,0],lining)
   p.box([3.54,.99,.105],[0,-1.042,-1.575],grip)
   p.box([3.53,2.285,.095],[0,-.394,1.56],grip)
  }else p.box([3.78,.317,2.295],[0,top+.139,-.394],lining,.05)
  for(let i=0;i<11;i++)p.box([.102,.021,.337],[(i-5)*.136,top-.03,-.916],i%4?grip:trim,.005)
  p.finish(this.group,false)
  for(const child of this.group.children)child.receiveShadow=false
 }
 update(f:Flight,eye:V,aspect:number){
  const q=hullAttitude(f.s),portrait=aspect<1
  this.group.quaternion.copy(q)
  this.group.position.set(0,portrait?-.126:0,0).applyQuaternion(q).add(eye)
  this.group.scale.set(portrait?Math.min(.88,aspect*1.52):Math.min(1.22,aspect*.645),1,1)
  this.displays.update(f,portrait)
  for(const [i,g] of this.needles.entries()){
   const level=clamp(i?f.s.prop/f.s.spec.propellant:f.s.burn)
   g.rotation.z=(.5-level)*TAU*.766
  }
  this.status.color.setHex(f.s.skin>900||f.s.load>6?0xff4533:f.s.gear>.95||f.ap?0xa9ffc2:0xffcc88)
 }
}
