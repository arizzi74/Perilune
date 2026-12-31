import {v,type V} from '../../sim/math'
import {components,inAxes,type Traverse} from '../surface/traverse'

// A pin is fixed to a direction in body coordinates. The landing site,
// star date and position of the moving detail mesh are free to change.
export class Waypoint {
 private readonly pins=new Map<string,V>()
 private key(frame:Traverse){return 'perilune.trail.1.'+frame.body.id}
 save(frame:Traverse,p:V){
  const key=this.key(frame),pin=inAxes(frame.direction(p),frame.home).normalize()
  this.pins.set(key,pin)
  try{localStorage.setItem(key,JSON.stringify(pin.toArray()))}catch{/* Session pin on private browsers. */}
 }
 read(frame:Traverse){
  const key=this.key(frame)
  const cached=this.pins.get(key)
  if(cached)return cached
  try{
   const raw=JSON.parse(localStorage.getItem(key)??'null')
   if(Array.isArray(raw)&&raw.length===3&&raw.every(Number.isFinite)){
    const pin=v().fromArray(raw)
    if(Math.abs(pin.lengthSq()-1)<1e-5){this.pins.set(key,pin);return pin}
   }
  }catch{/* Unavailable or unreadable local storage. */}
 }
 location(frame:Traverse,player:V,height:(x:number,z:number)=>number){
  const pin=this.read(frame)
  if(!pin)return
  const radial=components(pin,frame.home)
  const p=frame.project(radial)
  const n=radial.applyQuaternion(frame.inverse)
  if(n.y>.9&&p.length()<(frame.away?225:frame.window.radius+Math.abs(frame.window.x)+50)){
   // Intersect nearby markers with the actual triangles at the destination.
   // Farther out the projected point indicates the great-circle bearing.
   let y=player.y
   for(let i=0;i<3;i++){
    const scale=(frame.base+y)/n.y
    p.set(n.x*scale,y,n.z*scale)
    y=height(p.x,p.z)+1.4
   }
   p.y=y
  }else p.y=player.y
  return p
 }
}
