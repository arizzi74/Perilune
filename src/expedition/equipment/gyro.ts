import {Euler} from 'three'
import {Q,RAD,v,clamp} from '../../sim/math'
import type {PerspectiveCamera} from 'three'

const correction=new Q().setFromAxisAngle(v(1,0,0),-Math.PI/2)
const normal=v(0,0,1)
// W3C device orientation uses intrinsic Z–X′–Y″. Convert to the game's
// Y-up camera axes and remove the orientation at the time of recentering.
export function attitude(alpha:number,beta:number,gamma:number,screen:number){
 return new Q().setFromEuler(new Euler(beta*RAD,alpha*RAD,-gamma*RAD,'YXZ')).multiply(correction)
  .multiply(new Q().setFromAxisAngle(normal,-screen*RAD)).normalize()
}
export class Gyro{
 enabled=false
 private base?:Q
 private offset=new Q()
 private pose=new Q()
 private serial=0
 private angle=0
 private signal=false
 private asking=false
 get available(){return typeof globalThis.DeviceOrientationEvent!=='undefined'}
 get received(){return this.signal}
 constructor(private notice:(s:string)=>void){}
 private listen=(e:DeviceOrientationEvent)=>{
  if(e.beta===null||e.gamma===null||![e.alpha??0,e.beta,e.gamma].every(Number.isFinite))return
  const screenAngle=screen.orientation?.angle??Number(window.orientation??0)
  if(screenAngle!==this.angle){this.angle=screenAngle;this.recenter()}
  const reading=attitude(e.alpha??0,e.beta,e.gamma,this.angle)
  this.signal=true
  this.base??=reading.clone().invert()
  this.offset.copy(this.base).multiply(reading)
 }
 recenter(){this.base=undefined;this.pose.identity();this.offset.identity()}
 stop(){
  this.serial++;this.enabled=false;this.asking=false;this.signal=false;this.recenter()
  window.removeEventListener('deviceorientation',this.listen)
 }
 async toggle(){
  if(this.enabled||this.asking){this.stop();return}
  if(!this.available){this.notice('No motion sensor API here. Drag to look around.');return}
  const serial=++this.serial
  this.asking=true
  try{
   const sensor=DeviceOrientationEvent as typeof DeviceOrientationEvent&{requestPermission?:()=>Promise<string>}
   if(sensor.requestPermission&&await sensor.requestPermission()!=='granted')throw Error('Permission denied')
   if(this.serial!==serial)return
   this.recenter()
   this.enabled=true;this.signal=false
   window.addEventListener('deviceorientation',this.listen)
   window.setTimeout(()=>{
    if(serial===this.serial&&!this.signal){this.stop();this.notice('No motion data. Check your browser’s sensor settings.')}
   },4200)
  }catch{this.notice('Motion permission was denied. You can still drag to look around.')}
  finally{this.asking=false}
 }
 frame(camera:PerspectiveCamera,dt:number){
  if(!this.enabled||!this.signal)return
  this.pose.slerp(this.offset,1-Math.exp(-clamp(dt,.001,.1)*28))
  camera.quaternion.multiply(this.pose);camera.updateMatrixWorld()
 }
}
