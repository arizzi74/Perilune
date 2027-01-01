import {portFrame} from '../selene/site'
import {radioFrame} from '../expedition/deep/radio'
import {ContactScene} from '../expedition/deep/contact'
import {isContact} from '../expedition/deep/model'
import {CloudLight,deepScatter} from '../expedition/optics/cloud-light'
import {Optics,type OpticsMode} from '../expedition/optics'
import {FragmentCloud} from '../expedition/gravity/fragments'
import {breakUp} from '../expedition/gravity/tide'
import {isSurveyStar,isSurveyRegion} from '../sim/survey'
import {giantScale} from '../sim/giants'
import * as T from 'three'
import {flightMaps} from './cartography'
import {Flight} from '../sim/flight'
import {B,systems,isGiant,Id,exotic,regionOf,isFrontier} from '../sim/world'
import {Textures,smallDevice} from './assets'
import {Celestial} from './celestial'
import {Rig} from './rig'
import {TesseractView} from './tesseract'
import {Shuttle} from './shuttle'
import {TenderView} from './tender'
import {Fleet} from './fleet'
import {InspectionBay} from './hangar'
import {Cabin} from './cabin'
import {AtmospherePass} from './atmosphere-pass'
import {Surface} from './surface'
import {detailFrame} from '../odyssey/detail'
import {GroundPlume} from './ground-plume'
import {Buoyancy,splashAge} from './splashdown'
import {surfaceLight} from './ground-profile'
import {Fold,LocalField} from './fold'
import {isDuneVehicle} from '../sim/vehicles'
import {HuntView} from './imperium/hunt-view'
import {ImperialLanding,portNear} from './imperial-landing'
import {PortLoader} from './imperium/prefetch'
import {HeighlinerView,visibleLiner} from './heighliner'
import {PassageChoice} from '../expedition/spacetime/plate'
import {Effects} from './effects'
import {nearbyRock} from '../expedition/environment/belt'
import {BeltField} from '../expedition/environment/stone'
import {RingField} from '../expedition/environment/ring-field'
import type {Foreground} from '../webgpu/abi'
import {v,V,clamp,smooth} from '../sim/math'
export class CompatibilityDisplayError extends Error{}
export class View{
 private gl?:T.WebGLRenderer
 private activeRatio=1
 // Native flight can start and render before any WebGL context exists.
 // Create the compatibility renderer only for a view that uses it.
 get renderer(){
  if(!this.gl){
   const {width,height}=this.canvas,ratio=this.activeRatio
   try{this.gl=this.createRenderer()}
   catch(cause){throw new CompatibilityDisplayError('Unable to open WebGL 2',{cause})}
   this.gl.setPixelRatio(ratio)
   this.gl.setSize(width/ratio,height/ratio,false)
  }
  return this.gl
 }
 get maxTextureSize(){return this.gl?.capabilities.maxTextureSize??8192}
 optics:Optics
 private studioMap:T.Texture
 sky:Celestial
 rig=new Rig()
 scene=new T.Scene()
 private choir?:ContactScene
 ship=new Shuttle()
 private buoyancy?:Buoyancy
 private cloudLight=new CloudLight(this.ship.hull)
 fleet=new Fleet(this.ship)
 private fragments=new FragmentCloud(this.fleet,this.scene)
 hangar=new InspectionBay(this.fleet,this.scene)
 cabin?:Cabin
 atmosphere?:AtmospherePass
 private ringField?:RingField
 private beltField?:BeltField
 private fold?:Fold
 private liner?:HeighlinerView
 readonly ports=new PortLoader()
 private tanker?:TenderView
 private landing?:ImperialLanding
 private hunt?:HuntView
 private landingFlight=-1
 readonly passage=new PassageChoice()
 private localField=new LocalField()
 private ending?:TesseractView
 ground:Surface
 private plume:GroundPlume
 fx:Effects
 key=new T.DirectionalLight(0xfff3e5,3.8)
 ambient=new T.HemisphereLight(0xb7d2f3,0x7183af,1.15)
 private surfaceTint=new T.Color()
 fill=new T.DirectionalLight(0xacc5ed,.74)
 engine=new T.PointLight(0x84bfff,1,25)
 landingLight=new T.SpotLight(0xfff1de,0,180,1.1,.65)
 maps:Textures
 private setting='auto'
 private budget=1
 private interval=0
 private average=0
 private frames=0
 private slowFrames=0
 private fastFrames=0
 private autoFiltering=false
 private warmup=1.6
 private tilesAllowed=true
 get quality(){return this.setting}
 set quality(value:string){
  if(this.setting===value)return
  this.budget=1;this.warmup=1.6;this.fastFrames=this.slowFrames=0;this.autoFiltering=false
  this.interval=this.frames=this.average=0
  this.setting=value;this.resize()
 }
 stars=1
 ratio=1
 ready=false
 private createRenderer(){
  const renderer=new T.WebGLRenderer({canvas:this.canvas,antialias:true,powerPreference:'high-performance',alpha:false,stencil:false})
  renderer.autoClear=false
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.04
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  return renderer
 }
 // Three releases geometries when the renderer is disposed, but instance
 // buffers also register a per-mesh disposal callback. Retire that callback
 // while the context is lost. Our instance transforms stay in CPU memory
 // and are uploaded anew by the restored renderer.
 releaseInstanceBuffers(root:T.Object3D){
  root.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose()})
 }
 // Dispose while the old context is still lost. Otherwise its GPU resource
 // listeners can run later, on the next renderer, when a map is evicted.
 interruptDisplay(){
  this.releaseInstanceBuffers(this.scene)
  this.releaseInstanceBuffers(this.sky.scene)
  this.releaseInstanceBuffers(this.hangar.scene)
  this.optics.hide()
  this.optics.mode='standard'
  this.fold?.release()
  this.liner?.release()
  this.sky.stellar.clearChart()
  this.scene.environment=this.studioMap
  this.gl?.dispose()
  this.gl=undefined
 }
 restoreDisplay(){
  const {ev,glow,metering,changed,fallback}=this.optics
  this.gl=this.createRenderer()
  this.optics=Object.assign(new Optics(this.canvas,()=>this.renderer,'standard'),{ev,glow,metering,changed,fallback})
  this.optics.mode='standard'
  this.quality='low'
  this.resize()
 }
 // Keep a single atmospheric render target across launch and orbital flight.
 drawSky(cam:T.PerspectiveCamera,cloudy:boolean){
  if(cloudy){
   this.atmosphere??=new AtmospherePass()
   this.atmosphere.draw(this.renderer,cam,this.sky.scene,this.quality)
  }else{
   this.renderer.clear()
   this.renderer.render(this.sky.scene,cam)
  }
 }
 constructor(public canvas:HTMLCanvasElement,mode:OpticsMode='auto',device?:GPUDevice){
  this.optics=new Optics(canvas,()=>this.renderer,mode,device)
  const capabilities=device?{maxTextureSize:device.limits.maxTextureDimension2D,getMaxAnisotropy:()=>8}:this.renderer.capabilities
  this.tilesAllowed=capabilities.maxTextureSize>=4096&&typeof createImageBitmap==='function'
  this.maps=new Textures({capabilities})
  this.sky=new Celestial(this.maps)
  this.ground=new Surface(this.maps.noise);this.fx=new Effects(this.maps.noise)
  this.plume=new GroundPlume(this.ground)
  this.scene.add(this.ground.group,this.plume.group,this.fx.group)
  const key=this.key
  key.castShadow=true
  key.shadow.mapSize.setScalar(smallDevice()?1024:2048)
  Object.assign(key.shadow.camera,{near:2,far:96,left:-14,right:14,top:14,bottom:-14})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias=-.00036;key.shadow.normalBias=.025;key.shadow.radius=1.6
  this.scene.add(this.fleet.group,this.key,this.key.target,this.ambient,this.fill,this.engine,this.landingLight,this.landingLight.target)
  const w=256,h=128,data=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const k=(y*w+x)*4,d=y/h
   const c=d<.39?.47+.15*Math.sin(x*.17+y*.3):d<.414?.8:d<.75?.062:.11
   data[k]=158*c;data[k+1]=205*c;data[k+2]=240*c;data[k+3]=255
  }
  const env=new T.DataTexture(data,w,h,T.RGBAFormat)
  env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true
  this.studioMap=env
  this.scene.environment=env
  this.scene.environmentIntensity=.48
  this.resize()
  window.addEventListener('resize',()=>this.resize())
  // The installed iOS app can change its canvas size after the first paint.
  let width=this.canvas.clientWidth,height=this.canvas.clientHeight
  new ResizeObserver(([entry])=>{
   const nextWidth=Math.round(entry.contentRect.width),nextHeight=Math.round(entry.contentRect.height)
   if(nextWidth===width&&nextHeight===height)return
   width=nextWidth;height=nextHeight
   this.resize()
  }).observe(this.canvas)
 }
 async init(){void this.ship.contactLighting();await this.maps.prime(this.quality);this.ready=true}
 resize(){
  if(this.ready)void this.maps.skyPlate(this.quality)
  const w=this.canvas.clientWidth||innerWidth,h=this.canvas.clientHeight||innerHeight
  const pixels=this.quality==='low'?750000:this.quality==='high'?4800000:smallDevice()?1450000:2650000
  const pixelScale=this.quality==='auto'?this.budget:1
  const base=Math.min(Math.sqrt(pixels/w/h),devicePixelRatio,this.quality==='low'?1:2)
  this.ratio=Math.max(Math.min(base,.5),base*pixelScale)
  this.size(w,h,this.ratio)
  this.rig.camera.aspect=w/h
 }
 size(w:number,h:number,ratio:number){
  this.activeRatio=ratio
  if(this.gl){
   this.gl.setPixelRatio(ratio)
   this.gl.setSize(w,h,false)
  }else{
   this.canvas.width=Math.floor(w*ratio)
   this.canvas.height=Math.floor(h*ratio)
  }
 }
 // Adjust only the 3D framebuffer. Native-pixel DOM instruments remain sharp.
 // A warmup and a recovery delay avoid responding to an initial texture upload.
 adapt(dt:number){
  if(this.quality!=='auto')return
  if(dt>.135)this.slowFrames++
  else this.slowFrames=0
  // Require sustained frame time headroom before enabling anisotropy.
  // Keep the thresholds apart so a single expensive frame can't toggle it.
  this.fastFrames=dt<.055?this.fastFrames+1:0
  if(this.fastFrames>=6&&this.budget>=.8)this.autoFiltering=true
  if(this.slowFrames===4)this.autoFiltering=false
  if(this.slowFrames===4&&this.budget>.6){
   this.budget=.58;this.interval=this.frames=this.average=0;this.resize()
  }
  if(this.warmup>0){this.warmup-=Math.min(dt,.13);return}
  this.average+=Math.min(.2,dt)
  this.frames++;this.interval+=Math.min(.2,dt)
  if(this.interval<1.6||this.frames<12)return
  const avg=this.average/this.frames
  const old=this.budget
  if(avg>.043)this.budget=Math.max(.56,Math.round(this.budget*.83*100)/100)
  else if(avg<.023&&this.budget<1)this.budget=Math.min(1,this.budget+.085)
  this.frames=this.average=this.interval=0
  if(old!==this.budget){this.warmup=avg>.043?1.2:3;this.resize()}
 }
 lookSensor?:(cam:T.PerspectiveCamera,dt:number)=>void
 cameraEffect?:(cam:T.PerspectiveCamera,f:Flight)=>void
 inspect(now:number){
  if(this.canvas.style.filter)this.canvas.style.filter=''
  const frame=this.hangar.update(this.canvas,now)
  if(!frame)return
  const {flight,camera,dt}=frame
  if(this.optics.render(flight,this.sky,camera,this.hangar.scene,dt,this.quality,false,{studio:true}))return
  this.renderer.clear()
  this.renderer.render(this.hangar.scene,camera)
  this.optics.display()
 }
 private overlay(foreground?:Foreground){
  if(!foreground)return
  this.renderer.clearDepth()
  this.renderer.render(foreground.scene,foreground.camera)
 }
 draw(f:Flight,dt:number,eva?:{camera:(cam:T.PerspectiveCamera)=>void,interior:boolean,overlay:()=>Foreground|undefined}){
  const cam=this.rig.camera
  if(this.hunt&&this.hunt.hunt!==f.port?.hunt){this.hunt.dispose();this.hunt=undefined}
  this.scene.environment=this.studioMap
  this.optics.active=false
  this.fragments.reset()
  if(!f.falling)this.fragments.clear()
  const primary=f.s.primary
  const filter=primary==='giedi'&&this.optics.mode==='standard'?'grayscale(1) contrast(1.09)':''
  if(this.canvas.style.filter!==filter)this.canvas.style.filter=filter
  if(this.rig.weather){
   this.sky.weather.update(f,this.rig.weatherSpeed)
   this.rig.weatherTime=this.sky.weather.value
  }
  const beta=this.sky.stellar.prepareMotion(f,dt)
  if(eva&&f.port?.landed)this.ground.update(f,this.maps.tileFiltering)
  if(eva)eva.camera(cam)
  else this.rig.update(f,dt,beta)
  if(!eva){if(this.cameraEffect)this.cameraEffect(cam,f);else this.lookSensor?.(cam,dt)}
  const fall=f.falling
  if(fall?.id!=='gargantua'&&this.ending){this.ending.release();this.ending=undefined}
  if(fall?.id==='gargantua'&&fall.crossed&&!fall.done&&!this.ending){
   this.ending=new TesseractView(this.maps)
   if(!this.optics.ultraReady)this.ending.prepare(this.renderer)
  }
  if(f.tesseract){
   this.ending??=new TesseractView(this.maps)
   if(this.optics.ultraReady){
    const gallery=this.ending.layout(this.canvas,this.rig,this.quality,f.tesseract.age,f.tesseract,this.budget)
    if(this.optics.render(f,this.sky,gallery.camera,undefined,dt,this.quality,false,{gallery}))return
   }
   this.ending.draw(this.renderer,this.rig,this.quality,f.tesseract.age,f.tesseract,this.budget)
   this.optics.display()
   return
  }
  if(this.rig.weather){
   this.fold?.release()
   this.maps.focus(this.rig.weatherId,this.quality,undefined,this.autoFiltering)
   this.sky.update(f,cam,this.ratio,this.quality==='low',this.stars,false,false,this.rig.weatherId,this.rig.weatherSpeed,this.rig.polar)
   if(this.optics.render(f,this.sky,cam,undefined,dt,this.quality,false))return
   this.renderer.clear();this.renderer.render(this.sky.scene,cam)
   this.optics.display()
   return
  }
  const focus=flightMaps(primary,this.rig.mode==='target'?f.target:undefined,f.jump)
  if(focus)this.maps.focus(focus.body,this.quality,focus.other,this.autoFiltering)
  this.ground.lightning=this.sky.lightning
  const travelling=!!eva&&this.ground.travelling
  const landingId=!travelling&&(!eva||f.port?.landed)?portNear(f):undefined
  if(this.landing&&(this.landing.id!==landingId||this.landingFlight!==f.startCount)){this.landing.dispose();this.landing=undefined}
  this.landingFlight=f.startCount
  const low=this.quality==='low'
  if(!landingId&&f.guidance?.arrival)this.ports.approach(f,low)
  const landscape=landingId?(this.landing??=new ImperialLanding(landingId,this.maps.noise,this.studioMap,low,f,this.ports.consume(f,landingId,low))):undefined
  landscape?.update(f,cam,low,this.sky.lightning)
  const fieldWeight=landscape?.fieldWeight??1
  if(fieldWeight>0){
   if(!eva||!f.port?.landed)this.ground.update(f,this.maps.tileFiltering)
   if(landscape)this.ground.fadeField(fieldWeight)
  }else this.ground.group.visible=!!eva
  let foreground=eva?.overlay()
  if(eva&&!landscape&&this.ground.submerged){
   const scene=this.ground.submerged(cam)
   if(this.optics.render(f,this.sky,cam,scene,dt,this.quality,false,{studio:true,foreground}))return
   this.renderer.clear()
   this.renderer.render(scene,cam)
   this.overlay(foreground)
   this.optics.display()
   return
  }
  this.plume.update(f)
  if(!eva&&this.rig.odysseyDetail&&!this.cameraEffect){
   const {yaw,pitch,zoom}=this.rig
   this.rig.odysseyDetail=detailFrame(cam,f,this.ground,yaw,pitch,zoom,this.sky.reduceFlashes.matches)
  }
  if(!eva&&fieldWeight===1&&!this.rig.first&&this.rig.mode!=='target')this.ground.clearCamera(cam)
  const noLens=!!eva||document.body.classList.contains('in-headset')
  const field=this.localField.update(f,dt,noLens||this.rig.mode==='target'||this.rig.mode==='weather')
  const transit=f.jump??field
  const nativeJump=transit&&this.optics.ultraReady&&!noLens
  const trackingGate=this.rig.mode==='target'&&f.gateTarget===primary
  const station=!noLens&&!transit&&visibleLiner(f,cam,trackingGate)
  const orbital=station?(this.liner??=new HeighlinerView(this.studioMap)):undefined
  if(orbital&&station)orbital.update(f,station,cam,this.quality,this.rig.linerExterior,trackingGate)
  else this.liner?.release()
  const through=orbital?.active?orbital:undefined
  const nativeTube=!!through&&this.optics.ultraReady
  if(through)through.prepare(nativeTube?{canvas:this.canvas,ratio:this.ratio,photograph:this.optics.photograph,
   hasArrival:gate=>this.optics.hasArrival(gate),
   capture:(other,eye,gate)=>this.optics.arrival(other,this.sky,eye,gate,this.quality)}:this.renderer,
   this.sky,this.quality,this.stars)
  if(transit){
   this.fold??=new Fold(this.maps.noise,this.passage)
   this.fold.prepare(f,transit,nativeJump?{canvas:this.canvas,ratio:this.ratio,photograph:this.optics.photograph,
    hasArrival:gate=>this.optics.hasArrival(gate),
    capture:(other,eye,gate)=>this.optics.arrival(other,this.sky,eye,gate,this.quality)}:this.renderer,
    this.rig,this.sky,this.quality,this.stars)
  }else this.fold?.release()
  this.sky.update(f,cam,this.ratio,this.quality==='low',this.stars,this.tilesAllowed)
  const glare=smooth(Math.log10(Math.max(1,f.s.heat)),4.36,6.12)
  for(const m of this.sky.planets.values())m.material.uniforms.exposure.value=1-.53*glare
  const cloudy=isGiant(primary)?f.d.alt<150e3*giantScale(primary):(primary==='earth'||isFrontier(primary))&&f.d.alt<18e3
  const s=f.s,n=f.d.n,night=1-this.sky.visibility
  if(s.deep&&isContact(s.deep.id)&&(!f.jump||f.jump.crossed)){
   if(!this.choir){this.choir=new ContactScene();this.scene.add(this.choir.group)}
   const d=s.deep,offset=new T.Vector3(...d.local).negate()
   const age=f.time-(d.entered??0)
   const phase=d.answer===undefined?0:smooth(f.time-d.answer,0,12)
   const signal=radioFrame(d,f.time)?.intensity??0
   this.choir.update({offset,time:age,phase,signal,distance:offset.length(),mobile:this.quality==='low'||this.canvas.width<660})
  }else if(this.choir)this.choir.group.visible=false
  this.fx.update(f)
  if(primary==='saturn'&&!f.jump&&Math.abs(s.p.dot(B.saturn.pole))<4000)this.ringField??=new RingField(this.scene,this.maps.noise)
  const rock=primary==='sun'&&!f.jump?nearbyRock(s.p,f.time):undefined
  if(rock)this.beltField??=new BeltField(this.scene,this.maps.noise)
  this.beltField?.update(rock,s.p,f.time,this.sky.sun,this.sky.visibility)
  this.ringField?.update(f,cam,this.sky.sun,this.sky.visibility,this.canvas.height,this.quality==='low')
  const pieces=!!fall&&fall.hullLost&&this.rig.mode==='chase'&&breakUp(fall.tideMS2).visibility>0
  const hideHull=travelling||!!eva?.interior||this.rig.mode==='target'||this.rig.linerActive&&this.rig.linerAngle==='exterior'||!!fall&&(fall.hullLost&&!pieces||this.rig.mode==='orbit')
  this.fleet.show(f,this.rig.first||this.rig.portScope,hideHull,this.maps.tileFiltering)
  if(f.tender&&!hideHull){
   if(!this.tanker){this.tanker=new TenderView();this.scene.add(this.tanker.group)}
   this.tanker.update(f.tender,s,this.fleet.model(s.vehicle).group)
  }else if(this.tanker)this.tanker.group.visible=false
  landscape?.cast(f,this.fleet.model(s.vehicle).group,!!hideHull||(f.port?.hunt?.age??0)>18.92)
  if(s.vehicle==='pl01'&&s.onGround&&f.d.water){
   this.buoyancy??=new Buoyancy()
   this.buoyancy.pose(f,this.ground,this.ship.hull)
  }
  if(fall&&!hideHull&&!this.rig.first)this.fragments.update(f,this.sky.sun)
  if(this.rig.first){
   if(!this.cabin){this.cabin=new Cabin();this.scene.add(this.cabin.group)}
   this.cabin.group.visible=true;this.cabin.update(f,cam.position,cam.aspect)
  }else if(this.cabin)this.cabin.group.visible=false
  // Widen the directional shadow around the landing site so nearby rocks and
  // ridges shade one another. Keep the smaller, sharper hull map in flight.
  const nearGround=this.ground.group.visible&&!this.ground.water?1-smooth(f.d.height,73,180):0
  const carrier=s.vehicle==='galactica',upper=s.vehicle==='starship',scale=s.spec.length/20
  const shadow=this.key.shadow,span0=upper?31:Math.max(14,.65*s.spec.length,.62*s.spec.beam)
  // Keep the same light and shadow coverage across a handover. The
  // receiving vessel can be tens of times longer than the one leaving.
  const meeting=f.handover
  const pair=meeting?.other.spec
  const pairSpan=pair&&meeting?Math.max(s.spec.length,s.spec.beam,pair.length,pair.beam)*.72+.5*meeting.range:0
  const port=f.guidance?.selene?.onFinal&&f.d.height<2600?portFrame(f.e.axes('moon')):undefined
  const apron=port?smooth(f.d.height,20,325):0
  const span=pairSpan|| (apron?99+382*apron:carrier?777:s.station?100:span0+nearGround*((upper?120:99)-span0))
  const range0=upper?85:Math.max(44,span0*2.35)
  const lampRange=pairSpan?pairSpan*2.35:apron?320+730*apron:carrier?1450:s.station?125:range0+nearGround*(320-range0)
  if(shadow.camera.right!==span){
   Object.assign(shadow.camera,{near:2,far:lampRange*2+8,left:-span,right:span,top:span,bottom:-span})
   shadow.camera.updateProjectionMatrix()
   shadow.bias=apron?-.000039:carrier?-.00023:-.00036+.000321*nearGround
   shadow.normalBias=pairSpan?clamp(.00071*pairSpan,.023,.69):carrier?.69:upper?.053-.021*nearGround:.025+.007*nearGround
   shadow.radius=1.6-.78*nearGround
  }
  if(meeting)this.key.target.position.copy(meeting.offset).multiplyScalar(.5).applyQuaternion(s.q)
  else if(s.station)this.key.target.position.fromArray(s.station.p).sub(s.p)
  else if(eva&&nearGround)this.key.target.position.copy(cam.position)
  else if(port)this.key.target.position.copy(port.center).sub(s.p).addScaledVector(port.x,200*apron).multiplyScalar(apron)
  else this.key.target.position.setScalar(0)
  this.key.position.copy(this.sky.sun).multiplyScalar(lampRange).add(this.key.target.position)
  const area=regionOf(primary)
  this.key.color.set(area==='kepler'?0xffd2a7:area==='binary'?0xa2c7ff:area==='pulsar'?0x9fe5ff:area==='nucleus'?0xffd1ab:area==='gargantua'?0xffd6a5:0xfff3e5)
  this.fill.color.set(area==='kepler'||area==='binary'?0xff8641:area==='pulsar'?0xba90ff:area==='gargantua'?0x93b9ec:0xacc5ed)
  if(isSurveyRegion(area)){
   const host=isSurveyStar(primary)?primary:systems[area].focus
   this.key.color.set(B[host].color).lerp(new T.Color(0xfff9f0),.33)
   const other=systems[area].members.find(k=>k!==host&&isSurveyStar(k))
   if(other)this.fill.color.set(B[other].color)
  }
  this.key.intensity=4.23*(1.-night)
  this.ambient.position.copy(n)
  this.ambient.color.set(0xb7d2f3)
  this.ambient.intensity=.66-.30*night
  this.ambient.groundColor.set(primary==='earth'?0x668ac5:primary==='io'?0xc69458:primary==='miller'?0x759cab:primary==='mann'?0xc8dced:primary==='edmunds'?0xc48554:0x958477)
  this.fill.position.copy(this.sky.sun).multiplyScalar(-22).addScaledVector(n,10)
  this.fill.intensity=.31+night*.32+.35*(1.-smooth(f.d.height,8,90))
  if(port||f.s.onGround&&f.seleneMission&&primary==='moon'){
   // Expose the sunlit roofs while preserving contrast in the shadowed bays.
   const daylight=(1-night)*(1-smooth(f.d.height,1400,2600))
   this.key.intensity*=1+.34*daylight
   this.ambient.intensity*=1-.56*daylight
   this.fill.intensity*=1-.65*daylight
  }
  if(f.odyssey?.chapter==='jupiter'&&primary==='jupiter'&&!f.s.deep&&f.d.alt>4e5){
   // Lift shadow detail on the unlit aft hull as the camera exposes for
   // the darkening limb, then hand the edge light to the second sun.
   const adaptation=smooth(f.time-f.odyssey.since,0,45)
   const weight=smooth(f.d.alt,4e5,1.2e6)
   this.ambient.intensity+=weight*(.4+.22*adaptation)
   this.fill.intensity+=weight*(.24+.13*adaptation)
  }
  if(area==='sol'&&this.sky.second>0){
   const t=smooth(this.sky.second,0,.33)
   this.fill.position.lerp(this.sky.secondary.clone().multiplyScalar(44),t)
   this.fill.color.lerp(this.sky.dawnTint,t)
   this.fill.intensity+=this.sky.second
   this.ambient.color.lerp(this.sky.dawnTint,Math.min(.53,this.sky.second*.14))
   this.ambient.intensity+=this.sky.second*.13
  }else if(area==='kepler'||area==='binary'||this.sky.second>0){
   this.fill.position.copy(this.sky.secondary).multiplyScalar(44)
   this.fill.intensity=this.sky.second
  }
  if(isGiant(primary)&&f.d.alt<220e3*giantScale(primary)){
   const optical=Math.exp(-Math.max(0,f.d.air.pressure-1.6e4)*.000003)
   this.key.intensity*=.065+.935*optical
   this.ambient.intensity*=.27+.73*optical
   const sounding=1-optical,glow=smooth(f.d.air.temperature,625,1830)*sounding
   // Diffuse hull lamps and warm, scattered light from the deeper column.
   const cloudBounce=smooth(f.d.air.pressure,10000,50000)*(1-sounding)
   this.fill.position.lerp(cam.position.clone().normalize().multiplyScalar(44).addScaledVector(n,20),sounding+.56*cloudBounce)
   this.fill.color.setRGB(.55+.45*glow,.75-.39*glow,1.-.84*glow)
   deepScatter(this.fill.color,f.d.air.temperature,sounding)
   this.fill.intensity=.32+1.09*sounding+.46*cloudBounce+this.sky.storm*4
   this.ambient.intensity+=sounding*.57+glow*.21
   this.scene.environmentIntensity=.27+.21*optical
  }else this.scene.environmentIntensity=.48
  if(isFrontier(primary)&&f.d.alt<62e3){
   // Diffuse sky illumination and bounce from the ice, ocean or desert.
   const haze=(1-smooth(f.d.alt,1800,62e3))*(1-.65*night)
   this.key.intensity*=1-haze*(primary==='edmunds'?.13:.49)
   this.ambient.intensity+=haze*(primary==='miller'?1.75:primary==='mann'?1.03:.78)
   this.fill.intensity+=haze*(primary==='miller'?1.4:.54)
   this.scene.environmentIntensity+=haze*.7
  }
  const light=surfaceLight(primary)
  if(light&&f.d.alt<light.top){
   // Ground bounce and scattered daylight soften the direct beam. Keep
   // the environment map dim under deep cloud so the hull takes its tint.
   const layer=1-smooth(f.d.alt,Math.min(1900,light.top*.08),light.top)
   const scatter=layer*(.16+.84*this.sky.visibility*smooth(n.dot(this.sky.sun),-.16,.21))
   const tint=this.surfaceTint.set(light.sky)
   this.ambient.color.lerp(tint,layer)
   this.fill.color.lerp(tint,.86*layer)
   this.key.color.lerp(tint,light.blocked*layer*.8)
   this.ambient.groundColor.lerp(tint.set(light.ground),layer)
   this.key.intensity*=1-light.blocked*layer
   this.ambient.intensity+=light.ambient*scatter
   this.fill.intensity+=light.fill*scatter
   this.scene.environmentIntensity*=1-light.blocked*layer*.63
  }
  if(this.ground.group.visible&&!this.ground.submerged&&this.ground.storm>0){
   const below=1-smooth(f.d.height,1600,4800)
   const shroud=below*this.ground.storm,flash=below*this.ground.flash
   this.key.intensity*=1-.68*shroud
   this.scene.environmentIntensity*=1-.27*shroud
   this.fill.intensity+=.55*flash
   this.fill.color.lerp(this.surfaceTint.set(0xb7d5ff),Math.min(1,.16*shroud+.62*flash))
  }
  if(s.deep){
   const choir=isContact(s.deep.id)
   this.key.color.set(choir?0xffe6bc:0xffe7d4)
   this.key.intensity=choir?3.7:3.1
   this.ambient.color.set(0xa6c8ff);this.ambient.groundColor.set(0x5b4f7f)
   this.ambient.intensity=.48
   this.fill.position.fromArray(s.deep.focus).multiplyScalar(44).addScaledVector(this.sky.sun,-12)
   this.fill.color.set(choir?0x50eaff:0x84b9ff)
   this.fill.intensity=choir?2.45:1.75
   this.scene.environmentIntensity=this.optics.ultraReady?.78:.35
  }
  if(transit&&this.fold){
   const t=transit.intensity*this.fold.light*(field?.68:1)
   const tint=this.fold.tint??(transit.prism===2?0xffab5d:transit.prism===3?0x69eeff:transit.prism===4?0x739aff:0x71c8ff)
   this.fill.color.lerp(new T.Color(tint),t)
   if(transit.prism){
    this.key.intensity*=1-.36*t
    this.ambient.color.lerp(this.fill.color,t*.83)
    this.fill.position.lerp(s.forward.multiplyScalar(24),t)
   }
   this.fill.intensity+=2.8*t
   this.ambient.intensity+=.46*t
  }
  landscape?.illuminate(this.key,this.fill,this.ambient)
  orbital?.illuminate(this.key,this.fill,this.ambient)
  this.engine.position.set(0,0,carrier?735:upper?26.55:s.vehicle==='pl01'?9.7:s.spec.length*.5).applyQuaternion(s.q)
  this.engine.distance=25*scale
  this.engine.intensity=(.38+Math.sqrt(s.fieldSpeed?0:s.burn)*185)*scale*scale
  const duneShip=isDuneVehicle(s.vehicle)
  this.landingLight.position.copy(n).multiplyScalar(duneShip?-Math.min(s.spec.gearHeight*.72,10):upper?7:4)
  this.landingLight.target.position.copy(n).multiplyScalar(upper?-39:-25)
  this.landingLight.intensity=(s.onGround&&f.d.water?1900*smooth(splashAge(f),.05,.72):s.gear*(840+night*2400))*(upper?4.5:1)
  if(duneShip){
   this.landingLight.intensity*=.003+.29*night
   if(landscape){
    this.scene.environmentIntensity=.22+fieldWeight*(this.scene.environmentIntensity-.22)
    this.key.intensity*=.89+.11*fieldWeight
   }
  }
  const transition=fall?.id==='gargantua'&&fall.age>=fall.duration-1.2
  const gate=nativeJump&&transit?this.fold!.aperture(transit):nativeTube?through!.gate:undefined
  const gallery=fall&&this.optics.ultraReady?this.ending?.layout(this.canvas,this.rig,this.quality,fall.age-fall.duration,undefined,this.budget):undefined
  const hunt=!eva&&f.port?.hunt?(this.hunt??=new HuntView(f.port,f.port.hunt,s.spec.gearHeight,low)):undefined
  try{
   if(hunt){
    const fog=landscape?.scene.fog
    foreground=hunt.capture(this,cam,this.fleet.model(s.vehicle).group,low,fog instanceof T.FogExp2?fog:null)
   }
   if((!transit||gate)&&this.optics.render(f,this.sky,cam,this.scene,dt,this.quality,cloudy&&!transit,{aperture:gate,orbital:landscape??orbital,gallery,foreground}))return
   const renderer=this.renderer
   if(orbital)this.scene.environmentIntensity*=1-.88*orbital.probe.weight
   if(through&&nativeTube){
    through.prepare(renderer,this.sky,this.quality,this.stars)
    this.sky.update(f,cam,this.ratio,this.quality==='low',this.stars,this.tilesAllowed)
   }
   if(transit&&nativeJump&&this.fold!.prepare(f,transit,renderer,this.rig,this.sky,this.quality,this.stars)){
    this.sky.update(f,cam,this.ratio,this.quality==='low',this.stars,this.tilesAllowed)
    for(const m of this.sky.planets.values())m.material.uniforms.exposure.value=1-.53*glare
   }
   if(!transit&&!eva?.interior)this.optics.begin(f,this.quality,this.budget>=.8&&this.autoFiltering)
   if(transit)this.fold!.draw(transit,renderer,cam,this.sky)
   else if(through)through.drawSky(renderer,this.sky,cam)
   else if(landscape?.occludesSky)renderer.clear()
   else this.drawSky(cam,cloudy)
   if(this.optics.active)this.optics.foreground()
   else renderer.clearDepth()
   if(this.optics.active&&!hideHull){
    const cloud=this.ground.group.visible?this.ground.storm:0
    this.scene.environment=this.optics.reflect(f,this.sky,this.key.color,Math.max(cloud,.88*(1-this.key.intensity/4.23)))
   }
   const surroundings=landscape??orbital
   if(surroundings){renderer.render(surroundings.scene,surroundings.camera);renderer.clearDepth()}
   this.cloudLight.update(f,cam,this.sky.storm)
   renderer.render(this.scene,cam)
   this.cloudLight.clear()
   this.optics.finish(f,dt)
   this.overlay(foreground)
  }finally{hunt?.release(this.fleet.group)}
  if(transition){
   this.ending??=new TesseractView(this.maps)
   this.ending.draw(this.renderer,this.rig,this.quality,fall.age-fall.duration,undefined,this.budget)
  }
  this.optics.display()
 }
}
