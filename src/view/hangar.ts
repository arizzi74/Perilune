import * as T from 'three'
import {Flight} from '../sim/flight'
import {RAD,TAU,clamp,seeded} from '../sim/math'
import {VehicleId,hasDedicatedDrive,isDuneVehicle} from '../sim/vehicles'
import type {Fleet} from './fleet'
import {smallDevice} from './assets'

// A model turntable in a common inspection bay. Only this scene normalizes
// the length. The flight renderer always uses metres for both ships.
function floorPlan(){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=1536
 const ctx=canvas.getContext('2d')!,random=seeded(717)
 ctx.fillStyle='#0a111a';ctx.fillRect(0,0,1536,1536)
 for(let row=0;row<32;row++)for(let k=0;k<16;k++){
  const x=k*96,y=row*48,a=Math.round(23+random()*11)
  ctx.fillStyle=`rgb(${a},${a+10},${a+20})`
  ctx.fillRect(x+1,y+1,94,46)
  ctx.fillStyle='#15202a';ctx.fillRect(x+4,y+4,3,3);ctx.fillRect(x+89,y+41,3,3)
 }
 ctx.translate(768,768)
 const arc=(r:number,w:number,color:string,dash:number[]=[])=>{
  ctx.lineWidth=w;ctx.setLineDash(dash);ctx.strokeStyle=color
  ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.stroke()
 }
 arc(626,98,'#182431');arc(673,4,'#101722');arc(644,24,'#101924',[7,6])
 arc(589,3,'#7793a9');arc(578,3,'#445868');arc(555,7,'#c7ab7b',[62,84])
 arc(528,2,'#8baabc');arc(502,2,'#3a4855');arc(391,2,'#3a4855')
 arc(108,5,'#435464');arc(134,2,'#617c8c')
 ctx.fillStyle='#405165'
 for(let i=0;i<32;i++){
  ctx.rotate(TAU/32)
  ctx.fillRect(-2,465,4,36)
  if(i%4===0){
   ctx.fillRect(-8,358,16,104)
   ctx.fillStyle='#0c1520';ctx.fillRect(-41,680,82,86)
   ctx.fillStyle='#405165'
   for(let j=0;j<8;j++)ctx.fillRect(-33,685+j*10,66,4)
  }
 }
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=smallDevice()?1:4
 return map
}

function berth(scene:T.Group){
 const floor=new T.Mesh(new T.PlaneGeometry(33,33),new T.MeshStandardMaterial({map:floorPlan(),roughness:.72,metalness:.22}))
 floor.position.y=-5;floor.rotation.x=-Math.PI*.5;floor.receiveShadow=true
 scene.add(floor)
 // Keep the apron out from under the platform so the two surfaces cannot
 // compete for depth at the far standoff used for long engine plumes.
 const deck=new T.Shape().moveTo(-120,-120).lineTo(120,-120).lineTo(120,120).lineTo(-120,120).closePath()
 deck.holes.push(new T.Path().moveTo(-16.5,-16.5).lineTo(-16.5,16.5).lineTo(16.5,16.5).lineTo(16.5,-16.5).closePath())
 const apron=new T.Mesh(new T.ShapeGeometry(deck),new T.MeshStandardMaterial({color:0x101923,roughness:.85}))
 apron.rotation.x=-Math.PI*.5;apron.position.y=-5;apron.receiveShadow=true;scene.add(apron)
 // Repeating panels, structural spars and recessed service lights.
 const colors=[0x101b28,0x263646,0x384554,0x92d6ef,0xffb465,0x536e87]
 const cube=new T.BoxGeometry()
 const shapes=colors.map(()=>[] as T.Matrix4[])
 const box=(i:number,x:number,y:number,z:number,w:number,h:number,d:number,angle=0)=>{
  const m=new T.Matrix4().makeRotationZ(angle)
  m.scale(new T.Vector3(w,h,d));m.setPosition(x,y,z);shapes[i].push(m)
 }
 for(let i=-9;i<=9;i++){
  const x=i*7
  box(0,x,9,-35.8,6.94,47,1.56)
  box(1,x,2.1,-34.5,6.65,7.3,.82)
  box(0,x,2.15,-33.95,6.12,6.62,.35)
  box(2,x,-1.7,-33.34,6.91,.37,1.8)
  box(3,x,5.71,-33.58,4.7,.1,.18)
  for(let j=0;j<9;j++)box(1,x,6.61+j*.33,-34.75,6.8,.21,1)
  for(const z of [-32,-22]){
   box(1,x+3.46,7.5,z,.43,25,1)
   box(2,x+3.46,14,z,.61,.7,1.14)
   box(1,x,11,z,7,.16,.9)
   box(0,x,12,z,7,1,.52)
   box(2,x,11.38,z,6.9,.13,.38)
   box(1,x+2.1,9.3,z,.29,4.3,.42,-.75)
  }
  for(let j=0;j<3;j++)box(5,x-2.2+j*2.15,10.43,-31.85,1.68,.14,.12)
  box(4,x+3.47,.67,-21.39,.12,.42,.13)
  // A continuous transfer rail and a row of vented service doors.
  box(1,x,-2,-18,6.95,.3,.44)
  box(2,x,-1.80,-17.94,6.95,.045,.58)
  box(0,x,-1.61,-18,.13,.35,.13)
  for(const sign of [-1,1]){
   const xm=x+sign*3.06
   box(1,xm,-3.35,-17.54,.18,2.38,.14)
   box(2,xm,-2.36,-17.47,.34,.15,.19)
   box(i%3===0?4:3,xm,-2.68,-17.47,.039,.41,.13)
   box(2,xm,-4.55,-17.46,.31,.16,.17)
   for(let j=0;j<13;j++)box(1,x+sign*1.39,-2.48-j*.144,-17.596,2.67,.045,.12)
  }
  for(const z of [-32,-22]){
   for(const sign of [-1,1]){
    const edge=x+sign*2.99
    box(2,edge,2.1,z,.13,4.2,.25)
    box(5,edge,3.8,z+.136,.065,.63,.055)
    box(0,edge,1.56,z+.121,.19,1.65,.077)
    box(3,edge,1.55,z+.168,.07,1.27,.05)
    box(0,x+sign*2.26,3.2,z,.17,4.55,.29,-sign*.38)
   }
   box(0,x,.79,z,6.94,.39,.56)
   box(2,x,.592,z+.15,6.86,.047,.45)
   box(3,x,.605,z+.39,2.35,.034,.027)
   for(let j=0;j<9;j++)box(1,x-2.37+j*.575,1.35,z-.13,.069,1.05,.17)
   box(2,x,1.89,z-.15,6.88,.059,.18)
  }
  box(0,x,-3.3,-18,6.86,2.45,.64)
 }
 for(let i=-4;i<=4;i++)for(const sign of [-1,1]){
  const x=sign*23,z=i*8
  box(0,x,7,z,1.7,30,7.88)
  box(1,x-sign*1.1,7,z+3.8,.68,30,.46)
  box(1,x-sign*1.2,12,z,1.68,1.45,7.99)
  box(3,x-sign*1.94,11,z,.41,.13,4.81)
  box(5,x-sign*.89,3,z,.21,6,.22)
  for(let j=0;j<6;j++)box(1,x-sign*.9,6.9+j*.44,z,.32,.28,7.59)
  box(2,x-sign*1.1,-1.5,z,.97,.18,7.7)
  box(4,sign*15.3,-5,z,.16,.14,2)
 }
 // Keep the near rim low so a low-angle inspection still sees the hull.
 for(let i=0;i<36;i++){
  const t=TAU*i/36,x=-Math.sin(t)*13.49,z=Math.cos(t)*13.49
  const m=new T.Matrix4().makeRotationY(-t)
  m.scale(new T.Vector3(i%3?.55:1.55,.038,.068));m.setPosition(x,-4.95,z)
  shapes[i%3===0?3:5].push(m)
 }
 for(const [i,ms] of shapes.entries()){
  const material=i>=3?new T.MeshBasicMaterial({color:colors[i],toneMapped:false}):new T.MeshStandardMaterial({color:colors[i],metalness:.28,roughness:.78})
  const group=new T.InstancedMesh(cube,material,ms.length)
  ms.forEach((m,k)=>group.setMatrixAt(k,m))
  scene.add(group)
 }
}

// Projected height and centre offset in the bay's 20-unit model scale.
// The envelope covers a full turn at the reset tilt. A constant fit avoids
// pulsing the zoom as wings and panels rotate in and out of view.
function hangarFit(id:VehicleId,gear:number,roll:number){
 switch(id){
  case 'ornithopter':return [16.4,-.14+.43*Math.cos(roll)]
  case 'lighter':return [14.2,-.28]
  case 'ixian':return [14.1,-.28]
  case 'eagle':return [20+5*gear,-.65]
  case 'dragon':return [17.8,-.72]
  case 'shuttle':return [16.4,-.58+2.36*Math.cos(roll)]
  case 'pl01':return [12.1+8.2*gear,-.5+.95*Math.cos(roll)*(1-gear)]
  case 'apollo':return [13.3,-.48]
  case 'asterion':return [17.5,0]
  case 'enterprise':return [13.5,.1]
  case 'aurora':return [13.6,-.64]
  case 'lyra':return [17.4,-.45+.52*Math.cos(roll)]
  case 'nuclear':case 'modular':return [11.4,-.54]
  default:return [10.9,-.54]
 }
}

export class InspectionBay{
 readonly scene=new T.Scene()
 private camera=new T.PerspectiveCamera(26,1,.1,490)
 private mount=new T.Group()
 private dock=new T.Group()
 private spill=new T.PointLight(0x75baff,0,17)
 private inverted=false
 private roll=0
 private legs=false
 private reduced=matchMedia('(prefers-reduced-motion: reduce)')
 private stage?:HTMLElement
 private flight=new Flight()
 private yaw=1.1
 private tilt=.31
 private zoom=1
 private pointers=new Map<number,[number,number]>()
 private clock=0
 private last=0
 private throttle=0
 private coils=0
 private testCoils=false
 private started=false
 testing=false
 private moving=!this.reduced.matches
 get auto(){return this.moving}
 get open(){return !!this.stage?.isConnected}
 constructor(private fleet:Fleet,private flightScene:T.Scene){}
 private initialize(){
  const scene=this.scene
  scene.background=new T.Color(0x040a11)
  scene.fog=new T.FogExp2(0x09121e,.006)
  scene.environment=this.flightScene.environment
  scene.environmentIntensity=1.04
  scene.add(this.mount,this.dock)
  this.mount.add(this.spill)
  berth(this.dock)
  const key=new T.DirectionalLight(0xfffcf4,3.8)
  key.position.set(-11,21,14)
  key.castShadow=true
  Object.assign(key.shadow.camera,{near:1,far:68,left:-16,right:16,top:16,bottom:-16})
  key.shadow.camera.updateProjectionMatrix();key.shadow.mapSize.set(1024,1024)
  key.shadow.bias=-.00031;key.shadow.normalBias=.023;key.shadow.radius=2
  const rim=new T.DirectionalLight(0x92d4ff,4.5)
  rim.position.set(6,7,-14)
  const side=new T.DirectionalLight(0xffcea5,1.3)
  side.position.set(15,1,6)
  const pool=new T.SpotLight(0x8dd6ff,625,35,.89,.73)
  pool.position.set(0,11,-6)
  scene.add(key,rim,side,pool,new T.HemisphereLight(0xc5e2ff,0x7d89a4,1.32))
  this.started=true
 }
 attach(stage:HTMLElement,id:VehicleId,capsule=false){
  if(!this.started)this.initialize()
  this.stage=stage
  this.mount.add(this.fleet.group)
  this.flight.reset('earth',id)
  this.flight.seleneLander=capsule
  this.flight.s.q.identity()
  this.testing=false;this.testCoils=false;this.coils=0;this.throttle=0;this.last=0;this.clock=0
  this.reset()
  this.pointers.clear()
  const pinch=()=>{const [a,b]=this.pointers.values();return a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):0}
  const edit=(x:number,y:number)=>{
   this.yaw+=x;this.tilt=clamp(this.tilt+y,.025,1.47)
   this.rotate(false)
  }
  const magnify=(z:number)=>{this.zoom=clamp(this.zoom*z,.58,2.65)}
  for(const [key,factor] of [['out',1/1.26],['in',1.26]] as const){
   stage.querySelector(`[data-action="inspect-zoom-${key}"]`)?.addEventListener('click',e=>{
    e.stopPropagation()
    this.rotate(false)
    magnify(factor)
   })
  }
  const fold=stage.querySelector('[data-action="test-fold"]')
  fold?.addEventListener('click',e=>{
   e.stopPropagation()
   this.testCoils=!this.testCoils
   if(this.testCoils&&hasDedicatedDrive(id))this.testing=false
   this.displayPreview()
  })
  stage.addEventListener('pointerdown',e=>{
   if((e.target as HTMLElement).closest('button'))return
   this.pointers.set(e.pointerId,[e.clientX,e.clientY]);stage.setPointerCapture(e.pointerId)
  })
  stage.addEventListener('pointermove',e=>{
   const from=this.pointers.get(e.pointerId)
   if(!from)return
   const before=pinch()
   this.pointers.set(e.pointerId,[e.clientX,e.clientY])
   if(this.pointers.size===1)edit((e.clientX-from[0])*.009,(e.clientY-from[1])*.007)
   else if(before>1)magnify(pinch()/before)
  })
  stage.addEventListener('lostpointercapture',e=>this.pointers.delete(e.pointerId))
  stage.addEventListener('wheel',e=>{e.preventDefault();magnify(Math.exp(clamp(-e.deltaY,-150,150)*.0015))},{passive:false})
  stage.addEventListener('dblclick',e=>{if(!(e.target as HTMLElement).closest('button'))this.reset()})
  stage.addEventListener('keydown',e=>{
   if(e.target!==stage)return
   if(e.key==='ArrowRight')edit(.18,0)
   else if(e.key==='ArrowLeft')edit(-.18,0)
   else if(e.key==='ArrowDown')edit(0,.1)
   else if(e.key==='ArrowUp')edit(0,-.1)
   else if(e.key==='+'||e.key==='=')magnify(1.13)
   else if(e.key==='-')magnify(.88)
   else if(e.key==='Home')this.reset()
   else return
   e.preventDefault();e.stopPropagation()
  })
  this.rotate(!this.reduced.matches)
 }
 reset(){
  const id=this.flight.s.vehicle
  this.yaw=id==='asterion'?-2.25:id==='enterprise'?1.04:id==='aurora'?1.31:id==='lyra'?.99:id==='pl01'?1.04:1.14
  this.tilt=id==='asterion'?.4:id==='enterprise'?.43:id==='aurora'?.52:id==='lyra'?.69:id==='starship'?.34:.4
  if(isDuneVehicle(id)){
   this.yaw=id==='ornithopter'?2.63:id==='lighter'?2.24:2.41
   this.tilt=id==='ornithopter'?.645:id==='lighter'?.401:.599
  }
  this.zoom=1
  this.legs=this.inverted=false;this.roll=0
  for(const key of ['inspect-belly','inspect-gear'])this.stage?.querySelector('[data-action="'+key+'"]')?.setAttribute('aria-pressed','false')
 }
 underside(){
  this.inverted=!this.inverted
  this.stage?.querySelector('[data-action="inspect-belly"]')?.setAttribute('aria-pressed',String(this.inverted))
 }
 gear(){
  this.legs=!this.legs
  this.stage?.querySelector('[data-action="inspect-gear"]')?.setAttribute('aria-pressed',String(this.legs))
 }
 private displayPreview(){
  this.stage?.querySelector('[data-action="test-engine"]')?.setAttribute('aria-pressed',String(this.testing))
  this.stage?.querySelector('[data-action="test-fold"]')?.setAttribute('aria-pressed',String(this.testCoils))
 }
 engines(){
  this.testing=!this.testing
  if(this.testing&&hasDedicatedDrive(this.vehicle))this.testCoils=false
  this.displayPreview()
 }
 get power(){return this.throttle}
 get fieldPower(){return this.coils}
 get vehicle(){return this.flight.s.vehicle}
 rotate(enabled:boolean){
  this.moving=enabled
  this.stage?.querySelector('[data-action="turntable"]')?.setAttribute('aria-pressed',String(enabled))
 }
 close(){
  if(!this.stage)return
  this.stage=undefined;this.pointers.clear();this.testing=false
  this.flightScene.add(this.fleet.group)
 }
 update(canvas:HTMLCanvasElement,now:number){
  const running=this.vehicle==='ornithopter'&&(this.testing||this.throttle>.01)
  if(!this.stage||now-this.last<(running?8:33))return
  const elapsed=this.last?(now-this.last)/1000:0
  const dt=Math.min(.1,elapsed)
  this.last=now;this.clock+=this.vehicle==='ornithopter'?elapsed:dt
  const box=this.stage.getBoundingClientRect()
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h||!box.width||!box.height)return
  const f=this.flight,cam=this.camera
  f.clock=this.clock
  this.throttle+=((this.testing?.5:0)-this.throttle)*(1-Math.exp(-dt*5.2))
  f.s.burn=this.throttle
  const flow=this.reduced.matches?1:1-Math.exp(-dt*5.7)
  this.coils+=(+this.testCoils-this.coils)*flow
  const target=this.inverted?Math.PI:0
  this.roll+=(target-this.roll)*flow
  f.s.gearDown=this.legs
  f.s.gear+=clamp(+this.legs-f.s.gear,-dt*1.6,dt*1.6)
  // The cradle holds the hull level while it switches thrust axes.
  if(isDuneVehicle(f.s.vehicle))f.s.q.setFromAxisAngle(new T.Vector3(1),Math.PI*.5*f.s.gear)
  this.fleet.show(f,false,false,smallDevice()?1:4,this.coils,this.moving&&!this.reduced.matches?'idle':'test')
  if(this.moving)this.yaw+=.088*dt
  const yaw=this.yaw-(f.s.vehicle==='aurora'?.64*this.coils:0)
  this.mount.rotation.set(0,yaw,this.roll,'YXZ')
  const scale=20/Math.max(f.s.spec.length,f.s.spec.beam)
  this.mount.scale.setScalar(scale)
  this.spill.position.z=10.4/scale
  this.spill.intensity=this.throttle*365
  this.dock.position.y=f.s.vehicle==='pl01'?-2.13*Math.sin(this.roll):f.s.vehicle==='asterion'?-2.45:0
  if(isDuneVehicle(f.s.vehicle))this.dock.position.y=-6.8*Math.sin(this.roll)
  // Ease the framing toward the exhaust when previewing thrust. Keep the
  // rear bells visible through a complete turn at the default zoom.
  const extent=Math.sqrt(this.throttle*2)*(f.s.vehicle==='pl01'?.185:f.s.vehicle==='starship'?.137:f.s.vehicle==='asterion'||f.s.vehicle==='enterprise'?.035:f.s.vehicle==='aurora'||f.s.vehicle==='lyra'?.171:.091)
  const midX=box.left+box.width*(.5-extent*Math.sin(yaw))
  const widthFit=f.s.vehicle==='lyra'?29:f.s.vehicle==='asterion'?26:f.s.vehicle==='eagle'?24+2*f.s.gear:24
  const portrait=h>=w
  const label=this.stage.querySelector('.bay-label'),tools=this.stage.querySelector('.bay-tools')
  const top=(label?.getBoundingClientRect().bottom??box.top)+4
  const bottom=(tools?.getBoundingClientRect().top??box.bottom)-5
  const [span,bias]=f.seleneLander?[22,0]:hangarFit(f.s.vehicle,f.s.gear,this.roll)
  // The fully inverted PL-01 can extend behind the toolbar in landscape.
  // Reserve the control strip for both orientations at the default zoom.
  const pad=portrait?0:f.s.vehicle==='lyra'?2.8:1.75
  const size=Math.min(box.width/widthFit,Math.max(1,bottom-top)/(span+pad),portrait?Infinity:box.height/(f.s.vehicle==='pl01'?20:16))
  const midY=(top+bottom)*.5+size*bias-(bottom-top)*.44*extent*Math.cos(yaw)
  const ppm=size*this.zoom*(1-extent*1.67)
  // A virtual film back centered on the unoccluded part of the screen
  // keeps the ship framed beside the specs in both orientations.
  const desired=h/(2*Math.tan(cam.fov*.5*RAD)*ppm)
  const distance=clamp(desired,16,300)
  // Keep depth precision for thin panels when the portrait offset moves the eye back.
  cam.near=distance*.06
  cam.zoom=Math.min(1,distance/desired)
  // Mobile view offsets place the eye farther away. Keep the same
  // amount of atmospheric scatter across all preview sizes.
  ;(this.scene.fog as T.FogExp2).density=.29/distance
  cam.position.set(0,distance*Math.sin(this.tilt),distance*Math.cos(this.tilt))
  cam.lookAt(0,0,0)
  cam.setViewOffset(w,h,w*.5-midX,h*.5-midY,w,h)
  return {camera:cam,flight:f,dt}
 }
}
