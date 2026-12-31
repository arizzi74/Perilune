import * as T from 'three'
import {imperiumById} from '../imperium/worlds'
import {halfBore,linerFrame,toBore,type PortId} from '../sim/heighliner'
import {B} from '../sim/world'
import {TAU,v,Q,smooth,type V} from '../sim/math'
import {convoyHull,type ConvoyStyle} from './imperium/convoys'

export function regionalHull(id:PortId):ConvoyStyle|undefined{
 const world=imperiumById.get(id)
 if(!world)return
 if(id==='giedi'||id==='salusa'||world.biome==='volcanic')return 'escort'
 if(id==='ix'||id==='richese'||world.biome==='industrial')return 'works'
 if(world.biome==='desert'||world.biome==='rock')return 'ore'
 return 'transport'
}

// Six long elliptical holding patterns in the rotating orbital frame.
// Each pilot coasts down a lane parallel to the tunnel, brakes far from
// the rim, then follows the outside turn into the return lane. Even in
// the turns the projected radius never drops below the lane's offset.
// [axial position at epoch (m), speed scale (m/s), hull scale]
const lanes=[
 [6540,113,1.08],[-21000,-169,.71],[50200,174,1.21],
 [7670,-137,.93],[-52800,151,1.16],[53900,-123,1.25]
]
const radius=9890,span=64800,bend=2860
const zero=v(),spin=v(0,0,1),flip=new Q().setFromAxisAngle(v(0,1),Math.PI)
const tracks=lanes.map(([z,speed,scale],index)=>[0,1,2].map(escort=>{
 const angle=TAU*index/lanes.length+.107+(escort===1?.108:escort===2?-.078:0)
 const bank=Math.sign(speed)*(angle-Math.PI*.5)+(index%2?.164:-.117)
 return {
  normal:v(Math.cos(angle),Math.sin(angle)),bank:new Q().setFromAxisAngle(spin,bank),
  rate:speed/span,epoch:Math.asin(z/span),offset:radius+escort*2690+(index===5?625:0),
  size:scale*(escort===0?1:escort===1?.389:.266)
 }
}))
// Reuse a single transform when preparing all traffic for a frame.
const pose=()=>({position:v(),velocity:v(),attitude:new Q(),basis:new T.Matrix4(),scale:1})
export function convoyPose(index:number,time:number,escort=0,out=pose()){
 const {normal,bank,rate,epoch,offset,size}=tracks[index][escort]
 const phase=epoch+(time-escort*21)*rate
 const y=Math.sin(phase),x=Math.cos(phase),c=normal.x,s=normal.y
 out.position.set(c*offset-s*bend*x,s*offset+c*bend*x,span*y)
 out.velocity.set(s*bend*y,-c*bend*y,span*x).multiplyScalar(rate)
 out.attitude.setFromRotationMatrix(out.basis.lookAt(zero,out.velocity,normal)).multiply(bank)
 out.scale=size
 return out
}

// The same equatorial disk as heighliner.frag. The decision changes
// inside the opaque ring, so neither city traffic nor a far convoy can
// materialise beside a local world when the pilot looks around the rim.
export function throughAperture(eye:V,ship:V,flipped=false){
 const z=eye.z||(flipped?-.00001:.00001)
 if(z*ship.z>0)return false
 const d=z-ship.z
 const x=z*ship.x-ship.z*eye.x,y=z*ship.y-ship.z*eye.y
 return x*x+y*y<4960*4960*d*d
}

// Passage traffic uses a fixed right-handed frame. The first port's
// planet is at +Z, the second port's is at -Z. A 180° yaw, never a
// reflection, takes the second port into this frame. Relative to the
// rotating liner the direction and range of each world are constant.
function destination(id:PortId,side:number){
 const center=toBore(linerFrame(id,0),zero)
 if(side<0)center.applyQuaternion(flip)
 return {center,radius:B[id].r}
}
const interval=5.28,rate=1360,accel=.35
const ramp=halfBore+1300
const wingDelay=[0,.96,1.16]
const crossing=(row:number,direction:number,wing:number)=>row*interval+
 (direction>0?0:2.86)+wingDelay[wing]+(wing>0&&row%2!==0?.26:0)
const worldUp=v(0,1,0)
const dimensions=[.575,.536,.563,.484]
const stagger=[-.14,.065,.03,.19]
const distanceAt=(age:number)=>age*rate+accel*Math.max(0,age-12)**3
export const trafficReach=1200000
// Even at the edge of the visible station volume this covers the whole
// far clip interval. Rows enter and leave the timetable beyond the fade.
const seconds=190
const rows=Math.ceil(seconds/interval)+1

// Independent timetables on each side of the centre lane. Age is
// measured from passage of the equator. It runs continuously through
// zero, including on a reverse journey or after a simulation seek.
export class PassageLanes{
 private positive
 private negative
 constructor(readonly first:PortId,readonly second:PortId){
  this.positive=destination(first,1)
  this.negative=destination(second,-1)
 }
 sample(direction:number,row:number,wing:number,time:number,planet=true,out=pose()){
  const age=time-crossing(row,direction,wing)
  const elapsed=Math.abs(age)
  const z=distanceAt(elapsed)
  const speed=rate+3*accel*Math.max(0,elapsed-12)**2
  const side=age>0?-direction:direction
  const index=(row%4+4)%4
  const wingSide=wing===0?0:wing===1?1:-1
  const drift=stagger[index]
  const x=direction*(wing?2400+drift*510:2890+drift*280)
  const y=wingSide*1440+direction*(255+drift*860)
  // After the lip the flight opens up to clear the outbound approach
  // vector. The shoulder turns inside the larger orbital holding loops.
  const u=Math.max(0,(z-ramp)/23200)
  const fall=Math.exp(-u*u)
  const fan=1-fall,df=2*u*fall/23200
  const spreadX=direction*(2050+drift*880)
  const spreadY=direction*(planet?1830:-1590)+wingSide*1200
  // Beyond the local traffic the pilots bank towards separate points on
  // the actual planet. A C1 turn keeps the tangent continuous. Through
  // the opposite mouth a second line runs out toward deep space.
  const {center,radius}=side>0?this.positive:this.negative
  const range=Math.abs(center.z)
  const face=planet?1:-1
  const targetX=face*center.x+direction*radius*.449
  const targetY=face*center.y+radius*(wingSide*.174-direction*.211)
  const slopeX=(targetX-x-spreadX)/(range-73200)
  const slopeY=(targetY-y-spreadY)/(range-73200)
  const bend=Math.max(0,z-56200)
  const weight=Math.min(1,bend/34000)
  const turn=bend>34000?bend-17000:weight*.5*bend
  const vz=-direction*speed
  out.position.set(x+spreadX*fan+slopeX*turn,y+spreadY*fan+slopeY*turn,side*z)
  out.velocity.set((spreadX*df+slopeX*weight)*side*vz,(spreadY*df+slopeY*weight)*side*vz,vz)
  out.attitude.setFromRotationMatrix(out.basis.lookAt(zero,out.velocity,worldUp))
  out.attitude.multiply(this.roll.setFromAxisAngle(spin,direction*(drift*.51+.04+wingSide*.095)+side*df*3950))
  out.scale=dimensions[index]*(wing===1?.649:wing===2?.564:1)
  return out
 }
 private roll=new Q()
}

function batch(geometry:T.BufferGeometry,material:T.Material,capacity:number){
 const mesh=new T.InstancedMesh(geometry,material,capacity)
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 mesh.frustumCulled=false
 mesh.count=0
 return mesh
}
function dirty(attr:T.BufferAttribute,n:number){
 attr.clearUpdateRanges()
 attr.addUpdateRange(0,n*attr.itemSize)
 attr.needsUpdate=true
}
// Bound covers both directions, both sheets and all escorts, even when
// the two endpoints share a hull design. Only used ranges are uploaded.
const fleetCapacity=(2*rows+1)*3*2*2+lanes.length*3*2
class Convoy{
 readonly group=new T.Group()
 private hull:T.InstancedMesh
 private lights:T.InstancedMesh
 private wheel?:T.InstancedMesh
 private matrix=new T.Matrix4()
 private motor=new T.Matrix4()
 private shaft=new T.Matrix4()
 private scale=v()
 constructor(style:ConvoyStyle,small:boolean){
  const g=convoyHull(style,small)
  const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.37,roughness:.65,fog:false})
  const lights=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,fog:false})
  this.hull=batch(g.hull,metal,fleetCapacity)
  this.lights=batch(g.lights,lights,fleetCapacity)
  this.group.name=(small?'Imperial silhouettes · ':'Imperial freight · ')+style
  this.group.add(this.hull,this.lights)
  if(g.wheel){
   this.wheel=batch(g.wheel,metal,fleetCapacity*2)
   this.group.add(this.wheel)
  }
 }
 clear(){
  this.hull.count=this.lights.count=0
  if(this.wheel)this.wheel.count=0
 }
 add(p:V,q:Q,size:number,t:number){
  const m=this.matrix.compose(p,q,this.scale.setScalar(size))
  this.hull.setMatrixAt(this.hull.count++,m)
  this.lights.setMatrixAt(this.lights.count++,m)
  if(this.wheel)for(const sign of [-1,1]){
   this.shaft.makeRotationZ(sign*t*.64).setPosition(sign*592,0,-207)
   this.wheel.setMatrixAt(this.wheel.count++,this.motor.multiplyMatrices(m,this.shaft))
  }
 }
 flush(){
  this.group.visible=this.hull.count>0
  if(this.group.visible){
   dirty(this.hull.instanceMatrix,this.hull.count)
   dirty(this.lights.instanceMatrix,this.lights.count)
   if(this.wheel)dirty(this.wheel.instanceMatrix,this.wheel.count)
  }
 }
}

// A single, depth-tested additive batch of soft engine cores. The
// luminous area is projected from the real sockets on each hull.
const engines={
 ore:{x:568,y:-46,z:939,color:new T.Color(0xffaf54)},
 works:{x:592,y:0,z:708,color:new T.Color(0x91e4dd)},
 escort:{x:0,y:0,z:1141,color:new T.Color(0xdac6a9)},
 transport:{x:667,y:-91,z:927,color:new T.Color(0xffda9f)}
}
const bows={
 ore:{x:568,y:-69,z:-958,color:new T.Color(0xffe6c6)},
 works:{x:0,y:0,z:-990,color:new T.Color(0xbde8f2)},
 escort:{x:794,y:-118,z:-873,color:new T.Color(0xe4eeff)},
 transport:{x:562,y:-41,z:-851,color:new T.Color(0xcbe4ff)}
}
function glowBatch(){
 const n=48,data=new Uint8Array(4*n*n)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const r=((x+.5)/n-.5)**2+((y+.5)/n-.5)**2
  const i=4*(x+y*n)
  data.fill(255,i,i+3)
  data[i+3]=255*Math.min(1,.99*Math.exp(-210*r)+.26*Math.exp(-56*r)+.079*Math.exp(-18*r))
 }
 const map=new T.DataTexture(data,n,n)
 map.magFilter=map.minFilter=T.LinearFilter
 map.needsUpdate=true
 const mat=new T.MeshBasicMaterial({map,fog:false,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
 mat.addEventListener('dispose',()=>map.dispose())
 const mesh=batch(new T.PlaneGeometry(1,1),mat,2*fleetCapacity)
 mesh.name='Freight motor radiance'
 mesh.setColorAt(0,engines.ore.color)
 mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
 return mesh
}

export class ImperialTraffic {
 readonly group=new T.Group()
 private fleets=new Map<string,Convoy>()
 private sphere=new T.Sphere()
 private frustum=new T.Frustum()
 private projection=new T.Matrix4()
 private point=v()
 private pose=pose()
 private lanes?:PassageLanes
 private lights=glowBatch()
 private core=new T.Matrix4()
 private size=v()
 private rgb=new T.Color()
 private tail=v()
 private nearest=0
 private pilot=v()
 private clearance=0
 private magnification=1
 private range=0
 private escape=new Q()
 constructor(){
  this.group.name='Imperial shipping lanes'
  this.group.add(this.lights)
 }
 private fleet(style:ConvoyStyle,small:boolean){
  const key=small?style+' far':style
  let fleet=this.fleets.get(key)
  if(!fleet){
   fleet=new Convoy(style,small)
   this.group.add(fleet.group)
   this.fleets.set(key,fleet)
  }
  return fleet
 }
 private add(style:ConvoyStyle,camera:T.PerspectiveCamera,low:boolean,fade:number,time:number,turn=1){
  const {position:p,attitude:q,scale}=this.pose
  const radius=1280*scale
  let distance=p.distanceTo(camera.position)
  const range=this.range
  // A telescope resolves local traffic from orbit. Limit that view to
  // the station's neighbourhood, not the entire line to the surface.
  const viewRange=this.magnification>1?Math.max(distance/this.magnification,Math.abs(p.z)):distance
  if(viewRange>=range)return
  let size=scale*fade*(1-smooth(viewRange,range*.62,range))
  // A manually steered ship can leave the broad central fairway. Give
  // it a berth, preserving radial clearance from the shell as we bank.
  if(this.clearance>0&&Math.abs(p.z-this.pilot.z)<5000){
   const room=radius+this.clearance+100
   const gap=p.distanceTo(this.pilot)
   if(gap<room+1370){
    const bank=Math.min(1.13,(2*room+1300)/Math.max(1,Math.hypot(p.x,p.y)))
    const shift=turn*(1-smooth(gap,room,room+1370))*bank
    this.escape.setFromAxisAngle(spin,shift)
    p.applyQuaternion(this.escape);q.premultiply(this.escape)
    distance=p.distanceTo(camera.position)
    size*=smooth(p.distanceTo(this.pilot),room,room+265)
   }
  }
  // An uncrewed survey camera can travel anywhere, including inside
  // a passing vessel. Keep its near plane clear in that case as well.
  size*=smooth(distance,radius,radius*1.47+64)
  if(size<.0005)return
  this.sphere.center.copy(p)
  this.sphere.radius=radius
  if(!this.frustum.intersectsSphere(this.sphere))return
  const depth=-this.point.copy(p).applyMatrix4(camera.matrixWorldInverse).z
  this.nearest=Math.min(this.nearest,Math.max(2,depth-radius))
  const angular=2100*size*camera.projectionMatrix.elements[5]/Math.max(depth,1)
  // At subpixel sizes retain only the light cores. Hulls spend the bulk
  // of a transfer below this threshold, especially on narrow screens.
  if(angular>(low?.0022:.001))this.fleet(style,angular<(low?.088:.043)).add(p,q,size,time)
  const facing=this.point.copy(camera.position).sub(p).normalize().dot(this.tail.set(0,0,1).applyQuaternion(q))
  if(Math.abs(facing)<=.03)return
  const stern=facing>0
  const socket=stern?engines[style]:bows[style]
  const span=size*(socket.x?810:1280)*(stern?1:.72)
  const width=Math.max(span,distance/this.magnification*(stern?.0078:.0066))
  this.rgb.copy(socket.color).multiplyScalar((stern?3.1:1.82)*smooth(Math.abs(facing),.03,.85)*span/width)
  for(let i=0;i<(socket.x?2:1);i++){
   this.point.set(i?socket.x:-socket.x,socket.y,socket.z).multiplyScalar(size).applyQuaternion(q).add(p)
   const m=this.core.compose(this.point,camera.quaternion,this.size.setScalar(width))
   this.lights.setMatrixAt(this.lights.count,m)
   this.lights.setColorAt(this.lights.count++,this.rgb)
  }
 }
 update(a:PortId,b:PortId,time:number,camera:T.PerspectiveCamera,swapped:boolean,low:boolean,ship?:V,clearance=0,tracking=false){
  const eye=camera.position,distance=eye.length()
  this.magnification=tracking?Math.max(1,camera.projectionMatrix.elements[5]):1
  // Under extreme telephoto compression several rows land on the same
  // few pixels. Ease down to every third formation near the target.
  const scope=smooth(this.magnification,36,184)
  this.range=T.MathUtils.lerp(low?341000:609000,low?114000:146000,scope)
  const apparent=distance/this.magnification
  const fade=1-smooth(apparent,trafficReach*.66,trafficReach)
  const first=a<b?a:b,second=a<b?b:a
  const firstStyle=regionalHull(first),secondStyle=regionalHull(second)
  const fallback=firstStyle??secondStyle
  this.group.visible=fade>0&&!!fallback
  for(const fleet of this.fleets.values())fleet.clear()
  this.lights.count=0
  this.lights.visible=false
  if(!this.group.visible||!fallback){
   for(const fleet of this.fleets.values())fleet.flush()
   return
  }
  if(!this.lanes||first!==this.lanes.first||second!==this.lanes.second)
   this.lanes=new PassageLanes(first,second)
  this.pilot.copy(ship??zero)
  this.clearance=ship&&Math.hypot(ship.x,ship.y)>410?clearance:0
  const far=camera.far
  camera.far=Math.max(far,(this.magnification>1?distance:0)+this.range+5000)
  this.nearest=camera.near
  camera.near=Math.min(camera.near,90)
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  const local=swapped?b:a
  const orbital=1-smooth(apparent,150000,211000)
  for(let dir=1;dir>=-1;dir-=2){
   const style=dir>0?firstStyle:secondStyle
   // Large ships waiting for clearance occupy the outer loops.
   if(style&&orbital>0)for(let lane=0;lane<lanes.length;lane++){
    const escorts=!low&&lane%3===0?1:0
    for(let i=0;i<=escorts;i++){
     const {position,attitude}=convoyPose(lane,time,i,this.pose)
     if(dir<0){position.applyQuaternion(flip);attitude.premultiply(flip)}
     if(throughAperture(eye,position,a>b)!==((dir>0?first:second)!==local))continue
     this.add(style,camera,low,orbital,time+lane*2+i)
    }
   }
   const epoch=Math.floor(time/interval)
   for(let row=epoch-rows;row<=epoch+rows;row++){
    const weight=fade*(row%3===0?1:1-scope)
    if(weight===0)continue
    const dz=Math.abs(time-crossing(row,dir,0))
    if(distanceAt(Math.max(0,dz-2))>(this.magnification>1?0:Math.abs(eye.z))+this.range)continue
    for(let i=0;i<3;i++){
     const z=time-crossing(row,dir,i)
     const leg=z>0?-dir:dir
     const terminal=leg>0?first:second
     const outer=distanceAt(Math.abs(z))>ramp
     // Inside the tube the two solutions coincide. Outside, an observer
     // can see the other world's line only through the equatorial disk.
     for(let face=0;face<=(outer?1:0);face++){
      const planet=face===0
      const {position}=this.lanes.sample(dir,row,i,time,planet,this.pose)
      const remote=planet?terminal!==local:terminal===local
      if(outer&&throughAperture(eye,position,a>b)!==remote)continue
      // The wings break away from one another for a manual crossing.
      this.add(style??fallback,camera,low,weight,time+i+row,i===2?-dir:dir)
     }
    }
   }
  }
  camera.near=this.nearest
  for(const fleet of this.fleets.values())fleet.flush()
  if(this.lights.count){
   this.lights.visible=true
   dirty(this.lights.instanceMatrix,this.lights.count)
   dirty(this.lights.instanceColor!,this.lights.count)
  }
 }
}
