import {Euler,Quaternion,Vector3} from 'three'
import {clamp} from '../../sim/math'

// The dimensions in these diagrams are deliberately relative. One unit
// spans the length of a crossing. Four transverse units fit in that length.
// In these display axes +Z points into the picture and +Y is up.
export const helmKeys=new Set([
 'KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE',
 'KeyI','KeyJ','KeyK','KeyL','Space','ShiftLeft','ShiftRight','ControlLeft','ControlRight',
 'BracketLeft','BracketRight'
])
export const maxSpeed=.164
export type PadAxes={yaw:number,pitch:number,roll:number,across:number,vertical:number,power:number,boost:boolean}
const empty:PadAxes={yaw:0,pitch:0,roll:0,across:0,vertical:0,power:0,boost:false}
export function gamepadInput(pad?:Pick<Gamepad,'axes'|'buttons'>):PadAxes{
 if(!pad)return empty
 const axis=(v:number)=>Math.sign(v)*clamp((Math.abs(v)-.16)/.84)
 const key=(n:number)=>pad.buttons[n]?.value??0
 return {yaw:axis(pad.axes[0]??0),pitch:-axis(pad.axes[1]??0),roll:key(4)-key(5),
  across:axis(pad.axes[2]??0),vertical:-axis(pad.axes[3]??0),power:key(7)-key(6),boost:key(0)>.7}
}

export class Helm{
 readonly q=new Quaternion()
 readonly omega=new Vector3()
 readonly velocity=new Vector3()
 readonly keys=new Set<string>()
 private spin=new Quaternion()
 private stepAngles=new Euler(0,0,0,'YXZ')
 private acceleration=new Vector3()
 private target=new Vector3()
 x=0;y=0;w=0
 stickX=0;stickY=0
 throttle=0
 thrust=0
 boost=false
 get speed(){return this.velocity.length()/maxSpeed}
 get heading(){return this.target.set(0,0,1).applyQuaternion(this.q)}
 get yaw(){const n=this.heading;return Math.atan2(n.x,n.z)}
 get pitch(){return Math.asin(clamp(this.heading.y,-1,1))}
 get atEdge(){return Math.abs(this.x)>.999||Math.abs(this.y)>.999}
 release(){
  this.keys.clear();this.stickX=this.stickY=0
  this.boost=false
 }
 cut(){
  this.release()
  this.thrust=this.throttle=0
  this.velocity.setScalar(0)
  this.omega.setScalar(0)
 }
 center(yaw=0,pitch=0){
  this.cut();this.x=this.y=this.w=0;this.q.identity()
  this.rotate(yaw,pitch)
 }
 // A shared view describes composition only. No link may start moving
 // the vehicle or inject a non-unit rotation into the ray transform.
 pose(){
  return [this.x,this.y,...this.q.toArray(),this.w].map(n=>n.toFixed(7)).join(',')
 }
 restorePose(text:string|null){
  if(!text||text.length>160)return false
  const parts=text.split(',')
  if((parts.length!==6&&parts.length!==7)||parts.some(s=>!s.trim()))return false
  const [x,y,a,b,c,d,w=0]=parts.map(Number)
  if(!(Math.abs(x)<=1&&Math.abs(y)<=1&&Math.abs(w)<=1&&Math.abs(Math.hypot(a,b,c,d)-1)<.001))return false
  this.cut();this.x=x;this.y=y;this.w=w;this.q.set(a,b,c,d).normalize()
  return true
 }
 rotate(yaw:number,pitch:number,roll=0){
  this.stepAngles.set(-pitch,yaw,roll)
  this.q.multiply(this.spin.setFromEuler(this.stepAngles)).normalize()
 }
 // Treat the movement of two fingertips as one precise translation
 // in the plane of the camera. Pinching about a fixed centre cancels.
 slide(dx:number,dy:number,u:number){
  const delta=this.target.set(dx,dy,0).applyQuaternion(this.q)
  this.x=clamp(this.x+delta.x,-1,1)
  this.y=clamp(this.y+delta.y,-1,1)
  return clamp(u+delta.z*.25)
 }
 // The sign of this component tells the display when the far end
 // of the route is behind the pilot, even when we're rolling inverted.
 course(u:number,reverse=false){
  return this.target.set(-this.x*.25,-this.y*.25,(reverse?-.0001:1.0001)-u)
   .normalize().applyQuaternion(this.spin.copy(this.q).invert())
 }
 drive(dt:number,u:number,pad:PadAxes=empty){
  const down=(...keys:string[])=>+keys.some(k=>this.keys.has(k))
  const yaw=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')+this.stickX+pad.yaw
  const pitch=down('KeyS','ArrowDown')-down('KeyW','ArrowUp')+this.stickY+pad.pitch
  const roll=down('KeyQ')-down('KeyE')+pad.roll
  const power=down('ShiftLeft','ShiftRight')-down('ControlLeft','ControlRight')+pad.power
  const across=down('KeyL')-down('KeyJ')+pad.across
  const vertical=down('KeyI')-down('KeyK')+pad.vertical
  this.w=clamp(this.w+dt*.74*(down('BracketRight')-down('BracketLeft')),-1,1)
  this.boost=!!down('Space')||pad.boost
  const steps=Math.max(1,Math.ceil(dt*120)),h=dt/steps
  const a=1-Math.exp(-h*10),b=1-Math.exp(-h*6.7)
  const turn=this.target.set(clamp(yaw,-1,1)*1.44,clamp(pitch,-1,1)*1.28,clamp(roll,-1,1)*2.1)
  for(let i=0;i<steps;i++){
   this.throttle=clamp(this.throttle+power*.78*h,-1,1)
   this.thrust=this.boost?1:this.throttle
   this.omega.lerp(turn,a)
   this.rotate(this.omega.x*h,this.omega.y*h,this.omega.z*h)
   const request=this.acceleration.set(.65*across,.65*vertical,this.thrust)
    .clampLength(0,1).multiplyScalar(maxSpeed).applyQuaternion(this.q)
   this.velocity.lerp(request,b)
   if(this.velocity.lengthSq()<1e-11)this.velocity.setScalar(0)
   this.x=clamp(this.x+this.velocity.x*h*4,-1,1)
   this.y=clamp(this.y+this.velocity.y*h*4,-1,1)
   if(Math.abs(this.x)===1)this.velocity.x=0
   if(Math.abs(this.y)===1)this.velocity.y=0
   u=clamp(u+this.velocity.z*h)
  }
  return u
 }
}
