import {ENCLOSURE,swarmAge} from '../odyssey/state'
import {JovianSwarm} from '../odyssey/swarm'
import {JovianNova,jovianIllumination} from '../odyssey/nova'
import {catalogueOrder,foregroundDisc,solarOrder} from './sky-depth'
import {Magnetosphere} from '../expedition/optics/aurora'
import {PolarLight} from '../expedition/optics/polar-light'
import type {PolarCamera} from '../expedition/optics/polar'
import bend from '../expedition/optics/limb.glsl?raw'
import optics from '../expedition/optics/atmosphere.glsl?raw'
import {geology,SmallBodies} from './planetoid'
import {newMaps} from './cartography'
import {irregular} from '../sim/terrain'
import worlds from './worlds.frag?raw'
import externalWeather from './external-weather.glsl?raw'
import meshVert from './planetoid.vert?raw'
import imperialOrb from './imperium.frag?raw'
import {climateFor,flashAt} from './imperial-light'
import {isImperial,isImperialRegion,worldOf} from '../imperium/orbits'
import {surveyPlanets,isSurveyRegion,isSurveyStar,isSurveyPlanet} from '../sim/survey'
import {galaxyPlanets,knownAir,knownPlanet} from '../expedition/galaxy/registry'
import {galaxyAddress} from '../expedition/galaxy/ids'
import {stormCenter} from '../expedition/galaxy/giant-weather'
import * as T from 'three'
import {GroundTiles} from './tiles'
import {Plumes} from './plumes'
import {atmosphereRange,approachingLayer} from './atmosphere-range'
import {Flight} from '../sim/flight'
import {isGiant,B,Id,ids,radius,parentOf,regionOf,exotic,systems,isCompact,luminous,isFrontier,frontierIds,LIGHT_YEAR} from '../sim/world'
import {MILLER_WAVE,millerWavePhase} from '../sim/terrain'
import {diskLight,sunlight,emitterLight} from '../sim/eclipse'
import {fluxRatio,planetShadows} from '../expedition/environment/stars'
import {delta,V,v,forward,up,right,clamp,smooth} from '../sim/math'
import {assets,Textures} from './assets'
import {Stellar} from './stellar'
import {DeepSky} from './deep-sky'
import {deepView} from '../expedition/deep/model'
import {externalHost,isExternalAddress} from '../expedition/deep/systems'
import {giantScale,giantType} from '../sim/giants'
import {addedIds,isAdded} from '../sim/solar'
import {integratedIds} from '../sim/catalog'
import {AirSweep,WeatherClock,stormLight} from './weather-clock'
import weather from './weather.frag?raw'
import exo from './remote-planet.frag?raw'
import screenVert from './screen.vert?raw'
import skySource from './sky.frag?raw'
import plasma from '../expedition/events/solar.frag?raw'
import {solarActivity} from '../expedition/events/solar'
import {solarSource,planetSources,externalWorldSource} from './programs.js'
const skyFrag=solarSource({bend,optics,skySource,plasma})
import occultation from './occultation.frag?raw'
import planetSource from './planet.frag?raw'
import ringSource from './rings.frag?raw'
import {ringExtent,ringUniforms} from './rings'
import jovianAtmosphere from './jovian.frag?raw'
import terrestrialSource from './terrestrial.frag?raw'
import coastalAir from './coastal-air.frag?raw'
import frontier from './frontier.frag?raw'
const {chartedFrag,planetFrag}=planetSources({bend,occultation,planetSource,worlds,ringSource,weather,exo,jovianAtmosphere,terrestrialSource,coastalAir,frontier})
const externalFrag=externalWorldSource(chartedFrag,externalWeather)
import starVert from './stars.vert?raw'
import starFrag from './stars.frag?raw'

const screen=new T.PlaneGeometry(2,2)
const u=<TVal>(value:TVal)=>({value})
const reference=()=>({
 uRight:u(v(1)),uUp:u(v(0,1)),uLook:u(v(0,0,-1)),
 uSize:u(new T.Vector2()),uClip:u(new T.Vector4(0,0,1,1)),time:u(0),weatherTime:u(0)
})
export class Celestial{
 scene=new T.Scene()
 tiles=new GroundTiles()
 private aurora?:Magnetosphere
 private nova?:JovianNova
 private swarm?:JovianSwarm
 dawnTint=new T.Color()
 polarLight?:PolarLight
 private air={earthLimb:u(new T.Vector4()),earthAxis:u(B.earth.pole)}
 ref=reference()
 plumes?:Plumes
 stars?:T.Points<T.BufferGeometry,T.ShaderMaterial>
 sky:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
 planets=new Map<Id,T.Mesh<T.BufferGeometry,T.ShaderMaterial>>()
 approaching?:T.ShaderMaterial
 private small=new SmallBodies()
 sun=v()
 sunSize=.0046
 visibility=1
 storm=0
 stellar:Stellar
 private deep?:DeepSky
 private readonly deepEye=v()
 weatherRate=600
 readonly weather=new WeatherClock()
 private readonly sweep=new AirSweep()
 secondary=v()
 second=0
 readonly reduceFlashes=matchMedia('(prefers-reduced-motion: reduce)')
 lightning=true
 constructor(public maps:Textures){
  this.sky=new T.Mesh(screen,new T.ShaderMaterial({
   vertexShader:screenVert,fragmentShader:skyFrag,depthWrite:false,depthTest:false,
   uniforms:{...this.air,...this.ref,milkyway:maps.values.milkyway,skyExposure:u(1),sun:u(v()),angle:u(.0046),sunVisible:u(1),toSun:u(new T.Matrix3()),solNoise:u(maps.noise),solPhase:u(0),solActivity:u(v())}
  }))
  this.sky.frustumCulled=false;this.sky.renderOrder=-100
  this.scene.add(this.sky)
  this.stellar=new Stellar(this.scene,this.ref,this.maps)
  const rendered:Id[]=[...integratedIds,'kepler16b','draugr','poltergeist','phobetor',...frontierIds,...addedIds,...surveyPlanets]
  for(const [i,id] of rendered.entries())this.addPlanet(id,i)
  void this.makeStars()
 }
 private addPlanet(id:Id,i:number){
   const maps=this.maps
   const b=B[id],shape=irregular(id),charted=(isAdded(id)||isSurveyPlanet(id))&&!isGiant(id)
   const external=charted&&!shape&&knownAir(id)&&isExternalAddress(galaxyAddress(id)!)?galaxyPlanets.get(id):undefined
   const {cls,params,coast}=geology(id)
   const imperial=isImperial(id)?climateFor(worldOf(id)):undefined
   const m=new T.ShaderMaterial({
    defines:{ROCK_MESH:Number(shape),WORLD:imperial?6:charted?5:isFrontier(id)?4:id==='earth'?0:id==='kepler16b'?3:isGiant(id)?2:exotic(id)?3:1,VOLUME:0,RINGED:Number(ringExtent(id)>1)},
    vertexShader:shape?meshVert:screenVert,fragmentShader:imperial?imperialOrb:external?externalFrag:charted?chartedFrag:planetFrag,
    side:shape?T.DoubleSide:T.FrontSide,depthWrite:shape,depthTest:shape,transparent:true,forceSinglePass:true,
    uniforms:{...this.ref,...imperial?.orbital,dustFlash:u(0),satelliteA:u(new T.Vector4()),satelliteB:u(new T.Vector4()),basins:maps.values.basins,cartography:u(newMaps.has(id)),venusClouds:maps.values.venusclouds,climate:u(cls),geology:u(params),coastParams:u(coast),foregroundA:u(new T.Vector4()),foregroundB:u(new T.Vector4()),body:u(i),giantType:u(giantType(id)),giantScale:u(giantScale(id)),airTemperature:u(0),droplets:maps.droplets,rayOffsets:maps.offsets,albedo:maps.values[id]||maps.values.moon,secondLight:u(v()),dawnLight:u(v()),dawnColor:u(new T.Color(0)),suns:u(new T.Vector2()),weather:maps.values.clouds,ocean:maps.values.ocean,heightTex:maps.values.relief,solarDepth:maps.solar,
     ...ringUniforms(id),localTile:this.tiles.map,tileOrigin:this.tiles.origin,tileWeight:this.tiles.scale,tileBody:this.tiles.body,randomMap:u(maps.noise),eye:u(v()),axisX:u(v()),axisY:u(v()),axisZ:u(v()),light:u(v()),storm:u(0),
     uClip:u(new T.Vector4(0,0,1,1)),moment:u(new T.Matrix3()),radius:u(b.r),flatten:u(b.r/b.b),c:u(0),altitude:u(0),
     mwStorm:u(new T.Vector4(0,0,0,0)),launchWeather:u(0),launchSite:u(v()),
     frontierType:u(id==='miller'?1:id==='mann'?2:3),airTop:u(b.atmos),
     tideAxis:u(v(MILLER_WAVE.x,MILLER_WAVE.y,MILLER_WAVE.z).multiplyScalar(Math.PI*2/MILLER_WAVE.spacing)),
     tidePhase:u(0),tideForm:u(new T.Vector2(MILLER_WAVE.height,MILLER_WAVE.power)),
     ...(external?{externalWeather:u(v(external.wind,Number(external.kind==='ocean'),Number(external.kind==='desert')))}:{}),
     tint:u(new T.Color(b.color)),simTime:u(0),windPhase:u(0),airSweep:u(0),shadowCount:u(0),shadowSource:u(new T.Vector4()),shadowSun:u(new T.Vector4()),shadowPartner:u(v()),
     casters:u(Array.from({length:4},()=>new T.Vector4())),shadowStretch:u(Array.from({length:4},()=>new T.Vector4())),pressure:u(0),detail:u(true),artificial:u(0),exposure:u(1)}
   })
   const mesh=new T.Mesh(screen,m);mesh.frustumCulled=false
   this.planets.set(id,mesh)
   this.scene.add(mesh)
 }
 // The two views of a jump alternate between the same two systems. Keep
 // both sets of geometry and materials, even without a WebGL panorama.
 private generated=new Map<ReturnType<typeof regionOf>,Id[]>()
 private latest?:ReturnType<typeof regionOf>
 private syncGenerated(reg:ReturnType<typeof regionOf>){
  if(!reg.startsWith('mw')&&!isImperialRegion(reg)||reg===this.latest)return
  this.latest=reg
  const warm=this.generated.get(reg)
  if(warm){
   this.generated.delete(reg)
   this.generated.set(reg,warm)
   return
  }
  if(this.generated.size===2){
   const first=this.generated.keys().next().value!
   for(const id of this.generated.get(first)!){
    const m=this.planets.get(id)!
    this.scene.remove(m);m.material.dispose();this.planets.delete(id)
   }
   this.stellar.evictRegion(first)
   this.generated.delete(first)
  }
  const worlds=systems[reg].members.filter(id=>knownPlanet(id)||isImperial(id))
  worlds.forEach((id,i)=>this.addPlanet(id,200+i))
  this.generated.set(reg,worlds)
 }
 private async makeStars(){
  try{
   const data=new Float32Array(await (await fetch(assets+'stars.bin')).arrayBuffer())
   const xyz=[],mag=[],temp=[]
   for(let i=0;i<data.length;i+=4){
    const ra=data[i],dec=data[i+1]
    xyz.push(Math.cos(dec)*Math.cos(ra),Math.sin(dec),-Math.cos(dec)*Math.sin(ra))
    mag.push(data[i+2]);temp.push(data[i+3])
   }
   const geom=new T.BufferGeometry()
   geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   geom.setAttribute('mag',new T.Float32BufferAttribute(mag,1))
   geom.setAttribute('temp',new T.Float32BufferAttribute(temp,1))
   const mat=new T.ShaderMaterial({vertexShader:bend+optics+starVert,fragmentShader:starFrag,transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:false,uniforms:{...this.air,scale:u(1),density:u(1),solDisk:u(new T.Vector4())}})
   this.stars=new T.Points(geom,mat);this.stars.frustumCulled=false;this.stars.visible=this.sky.visible
   this.stars.renderOrder=catalogueOrder;this.scene.add(this.stars)
  }catch{console.warn('Star catalogue unavailable')}
 }
 update(f:Flight,camera:T.PerspectiveCamera,pixelRatio:number,low:boolean,change:number,tilesAllowed=true,preview=false,observation?:Id,weatherSpeed=1,polar?:PolarCamera){
  const cfg=this.ref,projection=camera.projectionMatrix.elements
  const sq=1/projection[5],shiftX=projection[8],shiftY=projection[9]
  const opticalAxis=forward(camera.quaternion)
  cfg.uSize.value.set(1/projection[0],sq)
  cfg.uRight.value.copy(right(camera.quaternion));cfg.uLook.value.copy(opticalAxis);cfg.uUp.value.copy(up(camera.quaternion))
  if(shiftX||shiftY)cfg.uLook.value.addScaledVector(cfg.uRight.value,shiftX/projection[0]).addScaledVector(cfg.uUp.value,shiftY*sq)
  cfg.time.value=f.clock
  this.approaching=undefined
  this.nova?.hide()
  this.swarm?.hide()
  const deep=deepView(f)
  if(deep){
   this.deep??=new DeepSky(this.scene,cfg,this.maps.noise,screen)
   this.deep.update(deep,low)
   this.sky.visible=false
   if(this.stars)this.stars.visible=false
   if(this.plumes)this.plumes.group.visible=false
   if(this.aurora)this.aurora.visible=false
   this.polarLight?.hide()
   this.stellar.hide()
   for(const mesh of this.planets.values())mesh.visible=false
   this.sun.copy(deep.light);this.sunSize=0;this.visibility=1;this.second=0;this.storm=0
   return
  }
  const reg=regionOf(f.d.id),remote=reg!=='sol'
  const odyssey=!remote&&!observation?swarmAge(f):-1,nova=odyssey-ENCLOSURE
  this.syncGenerated(reg)
  if(!preview){
   this.weather.update(f,observation?weatherSpeed:this.weatherRate)
  }
  this.ref.weatherTime.value=this.weather.value
  if(!preview)this.tiles.update(f,tilesAllowed&&this.maps.allowTiles&&!low&&!remote&&!observation,this.maps.tileFiltering)
  // The key and fill follow the ship. A remote camera can be in a
  // different part of a penumbra, and the planet is a third observer.
  const ship=f.s.absolute(f.e),eye=ship.clone().add(camera.position)
  const host=reg.startsWith('mw')?externalHost(Number(reg.slice(2))):undefined
  if(host){
   this.deep??=new DeepSky(this.scene,cfg,this.maps.noise,screen)
   this.deepEye.copy(eye).add(systems[reg].offset).divideScalar(LIGHT_YEAR)
   this.deep.update({eye:this.deepEye,gain:.52,host:host.id},low)
  }else this.deep?.update(undefined,low)
  const plumes=f.s.primary==='io'&&!f.jump&&!observation
  if(plumes){
   if(!this.plumes){this.plumes=new Plumes();this.scene.add(this.plumes.group)}
   this.plumes.update(f,camera,eye,pixelRatio)
  }
  if(this.plumes)this.plumes.group.visible=plumes
  const limb=this.air.earthLimb.value
  limb.w=0
  if(!remote&&!observation&&f.s.primary==='earth'){
   const earth=B.earth
   const x=f.s.p.clone().add(camera.position)
   x.addScaledVector(earth.pole,x.dot(earth.pole)*(earth.r/earth.b-1)).divideScalar(earth.r)
   limb.set(x.x,x.y,x.z,1-smooth(x.length(),1.72,2.4))
  }
  this.sky.visible=!remote
  if(this.stars)this.stars.visible=!remote
  this.stellar.update(f,eye,this.reduceFlashes.matches,preview,host)
  const source=isSurveyStar(f.d.id)?f.d.id:reg==='sol'?'sun':reg==='binary'?'hde':systems[reg].focus
  const bulbs=reg==='sol'?['sun' as const]:systems[reg].members.filter(luminous)
  const lights=observation?[]:bulbs.map(id=>{
   const offset=delta(f.e.get(id).p,eye),r=offset.length()
   return {id,r,ray:offset.divideScalar(Math.max(1,r)),size:B[id].r/Math.max(1,r)}
  })
  this.sun.copy(f.e.get(source).p).sub(ship);this.sunSize=B[source].r/this.sun.length();this.sun.normalize()
  this.visibility=remote?1:sunlight(f.e,ship)
  this.second=0
  if(remote){
   if(reg==='kepler'){
    this.secondary.copy(f.e.get('k16dwarf').p).sub(ship).normalize()
    this.second=f.d.id==='k16dwarf'?2.9:.48
   }else if(reg==='binary'){
    this.secondary.copy(f.e.get('cygnus').p).sub(ship).normalize()
    this.second=1.6
   }
   let companion:Id|undefined
   if(isSurveyRegion(reg)){
    const partner=lights.find(star=>star.id!==source)
    if(partner&&isSurveyStar(partner.id)&&isSurveyStar(source)){
     companion=partner.id
     this.secondary.copy(f.e.get(companion).p).sub(ship)
     const size=B[companion].r/Math.max(1,this.secondary.length())
     this.secondary.normalize()
     this.second=Math.min(2.4,4*fluxRatio(source,companion,this.sunSize,size))
    }
   }
   const occultation=(lamp:V,source:Id)=>{
    if(isSurveyRegion(reg)||reg==='kepler')return emitterLight(f.e,ship,source)
    const rel=f.s.relative(f.e,source)
    if(source===f.d.id||lamp.dot(f.d.n)>=0)return 1
    const radius=rel.length()
    return diskLight(Math.acos(clamp(-f.d.n.dot(lamp),-1,1)),Math.asin(Math.min(.999,B[f.d.id].r/f.d.r)),Math.max(1e-7,B[source].r/radius))
   }
   this.visibility=occultation(this.sun,source as Id)
   if(this.second)this.second*=occultation(this.secondary,companion??(reg==='kepler'?'k16dwarf':'cygnus'))
  }
  if(nova>=0){
   this.secondary.copy(f.e.get('jupiter').p).sub(ship)
   const {strength,color}=jovianIllumination(nova,this.secondary.length(),this.reduceFlashes.matches)
   this.secondary.normalize()
   this.second=strength*emitterLight(f.e,ship,'jupiter')
   this.dawnTint.set(color)
  }
  this.storm=!preview&&!observation&&isGiant(f.d.id)&&this.lightning&&!this.reduceFlashes.matches?stormLight(f.clock,f.d.air.pressure):0
  const sky=this.sky.material.uniforms
  // Expose for the white ceramic hull and illuminated regolith during
  // a daylight landing. The Sun and reflected planetary light remain.
  const lunarExposure=(f.seleneMission||f.seleneLander)&&f.d.id==='moon'&&!preview&&!observation&&!f.jump?
   smooth(f.d.n.dot(this.sun),.01,.22)*(1-smooth(f.d.height,120,1100)):0
  sky.skyExposure.value=1-.965*lunarExposure
  sky.sun.value.copy(lights[0]?.ray??this.sun)
  sky.sunVisible.value=!remote&&camera.position.lengthSq()>1e6?sunlight(f.e,eye):this.visibility
  sky.angle.value=lights[0]?.size??this.sunSize
  if(!remote){
   const {flare,mass,reach}=solarActivity(f.time)
   const {x,y,z}=f.e.axes('sun')
   sky.toSun.value.set(x.x,x.y,x.z,y.x,y.y,y.z,-z.x,-z.y,-z.z)
   sky.solActivity.value.set(this.reduceFlashes.matches?0:flare,mass,reach)
   sky.solPhase.value=(f.time%864000)/3600
  }
  if(this.stars){
   const un=this.stars.material.uniforms
   un.scale.value=clamp(pixelRatio*.94,.8,2.4)
   un.density.value=change*(1-lunarExposure)
   if(lunarExposure>.99)this.stars.visible=false
   const center=sky.sun.value
   un.solDisk.value.set(center.x,center.y,center.z,sky.angle.value)
  }
  const visibleMeshes=new Set<Id>()
  for(const [id,m] of this.planets){
   if(regionOf(id)!==reg||observation&&id!==observation){m.visible=false;continue}
   const un=m.material.uniforms,b=B[id],p=delta(eye,f.e.get(id).p)
   const dist=p.length(),angular=b.r/Math.max(1,dist),extent=irregular(id)?1.44:ringExtent(id),apparent=angular*extent
   m.visible=false
   if(apparent<.00018*sq)continue
   const z=-p.dot(opticalAxis)
   if(z<-b.r*extent*1.03)continue
   if(apparent<.45&&z>0){
    const dot=p.clone().divideScalar(dist)
    const x=-dot.dot(cfg.uRight.value),y=-dot.dot(cfg.uUp.value)
    const inv=dist/z
    const dx=x*inv/cfg.uSize.value.x-shiftX,dy=y*inv/sq-shiftY
    const extra=apparent*1.12*inv*(1+Math.hypot(x,y)*inv)/(Math.max(.07,1-apparent*inv))
    const w=extra/cfg.uSize.value.x,h=extra/sq
    if(Math.abs(dx)-w>1||Math.abs(dy)-h>1)continue
    un.uClip.value.set(dx,dy,w,h)
   }else un.uClip.value.set(0,0,1,1)
   // Only the charted rocky-body shader reads the 2048-square crater
   // normals. Avoid pulling in the large plate for sub-pixel rocks or
   // a flight that stays at Earth, on the Moon or among the gas giants.
   if(m.material.defines.WORLD===5&&apparent>.012*sq)void this.maps.resolveBasins()
   foregroundDisc(un.foregroundA.value,lights[0],dist)
   foregroundDisc(un.foregroundB.value,lights[1],dist)
   if(irregular(id)){visibleMeshes.add(id);m.geometry=this.small.acquire(id)}
   const axes=f.e.axes(id)
   const rotation=(s:V,out:V)=>out.set(s.dot(axes.x),s.dot(axes.y),s.dot(axes.z))
   un.axisX.value.copy(axes.x);un.axisY.value.copy(axes.y);un.axisZ.value.copy(axes.z)
   const pos=rotation(p,un.eye.value).divideScalar(b.r)
   if(id===f.s.primary&&m.material.defines.WORLD===5&&!m.material.defines.ROCK_MESH&&f.d.alt<46000){
    pos.setLength(Math.max(1.0000001,pos.length()-f.d.ground/b.r))
   }
   if(id==='moon'&&id===f.s.primary&&f.d.alt<46000)pos.setLength(Math.max(1.000001,pos.length()-f.d.ground/b.r))
   if(id==='miller'){
    un.tidePhase.value=millerWavePhase(0,0,0,f.e.time)
    if(id===f.s.primary&&f.d.height<26000)pos.setLength(Math.max(1.000001,pos.length()-f.d.ground/b.r*(1-smooth(f.d.height,2000,26000))))
   }
   pos.y*=b.r/b.b
   un.c.value=pos.lengthSq()-1
   // Form the ray moments in double precision before narrowing to floats.
   // Computing q²−ac on the GPU loses the disk at interplanetary distances.
   if(un.c.value>1){
    const moment=(vec:V,k=1)=>{
     const local=rotation(vec,v());local.y*=b.r/b.b
     return local.crossVectors(pos,local).multiplyScalar(k)
    }
    const a=moment(cfg.uRight.value,cfg.uSize.value.x)
    const b0=moment(cfg.uUp.value,cfg.uSize.value.y)
    const c=moment(cfg.uLook.value)
    un.moment.value.set(a.x,b0.x,c.x,a.y,b0.y,c.y,a.z,b0.z,c.z)
   }
   un.altitude.value=dist-radius(b,p.divideScalar(dist))
   // A global orbital pass needs no volumetric lighting loops. Select a
   // specialized program only on crossing the atmospheric drawing boundary.
   const limit=atmosphereRange(id)
   const volume=limit&&un.altitude.value<limit?1:0
   if(!preview&&!observation&&id===f.s.primary&&approachingLayer(un.altitude.value,limit,f.d.vr,f.actualRate)){
    this.approaching=m.material
   }
   if(!observation&&id===f.s.primary&&!isImperial(id)&&b.atmos&&un.altitude.value<(id==='earth'?180000:b.atmos*1.3))void this.maps.prepareClouds()
   if(m.material.defines.VOLUME!==volume){m.material.defines.VOLUME=volume;m.material.needsUpdate=true}
   un.simTime.value=f.time%1000000
   if(isImperial(id)){
    un.dustFlash.value=this.reduceFlashes.matches||!this.lightning?0:flashAt(worldOf(id),f.time)
    // The usual draw order places the real moons behind the atmosphere.
    // Preserve their radiance through the clear part of the near sky.
    const sockets=[un.satelliteA.value,un.satelliteB.value]
    for(const entry of sockets)entry.set(0,0,0,0)
    if(un.altitude.value<80000){
     let count=0
     for(const other of systems[reg].members){
      if(!isImperial(other)||other===id)continue
      const dir=delta(f.e.get(other).p,eye)
      const angular=B[other].r/dir.length()
      if(angular<.00075)continue
      dir.normalize();sockets[count++].set(dir.x,dir.y,dir.z,angular)
      if(count===2)break
     }
    }
   }
   const oval=stormCenter(id,this.weather.value)
   if(oval)un.mwStorm.value.set(oval.u,oval.v,oval.size,oval.temperature)
   un.windPhase.value=id===f.s.primary?f.s.windPhase:0
   un.airSweep.value=!preview&&!observation&&volume&&id===f.s.primary&&isGiant(id)?
    this.sweep.update(f,un.giantScale.value,this.reduceFlashes.matches):0
   un.detail.value=!low&&angular>.26
   const l=f.e.sunDir(id)
   rotation(l,un.light.value)
   if(m.material.defines.WORLD===1||m.material.defines.WORLD===5){
    un.dawnColor.value.setRGB(0,0,0)
    if(nova>=0&&parentOf(id)==='jupiter'){
     const ray=delta(f.e.get('jupiter').p,f.e.get(id).p)
     const {strength,color}=jovianIllumination(nova,ray.length(),this.reduceFlashes.matches)
     rotation(ray.normalize(),un.dawnLight.value)
     un.dawnColor.value.set(color).multiplyScalar(.69*strength)
    }
   }
   if(remote){
    un.suns.value.set(1,.17)
    if(reg==='kepler'){
     const at=f.e.get(id).p
     const a=delta(f.e.get('k16a').p,at),b=delta(f.e.get('k16dwarf').p,at)
     const ra=B.k16a.r/a.length(),rb=B.k16dwarf.r/b.length(),near=a.length()<b.length()
     const separation=a.angleTo(b)
     un.suns.value.set(near?1:diskLight(separation,rb,ra),.17*(near?diskLight(separation,ra,rb):1))
     rotation(b.normalize(),un.secondLight.value)
    }
   }
   if(observation){
    // Diagnostic daylight illumination stays locked to the camera so the
    // wind field can be inspected on either side of the planet.
    const fill=cfg.uLook.value.clone().negate().addScaledVector(cfg.uUp.value,.29).addScaledVector(cfg.uRight.value,-.5).normalize()
    rotation(fill,un.light.value)
    if(remote)rotation(fill,un.secondLight.value)
   }
   const {bodies,width,inverse,secondary,split}=remote&&!isSurveyRegion(reg)||observation?
    {bodies:[] as Id[],width:0,inverse:0,secondary:undefined,split:0}:planetShadows(f.e,id,l)
   un.shadowCount.value=bodies.length
   un.shadowSource.value.set(width,inverse,secondary?.width??0,secondary?.inverse??0)
   const primary=un.light.value
   un.shadowSun.value.set(primary.x,primary.y,primary.z,secondary?.weight??0)
   if(secondary){
    // Approximate the shared terminator of the close pair by the
    // flux-weighted direction. Each eclipse still uses the true rays.
    rotation(secondary.direction,un.shadowPartner.value)
    primary.lerp(un.shadowPartner.value,secondary.weight).normalize()
   }
   for(let j=0;j<bodies.length;j++){
    const key=bodies[j],other=B[key]
    const center=rotation(delta(f.e.get(key).p,f.e.get(id).p),v())
    un.casters.value[j].set(center.x,center.y,center.z,other.r).divideScalar(b.r)
    const stretch=un.shadowStretch.value[j]
    if(other.r>other.b){
     const pole=rotation(other.pole,v()).multiplyScalar(Math.sqrt(other.r/other.b-1))
     stretch.set(pole.x,pole.y,pole.z,0)
    }else stretch.setScalar(0)
    stretch.w=Number(j>=split)
   }
   un.exposure.value=change
   un.storm.value=id===f.s.primary?this.storm:0
   un.airTemperature.value=id===f.s.primary?f.d.air.temperature:0
   un.pressure.value=!observation&&f.s.primary===id?f.d.air.pressure:0
   un.artificial.value=!observation&&f.d.height<100&&f.s.primary===id?1:0
   m.visible=true
   m.renderOrder=remote?-dist/1e9:solarOrder(dist)
  }
  if(odyssey>=0){
   const giant=this.planets.get('jupiter')
   if(giant?.visible){
    if(nova>=5)giant.visible=false
    else{
     this.swarm??=new JovianSwarm(this.scene,giant)
     this.swarm.update(odyssey/ENCLOSURE,low,this.reduceFlashes.matches,Math.max(0,nova))
    }
   }
   // Compile while the shell is closing. At age zero this pass is clear.
   if(nova>=-5){
    this.nova??=new JovianNova(this.scene,this.ref,this.maps.noise)
    this.nova.update(delta(eye,f.e.get('jupiter').p),f.e.axes('jupiter'),Math.max(0,nova),low,this.reduceFlashes.matches,lights[0])
   }
  }
  const orb=this.planets.get('earth')
  if(orb?.visible&&!observation&&!remote&&orb.material.uniforms.eye.value.lengthSq()<42){
   this.aurora??=new Magnetosphere(this.scene,orb,screen,this.maps.noise)
   this.aurora.update(f.time,low,this.reduceFlashes.matches,orb.renderOrder)
  }else if(this.aurora)this.aurora.visible=false
  const giant=polar&&observation===polar.id&&this.planets.get(polar.id)
  if(polar&&giant&&giant.visible){
   this.polarLight??=new PolarLight(this.scene,screen,this.maps.noise)
   this.polarLight.update(polar,giant,pixelRatio,low,this.reduceFlashes.matches)
  }else this.polarLight?.hide()
  this.small.evict(visibleMeshes,id=>this.planets.get(id)!.geometry=screen)
 }
}
