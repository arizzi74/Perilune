import * as T from 'three'
import {G0,Q,smooth,v} from '../../sim/math'
import {swallowMotion,type SandHunt} from '../../imperium/hunt'
import {stalk} from '../../imperium/worm-path'
import type {PortFlight} from '../../imperium/approach'
import {DuneCollapse} from './worm-crater'
import {WormBody,type Ground} from './worm-body'
import {sandBed,SandFountain} from './worm-sand'

const Y=v(0,1)
type Lighting={key:T.DirectionalLight,fill:T.DirectionalLight,ambient:T.HemisphereLight,scene:T.Scene}

// The same ship that flew here shares a depth buffer with the teeth,
// the sand, and the throat. Keep the primary terrain's uninterrupted
// surface behind that layer in both WebGPU and WebGL.
export class HuntView{
 readonly scene=new T.Scene()
 readonly stage=new T.Group()
 readonly key=new T.DirectionalLight()
 readonly fill=new T.DirectionalLight()
 readonly sky=new T.HemisphereLight()
 readonly body:WormBody
 readonly fountain=new SandFountain(true)
 readonly crater:DuneCollapse
 readonly floor:Ground
 readonly reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 private hull?:T.Group
 private materializedAt=-1
 private priorFrame=false
 private centre=v()
 private twist=new Q()
 constructor(readonly p:PortFlight,readonly hunt:SandHunt,readonly base:number,low:boolean){
  const d=hunt.diameter,s=Math.sin(hunt.bearing),c=Math.cos(hunt.bearing)
  const origin=p.p.y-base
  this.twist.setFromAxisAngle(Y,hunt.bearing)
  this.floor=sandBed((x,z)=>p.ground(p.p.x+c*x+s*z,p.p.z+c*z-s*x)-origin-(x*x+z*z)/(2*p.r),9)
  this.body=new WormBody(d,419953,low)
  this.crater=new DuneCollapse(d,this.floor)
  this.stage.add(this.crater.group,this.body.group,this.fountain.group)
  this.scene.add(this.key,this.fill,this.sky,this.stage)
 }
 capture(source:Lighting,camera:T.PerspectiveCamera,hull:T.Group,low:boolean,fog:T.FogExp2|null){
  const {p,hunt,base,stage,body,scene,fill,key,sky}=this
  const t=hunt.age,d=hunt.diameter,b=stalk(t,d)
  const {lurch,sink,closing}=swallowMotion(t)
  const reduced=!!this.reduced?.matches
  const frame=stage.quaternion.copy(p.horizon).multiply(this.twist),inv=frame.clone().invert()
  stage.position.set(0,-base,0).applyQuaternion(frame)
  const eye=camera.position.clone().sub(stage.position).applyQuaternion(inv)
  key.position.copy(source.key.position).sub(source.key.target.position).normalize()
  key.color.copy(source.key.color);key.intensity=source.key.intensity
  fill.position.copy(source.fill.position)
  fill.color.copy(source.fill.color);fill.intensity=source.fill.intensity
  sky.position.copy(source.ambient.position)
  sky.color.copy(source.ambient.color);sky.groundColor.copy(source.ambient.groundColor)
  sky.intensity=source.ambient.intensity
  scene.environment=source.scene.environment
  scene.environmentIntensity=source.scene.environmentIntensity
  if(!scene.fog)scene.fog=new T.FogExp2(0xfacb9a,.00036)
  const haze=scene.fog as T.FogExp2
  if(fog)haze.color.copy(fog.color)
  haze.density=fog?Math.min(.00076,fog.density):.00033
  const sun=key.position.clone().applyQuaternion(inv)
  const day=smooth(sun.y,-.13,.14)
  // Sunlight bouncing off sand gives the underside definition against
  // a backlit dune. As the animal closes in the sand blocks this fill.
  const flash=smooth(t,18.1,19.77)*(1-smooth(t,21.3,22.5))
  fill.color.lerp(new T.Color(0xffdbac),.32+.42*flash)
  fill.position.copy(camera.position).normalize().addScaledVector(Y.clone().applyQuaternion(p.horizon),.17)
  fill.intensity+=day*(.59+1.07*flash)
  sky.intensity+=day*.15
  if(t!==this.materializedAt||this.priorFrame!==low){
   body.draw(b,t,this.floor,t<12.6&&low)
   this.crater.update(t,body.points,sun)
   this.materializedAt=t;this.priorFrame=low
  }
  this.fountain.draw(body,b,t,eye,low,day,p.world.gravity*G0,this.floor,reduced)
  this.hull=hull
  scene.add(hull)
  hull.visible=!hunt.consumed
  if(hull.visible&&t>17){
   const depth=smooth(t,18.95,22.26)
   this.centre.set(.044*d*depth,(-.018*lurch-sink)*d,.042*d*depth)
   const kick=reduced?0:smooth(t,17.4,19.36)*(1-depth)
   this.centre.y+=d*kick*(.005*Math.sin(t*21)+.009*Math.sin(t*9.2))
   hull.position.copy(this.centre).applyQuaternion(frame)
   const throwHull=new Q().setFromEuler(new T.Euler(-.58*depth+.072*kick*Math.sin(t*10),-.39*depth,.97*depth+.06*kick*Math.sin(16*t)))
   hull.quaternion.premultiply(frame.clone().multiply(throwHull).multiply(inv))
   // The receding hull is quickly shaded by the rising walls.
   const obscured=smooth(sink+b.height/d,.32,1.56)
   key.intensity*=1-.22*obscured;sky.intensity*=1-.22*obscured+.13*closing
  }
  return {scene,camera}
 }
 release(group:T.Group){
  if(this.hull){
   group.add(this.hull)
   this.hull=undefined
  }
 }
 dispose(){
  this.fountain.dispose();this.crater.dispose();this.body.dispose()
  this.scene.clear();this.scene.environment=null
 }
}
