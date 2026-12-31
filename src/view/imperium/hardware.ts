import * as T from 'three'
import {clamp,smooth,TAU,v} from '../../sim/math'
import {type DuneVehicle,vehicles} from '../../sim/vehicles'
import {liftPorts} from '../../sim/imperial-hulls'
import {Yard,type Finish} from './metal'
import type {P} from '../model'

const downAxis=v(0,-1)
type Strut={piston:T.Group,skid:T.Group,folded:T.Vector3,extended:T.Vector3}
export class LandingGear {
 private moving=new T.Group()
 private struts:Strut[]=[]
 private joint:number
 private stroke=v()
 constructor(id:DuneVehicle,root:T.Group,p:Yard,m:Finish){
  const cargo=id==='lighter',kite=id==='ornithopter'
  const [x,y,z,reach,r]=cargo?[29,6.42,22,4.7,1.52]:kite?[1.24,.58,2.1,1.24,.229]:[8.3,1.41,5.91,2.5,.67]
  const foot=vehicles[id].gearHeight
  this.joint=1.89*r
  // The foot remains parallel to the keel. Only the damper changes
  // length as the outrigger pivots about the fixed trunnion.
  const pad=new Yard(12),skid=new T.Group()
  pad.tube([0,2.6*r,0],[0,r,0],.96*r,m.flank,12,.81*r)
  pad.tube([0,this.joint,-1.42*r],[0,this.joint,1.42*r],.53*r,m.brass,12)
  pad.tube([0,1.29*r,0],[0,.49*r,0],1.03*r,m.iron,12,1.42*r)
  pad.box([2.6*r,.63*r,5.9*r],[0,.315*r,0],m.dark,.15*r)
  pad.box([2.35*r,.42*r,5.35*r],[0,.654*r,0],m.flank,.12*r)
  for(const sign of [-1,1])pad.box([2.41*r,.177*r,.68*r],[0,.845*r,sign*2.17*r],m.edge)
  pad.finish(skid)
  const rods=new Yard(12),piston=new T.Group()
  rods.tube([0,0,0],[0,-.988,0],.82*r,m.edge,12,.65*r)
  for(const t of [-1,1]){
   rods.tube([0,-.021,t*r*1.16],[0,-1.016,t*r*1.03],.35*r,m.dark,10)
   rods.tube([0,-.053,t*r*1.22],[0,-.563,t*r*1.09],.41*r,m.iron,12,.39*r)
  }
  rods.finish(piston)
  for(const s of [-1,1])for(const aft of cargo?[-1,0,1]:[-1,1]){
   const u=s*x,a=aft*z
   p.tube([u,-y+2*r,a],[u,-y-2.22*r,a],1.28*r,m.iron,12,1.06*r)
   p.tube([u,-y-r*1.1,a],[u,-y-r*2.35,a],1.18*r,m.ash,12,.98*r)
   p.tube([u,-y-2.15*r,a],[u,-y-2.48*r,a],1.01*r,m.brass,12)
   const leg={skid:skid.clone(),piston:piston.clone(),folded:v(u,-y-2.11*r,a),extended:v(u+reach*s,-foot,a+aft*reach*.81)}
   leg.piston.position.set(u,-y,a)
   this.moving.add(leg.skid,leg.piston)
   this.struts.push(leg)
  }
  this.moving.name='Hydraulic outriggers'
  this.moving.visible=false
  root.add(this.moving)
 }
 update(deployment:number){
  this.moving.visible=deployment>.004
  if(!this.moving.visible)return
  for(const {skid,piston,folded,extended} of this.struts){
   skid.position.lerpVectors(folded,extended,smooth(deployment))
   const stroke=this.stroke.subVectors(skid.position,piston.position)
   stroke.y+=this.joint
   piston.scale.y=stroke.length()
   piston.quaternion.setFromUnitVectors(downAxis,stroke.normalize())
  }
 }
}

type Bell={x:number,y:number,z:number,r:number}
const ventral:[number,number,number]=[Math.PI*.5,0,0]
const axis:[number,number,number]=[0,0,0]

// A fluted iris, an inset luminous throat and a tapered additive jet. The
// exit plane is also the origin of the ground dust and spray simulation.
class Manifold{
 private jet=new T.Group()
 private nozzle=new T.MeshBasicMaterial({toneMapped:false})
 private vapour:T.MeshBasicMaterial
 private hot:T.Color
 constructor(root:T.Group,p:Yard,m:Finish,ports:Bell[],down:boolean,cold:boolean){
  this.hot=new T.Color(cold?0xc1fffd:0xffe6bc)
  this.vapour=new T.MeshBasicMaterial({color:cold?0x8befef:0xffb468,transparent:true,vertexColors:true,
    depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false})
  this.vapour.forceSinglePass=true
  const plume=new Yard(1)
  for(const {x,y,z,r} of ports){
   const at=(d:number,u=0,w=0):P=>down?[x+r*u,y-d*r,z+r*w]:[x+r*u,y+r*w,z+d*r]
   p.tube(at(-1.78),at(-.218),1.2*r,m.ash,24,1.16*r)
   p.tube(at(-.43),at(-.135),1.23*r,m.iron,24,1.17*r)
   p.tube(at(-.16),at(-.045),1.124*r,m.edge,24,1.09*r)
   p.tube(at(-.086),at(-.027),1.055*r,m.black,24)
   p.rim(at(-.032),.93*r,.044*r,m.brass,down?ventral:axis,28)
   for(let j=0;j<20;j++){
    const theta=j*TAU/20
    const a=1.189*Math.cos(theta),b=1.189*Math.sin(theta)
    p.tube(at(-1.21,a,b),at(-.426,a,b),.046*r,j%5?m.dark:m.edge,6)
   }
   p.tube(at(-.046),at(0),.809*r,this.nozzle,24)
   p.rim(at(.002),.627*r,.034*r,m.iron,down?ventral:axis,24)
   p.tube(at(-.03),at(.044),.277*r,m.iron,14,.218*r)
   p.tube(at(.04),at(.062),.175*r,this.nozzle,14)
   for(const diameter of [.78,.39]){
    const length=diameter>.5?1:.49
    const shell=new T.CylinderGeometry(.061*r,diameter*r,length,20,7,true)
    const position=shell.attributes.position,colors:number[]=[]
    for(let i=0;i<position.count;i++){
     const u=position.getY(i)/length+.5,fade=(1-u)**2
     colors.push(fade,fade*(1-.28*u),fade*(1-.5*u))
    }
    shell.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    shell.translate(0,length*.5,0)
    shell.rotateX(down?Math.PI:Math.PI*.5)
    // Keep the variable length independent of the distance from the origin.
    plume.record(shell,this.vapour,down?[x,0,z]:[x,y,0])
   }
  }
  plume.finish(this.jet,false)
  root.add(this.jet)
  const port=ports[0]
  if(down)this.jet.position.y=port.y
  else this.jet.position.z=port.z
  this.jet.name=down?'Suspensor wash':'Sublight exhaust'
 }
 update(power:number,length:number,clock:number,down:boolean){
  const gain=Math.sqrt(clamp(power)),flare=.95+.043*Math.sin(clock*73)+.028*Math.cos(clock*39)
  this.nozzle.color.setHex(0x291e16).lerp(this.hot,clamp(gain*1.91))
  this.jet.visible=gain>.01
  this.jet.scale[down?'y':'z']=Math.max(.001,length*gain*flare)
  this.vapour.opacity=gain*.88*flare
 }
}
export class Drive{
 private lift:Manifold
 private main:Manifold
 private size:number
 constructor(id:DuneVehicle,root:T.Group,p:Yard,m:Finish){
  const cold=id==='ixian'
  const [z,y,r]=cold?[23.98,.12,1.72]:id==='lighter'?[55.9,-1.7,4.13]:[6.39,-.08,.54]
  const positions=cold?[-3,3]:id==='lighter'?[-17,-6,6,17]:[-1.54,1.54]
  this.lift=new Manifold(root,p,m,liftPorts(id),true,cold)
  this.main=new Manifold(root,p,m,positions.map(x=>({x,y,z,r})),false,cold)
  this.size=vehicles[id].length
 }
 update(power:number,gear:number,clock:number){
  this.main.update(power*Math.cos(gear*Math.PI*.5),this.size*.57,clock,false)
  this.lift.update(power*Math.sin(gear*Math.PI*.5),this.size*.14,clock,true)
 }
}
