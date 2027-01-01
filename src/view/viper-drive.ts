import * as T from 'three'
import {clamp,mix,smooth,TAU,v} from '../sim/math'
import type {Flight} from '../sim/flight'
import {SurfaceBatch,fullShell,plate,shell} from './asterion-geometry'
import {Parts,standard,type P} from './model'

const zAxis=v(0,0,1)
const sides=[-1,1]
const alloy=standard(0xffffff,.68,.38,{vertexColors:true})
const color=(value:number)=>new T.MeshBasicMaterial({color:value,toneMapped:false})
type Jet={origin:T.Vector3,out:T.Vector3,align:T.Quaternion,torque:T.Vector3}
type Engine={center:P,radius:number,phase:number}
const engines:Engine[]=[
 {center:[-.91,-.165,4.99],radius:.548,phase:.7},
 {center:[.91,-.165,4.99],radius:.548,phase:2.9},
 {center:[0,.72,4.87],radius:.491,phase:4.7},
]

function plumeTexture(){
 const w=4,h=256,data=new Uint8Array(w*h*4)
 for(let y=0;y<h;y++){
  const t=y/(h-1),fade=(1-t)**3.6
  const mach=(.79+.21*Math.sin(t*84+1)**2)
  const flare=Math.exp(-9*t)
  for(let x=0;x<w;x++){
   const k=(y*w+x)*4
   data[k]=54+199*flare
   data[k+1]=119+133*flare
   data[k+2]=232+21*flare
   data[k+3]=255*fade*mach
  }
 }
 const map=new T.DataTexture(data,w,h)
 map.colorSpace=T.SRGBColorSpace;map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true
 return map
}

function plumeMesh(count:number,material:T.Material){
 // Sculpt the shear layer into shock cells. UV v measures distance from the lip.
 const profile=[
  [.81,0],[.85,.029],[.93,.061],[.95,.088],[.89,.114],[.71,.145],[.59,.182],
  [.68,.226],[.76,.268],[.72,.314],[.55,.364],[.42,.415],[.45,.476],[.5,.543],
  [.38,.625],[.31,.731],[.26,.824],[.16,.923],[.025,1],
 ].map(([x,y])=>new T.Vector2(x,y))
 const geometry=new T.LatheGeometry(profile,24)
 const uv=geometry.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setY(i,geometry.attributes.position.getY(i))
 geometry.rotateX(Math.PI*.5)
 const mesh=new T.InstancedMesh(geometry,material,count)
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 for(let i=0;i<count;i++)mesh.setColorAt(i,new T.Color(0xffffff))
 mesh.instanceColor?.setUsage(T.DynamicDrawUsage)
 mesh.frustumCulled=false;mesh.visible=false;mesh.count=0
 return mesh
}

function nozzle(engine:Engine,plates:SurfaceBatch,metal:SurfaceBatch,cores:Parts,material:T.Material,dormant:T.Material){
 const {center:[x,y,z],radius:r}=engine
 const outer=shell([
  [z-3.23,x*.78,y+.019,r*.76,r*.66],
  [z-2.89,x*.87,y,r*1.04,r*.94],
  [z-2.31,x,y-.029,r*1.24,r*1.16],
  [z-1.42,x,y-.022,r*1.18,r*1.12],
  [z-.75,x,y,r*1.068,r*1.034],
  [z-.33,x,y,r*1.03,r*1.03],
 ],.71)
 fullShell(plates,outer,z-3.23,z-.33,0x6d8184,42,38)
 for(let j=0;j<10;j++){
  const a=j*TAU/10+.019,b=(j+1)*TAU/10-.019
  plate(plates,outer,a,b,z-2.81,z-1.07,.014,j%3===0?0xa9b8b7:0x9aa8a6,.20,6,13)
  plate(plates,outer,a,b,z-1.04,z-.56,.014,j%3===1?0x7d969c:0x5e747c,.14,6,8)
  const l=mix(a,b,.2),h=mix(a,b,.8)
  for(let n=0;n<6;n++){
   const w=z-1.62+n*.068
   metal.rod(outer(l,w,.027),outer(h,w,.027),.023,.014,0x33444d)
  }
  metal.rod(outer(a,z-2.74,.026),outer(a,z-2.56,.026),.019,.026,0x525b59)
  metal.rod(outer(b,z-1.03,.026),outer(b,z-.89,.026),.024,.018,0xa18c6f)
 }
 const radial=(a:number,radius:number,d:number):P=>[x+radius*Math.cos(a),y+radius*Math.sin(a),z+d]
 const ring=(r0:number,r1:number,d0:number,d1:number,tint:number)=>
  metal.surface((u,w)=>radial(u*TAU,mix(r0,r1,w),mix(d0,d1,w)),68,2,tint)
 // Oxidized titanium around the mouth and ceramic insulation deeper in the bore.
 ring(r*1.032,r*1.067,-.71,-.54,0x485059)
 ring(r*1.067,r*1.051,-.54,-.38,0x75615a)
 ring(r*1.051,r*1.069,-.38,-.264,0x68576b)
 ring(r*1.069,r*1.055,-.264,-.119,0x6f8591)
 ring(r*1.055,r,-.119,-.017,0x92908a)
 ring(r,r*.935,-.017,0,0x586068)
 ring(r*.935,r*.847,0,-.013,0x2d3d44)
 const thermal=[0x4b4349,0x4f535d,0x5c4d48,0x52434b,0x46525c,0x64605a]
 for(let i=0;i<36;i++){
  const a=i/36*TAU,b=(i+1)/36*TAU
  metal.surface((u,w)=>radial(mix(a,b,u),mix(r*.847,r*.548,w),mix(-.013,-.471,w)),
   3,5,thermal[(i*5+Math.floor(i/5))%thermal.length])
  metal.rod(radial(a,r*.846,-.019),radial(a,r*.567,-.462),.015,.013,i%3===0?0x8c7160:0x6b6669)
  if(i%3===0){
   metal.rod(radial(a,r*1.077,-.388),radial(a,r*1.070,-.124),.047,.031,0x35444c)
   metal.rod(radial(a,r*.587,-.53),radial(a,r*.302,-.571),.028,.029,0x778481)
  }
 }
 ring(r*.548,r*.52,-.471,-.582,0x212632)
 cores.tube([x,y,z-.607],[x,y,z-.6],r*.526,dormant,48)
 cores.rim([x,y,z-.547],r*.351,r*.035,material,undefined,44)
 cores.tube([x,y,z-.591],[x,y,z-.578],r*.221,material,32)
 for(let i=0;i<12;i++){
  const a=i*TAU/12
  cores.tube(radial(a,r*.388,-.561),radial(a,r*.473,-.545),.008,material,6,.007)
 }
}

function intake(p:Parts,metal:SurfaceBatch,x:number,y:number,z:number,width:number,height:number){
 const corners=(depth:number,r:number):P[]=>[
  [-.73,-1],[.73,-1],[1,-.38],[.88,.74],[.51,1],[-.51,1],[-.88,.74],[-1,-.38],
 ].map(([u,w])=>[x+u*width*r,y+w*height*r,z+depth])
 const front=corners(0,1),throat=corners(.075,.80),bore=corners(.53,.69),aft=corners(.78,.28)
 const surround=corners(.66,1.31)
 for(let i=0;i<front.length;i++){
  const j=(i+1)%front.length
  metal.cap([front[i],front[j],surround[j],surround[i]],i%2===0?0x576a73:0x788b91)
  metal.cap([front[i],throat[i],throat[j],front[j]],0x818e8e)
  metal.cap([throat[i],bore[i],bore[j],throat[j]],i===0?0x46595f:0x2b3c44)
  metal.cap([bore[i],aft[i],aft[j],bore[j]],0x172b32)
 }
 metal.cap(aft.slice().reverse(),0x172126)
 for(let i=-2;i<=2;i++){
  const u=x+i*width*.244
  p.box([.023,height*.99,.254],[u,y-.007,z+.277],scoopVane,.006,[0,i*.029,0])
 }
}
const scoopVane=standard(0x46565a,.51,.5)

function thruster(p:Parts,origin:T.Vector3,out:T.Vector3,jet:Jet[]){
 const steel=jetSteel,dark=jetDark
 const a=origin.clone().addScaledVector(out,-.092),b=origin.clone().addScaledVector(out,-.034)
 p.tube(a.toArray(),b.toArray(),.085,steel,12,.076)
 p.tube(b.toArray(),origin.toArray(),.076,steel,14,.059,true)
 p.tube(a.clone().addScaledVector(out,.026).toArray(),b.clone().addScaledVector(out,.008).toArray(),.05,dark,14)
 jet.push({origin,out,align:new T.Quaternion().setFromUnitVectors(zAxis,out),
  torque:new T.Vector3().crossVectors(out,origin).multiply(v(.34,.34,.61))})
}
const jetSteel=standard(0x5a6e71,.53,.42)
const jetDark=standard(0x192a34,.32,.61)

export class ViperDrive{
 private readonly main:T.InstancedMesh
 private readonly rcs:T.InstancedMesh
 private readonly ports:Jet[]=[]
 private readonly matrix=new T.Matrix4()
 private readonly scale=new T.Vector3()
 private readonly tint=new T.Color()
 private readonly direction=new T.Vector3()
 private readonly align=new T.Quaternion()
 private readonly zero=new T.Vector3()
 private readonly sources=engines.map(e=>new T.Vector3().fromArray(e.center))
 private readonly cores=engines.map(()=>color(0x24435a))
 constructor(group:T.Group){
  const plates=new SurfaceBatch(),metal=new SurfaceBatch(),hardware=new Parts()
  const shellFinish=standard(0xffffff,.41,.47,{vertexColors:true})
  const dormant=standard(0x17222a,.36,.78)
  engines.forEach((engine,i)=>nozzle(engine,plates,metal,hardware,this.cores[i],dormant))
  intake(hardware,metal,0,-.502,-1.59,.302,.193)
  for(const s of sides){
   intake(hardware,metal,s*.79,-.439,-.59,.263,.184)
   thruster(hardware,v(s*.60,.034,-3.41),v(s*.94,.34,0),this.ports)
   thruster(hardware,v(s*.53,-.236,-2.36),v(s*.39,-.92,0),this.ports)
   thruster(hardware,v(s*.67,.248,-1.98),v(s*.19,.98,0),this.ports)
   thruster(hardware,v(s*1.32,-.238,2.77),v(s,.03,0).normalize(),this.ports)
   thruster(hardware,v(s*1.13,.436,2.50),v(s*.25,.97,0),this.ports)
   thruster(hardware,v(s*1.24,-.63,2.75),v(s*.22,-.976,0),this.ports)
   thruster(hardware,v(s*1.34,-.245,1.48),v(0,0,-1),this.ports)
   thruster(hardware,v(s*1.50,-.262,3.83),v(0,0,1),this.ports)
  }
  group.add(plates.mesh(shellFinish,'Three armored nacelles'),metal.mesh(alloy,'Recessed intakes and heat-stained nozzle walls'))
  hardware.finish(group)
  const flare=new T.MeshBasicMaterial({
   map:plumeTexture(),color:0xffffff,toneMapped:false,transparent:true,opacity:.73,
   depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
  })
  flare.forceSinglePass=true
  this.main=plumeMesh(engines.length*2,flare)
  this.main.name='Three main-engine shock plumes'
  this.rcs=plumeMesh(this.ports.length,flare)
  this.rcs.name='Viper reaction-control plumes'
  group.add(this.main,this.rcs)
 }
 update(f:Flight){
  const {s,clock}=f
  const burn=s.destroyed?0:clamp(s.burn)
  const axes=f.axes??this.zero
  this.direction.set(axes.y*.074*burn,axes.x*.074*burn,1).normalize()
  this.align.setFromUnitVectors(zAxis,this.direction)
  this.main.visible=burn>.008
  this.main.count=this.main.visible?engines.length*2:0
  engines.forEach(({radius,phase},i)=>{
   const pulse=1+.046*Math.sin(clock*65+phase)+.022*Math.sin(clock*114-phase)
   const flow=Math.sqrt(burn)*pulse
   this.cores[i].color.set(0x29495d).lerp(this.tint.set(0xaeecff),Math.min(1,flow*1.34))
   if(!this.main.visible)return
   const warmth=clamp(s.driveHeat)
   this.main.setMatrixAt(i*2,this.matrix.compose(this.sources[i],this.align,
    this.scale.set(radius*(.79+.17*burn),radius*(.79+.17*burn),(.76+flow*4.68)*(i===2?.86:1))))
   this.main.setColorAt(i*2,this.tint.setRGB(.63+warmth*.27,.79+burn*.2,1.25).multiplyScalar(.62+burn*.57))
   this.main.setMatrixAt(i*2+1,this.matrix.compose(this.sources[i],this.align,
    this.scale.set(radius*.52,radius*.52,(.46+flow*2.35)*(i===2?.86:1))))
   this.main.setColorAt(i*2+1,this.tint.setRGB(1.38,1.52,1.82).multiplyScalar(.7+burn*.61))
  })
  if(this.main.visible){
   this.main.instanceMatrix.needsUpdate=true
   this.main.instanceColor!.needsUpdate=true
  }
  this.rcs.visible=false;this.rcs.count=0
  if(!s.prop||s.destroyed||s.onGround)return
  const translation=f.translationDemand??this.zero,rotation=f.jetDemand??this.zero
  let count=0
  for(const {origin,out,torque,align} of this.ports){
   const power=clamp(-out.dot(translation)+(out.z===0?torque.dot(rotation):0))
   if(power<.043)continue
   const flow=Math.sqrt(power),pulse=1+.082*Math.sin(clock*80+origin.z*53)
   const radius=.058+.026*power
   this.rcs.setMatrixAt(count,this.matrix.compose(origin,align,this.scale.set(radius,radius,(.24+flow*1.02)*pulse)))
   this.rcs.setColorAt(count++,this.tint.setRGB(.84,1.03,1.38).multiplyScalar(.48+power*.77))
  }
  this.rcs.count=count;this.rcs.visible=count>0
  if(count){
   this.rcs.instanceMatrix.needsUpdate=true
   this.rcs.instanceColor!.needsUpdate=true
  }
 }
}

const hydraulics=standard(0x7a898b,.69,.34)
const axle=standard(0x33454e,.57,.45)
const rubber=standard(0x19232b,.12,.88)
const doorSkin=standard(0x536973,.33,.51)

export class ViperUndercarriage{
 private mounts:{arm:T.Group,doors:T.Group[],direction:number}[]=[]
 constructor(parent:T.Group){
  for(const s of [-1,0,1]){
   const nose=s===0,hip:P=[s*.91,nose?-.39:-.53,nose?-3.01:2.61]
   const mount=new T.Group();mount.name=nose?'Nose gear bay':s===1?'Starboard gear bay':'Port gear bay'
   mount.position.set(...hip);parent.add(mount)
   const socket=new Parts(),bay=nose?.36:.46,d=nose?.93:.83
   socket.box([bay+.035,.075,d+.06],[0,.055,0],rubber,.019)
   socket.box([bay+.103,.043,.112],[0,.02,-d*.48],axle,.012)
   socket.box([bay+.103,.043,.112],[0,.02,d*.48],axle,.012)
   socket.finish(mount)
   const arm=new T.Group(),doors:T.Group[]=[]
   mount.add(arm)
   const p=new Parts(),reach=1.6+hip[1],tread=nose?.155:.187
   p.tube([0,.058,0],[0,-reach*.61,.016],nose?.061:.082,axle,12,.073)
   p.tube([0,-reach*.43,.011],[0,-reach+tread,.024],.046,hydraulics,12,.039)
   p.tube([-.118,-.015,.238],[0,-reach*.61,.027],.037,hydraulics,10,.029)
   p.tube([0,-.085,-.216],[0,-reach*.53,.012],.043,axle,10,.028)
   p.box([nose?.157:.241,.117,.114],[0,-reach+tread,.022],axle,.025)
   for(const side of sides){
    const x=side*(nose?.059:.099)
    p.tube([x-.039,-reach+tread,0],[x+.039,-reach+tread,0],tread,rubber,28)
    p.tube([x-.043,-reach+tread,0],[x+.043,-reach+tread,0],tread*.62,axle,22)
    p.tube([x-.052,-reach+tread,0],[x+.052,-reach+tread,0],tread*.28,hydraulics,14)
   }
   for(let j=0;j<4;j++)p.rim([0,-reach*(.42+.057*j),.012],.075,.006,axle,[-Math.PI/2,0,0],12)
   p.finish(arm)
   for(const side of sides){
    const door=new T.Group(),part=new Parts()
    door.position.x=side*bay*.5
    part.box([bay*.478,.055,d],[-side*bay*.244,-.022,0],doorSkin,.024)
    part.box([bay*.354,.025,d*.74],[-side*bay*.255,.014,0],axle,.008)
    part.finish(door);mount.add(door);doors.push(door)
   }
   this.mounts.push({arm,doors,direction:nose?-1:1})
  }
  this.update(0)
 }
 update(value:number){
  const door=smooth(value,0,.39),leg=smooth(value,.125,.96)
  for(const {arm,doors,direction} of this.mounts){
   arm.visible=leg>.015
   arm.rotation.x=direction*mix(1.51,0,leg)
   arm.scale.y=mix(.47,1,leg)
   doors.forEach((leaf,i)=>leaf.rotation.z=(i===0?1:-1)*door*1.34)
  }
 }
}
