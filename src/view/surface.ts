import {LunarLandmark} from '../odyssey/lunar'
import {lunarAge} from '../odyssey/state'
import * as T from 'three'
import {Flight} from '../sim/flight'
import {V,v,delta,cross,tangent,TAU,seeded,clamp,smooth} from '../sim/math'
import {Key,B,solid,isFrontier} from '../sim/world'
import {relief,Axes,noise,MILLER_WAVE,millerWavePhase,irregular} from '../sim/terrain'
import {standard} from './model'
import groundFrag from './ground.frag?raw'
import {patchGroundShader,patchRockShader} from './terrain-shaders.js'
import {registerTerrain} from '../webgpu/terrain-binding'
import {smallDevice} from './assets'
import {groundHeight} from './ground-height'
import {groundProfile,patchAxis,patchSampler,surveyAxis,fieldProfile} from './ground-profile'
import {seaSpray} from './sea-spray'
import {collarRadius,splashAge,splashRate} from './splashdown'
import {glacialMaterial,pressureIce,IceContact} from './glacier'
import {Spindrift} from './spindrift'
import {Field,SurfaceWeather} from '../expedition/surface/field'
import {knownAir} from '../expedition/galaxy/registry'
import {SurfaceScene} from '../expedition/surface/scene'
import {PortSurvey} from '../expedition/surface/port-survey'
import {outerChart} from '../imperium/field'
import {isImperial,worldOf} from '../imperium/orbits'
import {Traverse,observerView} from '../expedition/surface/traverse'
import {RangeTerrain} from '../expedition/surface/range-terrain'
import {Scatter} from '../expedition/surface/scatter'
import {padX} from '../imperium/districts'
import {seaWorld} from '../imperium/terrain'
import {surfaceRange} from '../expedition/eva/motion'
import {nearby} from '../expedition/surface/landmarks'
import {Imprints} from '../expedition/surface/tracks'
import {seaSwell,shorelineLimit,swellWeight,waveRate} from '../expedition/surface/swell'
import {terrainNormals} from '../expedition/surface/normals'
import type {RideMotion} from '../expedition/surface/mobility'
import {impactField} from './selene-regolith'
import {SELENE,overApron,portFrame,surfaceDistance} from '../selene/site'
import {createMoonbase,MOONBASE_SITE,moonbaseObstacles,updateMoonbase} from './moonbase'
import {resolveTraffic,trafficBlocks} from './moonbase-traffic'

function local(p:V,axes:Axes){return v(p.dot(axes.x),p.dot(axes.y),p.dot(axes.z))}
function inertial(p:V,axes:Axes){
 return axes.x.clone().multiplyScalar(p.x).addScaledVector(axes.y,p.y).addScaledVector(axes.z,p.z)
}
const offMap=v(1e10,0,1e10)
export class Surface{
 private readonly field=new Field()
 readonly monolith=new LunarLandmark()
 private readonly weather=new SurfaceWeather()
 private readonly landscape:SurfaceScene
 private readonly prints=new Imprints(this)
 driver?:RideMotion
 observer?:V
 survey?:PortSurvey
 submerged?:(camera:T.PerspectiveCamera)=>T.Scene
 get sites(){return this.field.sites}
 private readonly roamingField=new Field()
 private offsite?:RangeTerrain
 private scatter?:Scatter
 private originalExtent=0
 private originalOffset=new T.Vector2()
 private homeMaterial=0
 private edge=0
 traverse?:Traverse
 get travelling(){return !!this.traverse?.away}
 get chartRange(){return surfaceRange(B[this.body].r,this.edge)}
 get range(){return this.traverse?Infinity:this.chartRange}
 private get footprints(){return this.travelling?this.roamingField:this.field}
 private get localSurvey(){return this.travelling?undefined:this.survey}
 get weatherLabel(){return this.travelling?this.observer&&this.liquidAt(this.observer.x,this.observer.z)?'Open water':'Overland':this.localSurvey?.offPad?'Field landing':this.survey?.port.site??this.weather.label}
 get storm(){return this.group.visible&&!this.survey?this.weather.storm:0}
 get rain(){return this.group.visible&&!this.survey?this.weather.rain:0}
 get flash(){return this.survey?0:this.weather.flash}
 get lightning(){return this.weather.lightning}
 set lightning(value:boolean){this.weather.lightning=value}
 cycleWeather(){this.weather.cycle()}
 private datum?:ReturnType<typeof groundHeight>
 private moonbase?:T.Group
 private lunarPortTerrain=false
 private lunarDeck=0
 private lunarContact?:number
 private lunarFlight=-1
 private dynamicSea?:ReturnType<typeof groundHeight>
 private waveRate=1
 private wetPatch=false
 liquidAt(x:number,z:number){
  if(this.travelling){
   if(this.body==='earth')return this.offsite!.datum(x,z)<shorelineLimit
   return !!this.datum&&this.offsite!.datum(x,z)<shorelineLimit
  }
  return !this.survey&&(this.water||!!this.datum&&this.datum(x,z)<shorelineLimit||!!this.field.liquid?.(x,z))
 }
 surfaceHeight(x:number,z:number){
  if(this.travelling)return this.offsite!.height(x,z)
  if(this.survey)return this.survey.height(x,z)
  if(this.dynamicSea)return this.dynamicSea(x,z)
  const base=this.meshHeight?.(x,z)??0
  if(this.lunarPortTerrain){
   if(x*x+z*z<MOONBASE_SITE.padRadius**2)return this.lunarDeck
   if(Math.abs(x)<13.95&&z>-168&&z<-56)return Math.max(base,this.lunarDeck-.135)
   if(x>54&&x<126&&z>6&&z<60)return Math.max(base,this.lunarDeck-.06)
  }
  return this.water?this.liquidHeight(x,z,base):this.field.relief?Math.max(base,this.field.relief(x,z)):base
 }
 private liquidHeight(x:number,z:number,base:number){
  const {patchOffset,tClock,tideField}=this.uniform
  const a=x+patchOffset.value.x,b=z+patchOffset.value.y,t=tClock.value,d=Math.hypot(x,z)
  const chop=.21*Math.sin(.325*a+.084*b+1.815*t)+.105*Math.sin(.12*a-.57*b-2.39*t)+
   .048*Math.sin(-.67*a-.92*b+3.34*t)
  if(this.body==='miller'){
   const k=tideField.value,w=MILLER_WAVE
   const crest=.5+.5*Math.cos(k.w+k.x*x+k.y*base+k.z*z)
   base+=w.height*crest**w.power-w.mean
  }else base+=seaSwell(a,b,d,t,this.weather.storm)
  return base+chop*(1-smooth(d,25,310))
 }
 resolveWalker(p:V,radius:number){
  this.footprints.resolve(p,radius)
  this.localSurvey?.resolve(p,radius)
  if(this.lunarPortTerrain&&this.moonbase?.visible)resolveTraffic(this.moonbase,p,radius)
 }
 private blockedByLunarTraffic=(x:number,z:number)=>!!this.moonbase&&trafficBlocks(this.moonbase,x,z)
 walkWaypoint(from:V,to:V,reach:number,centre:V,shipRadius:number){
  return this.footprints.path.waypoint(from,to,reach,this.travelling?offMap:centre,shipRadius,this.range,
   (x,z)=>this.surfaceHeight(x,z),this.lunarPortTerrain&&this.moonbase?.visible?this.blockedByLunarTraffic:this.localSurvey?.blocked)
 }
 group=new T.Group()
 groundMat=standard(0xffffff,.04,.89,{transparent:true})
 private oceanMat=standard(0xffffff,.04,.25,{transparent:true})
 private iceMat?:T.MeshStandardMaterial
 private contact?:IceContact
 private drift?:Spindrift
 ground=new T.Mesh(new T.BufferGeometry(),this.groundMat)
 stones=new T.Group()
 origin=v()
 localN=v()
 localE=v()
 localS=v()
 localAnchor=v()
 private readonly rockOrigin=v()
 body:Key='sun'
 water=false
 level=0
 rockLevel=false
 private uniform={basins:{value:new T.Texture()},lunar:{value:new T.Texture()},stone:{value:new T.Texture()},rocks:{value:new T.Texture()},planet:{value:0},sea:{value:0},tClock:{value:0},fade:{value:0},anchor:{value:v()},direction:{value:v()},sunVec:{value:v()},floating:{value:0},
  groundTint:{value:new T.Color()},hazeColor:{value:new T.Color()},fogDensity:{value:0},extent:{value:0},coast:{value:false},
  patchOffset:{value:new T.Vector2()},iceHeight:{value:0},iceSun:{value:v()},iceEast:{value:v()},iceCover:{value:0},
  splashWave:{value:v()},tideField:{value:new T.Vector4()},tideForm:{value:v(MILLER_WAVE.height,MILLER_WAVE.power,MILLER_WAVE.mean)}}
 private spray=seaSpray(this.uniform)
 constructor(random:T.Texture){
  // Until the first land approach, let the dormant soil samplers share
  // the resident noise map. Open water uses procedural waves alone.
  this.uniform.basins.value=this.uniform.rocks.value=this.uniform.lunar.value=this.uniform.stone.value=random
  this.landscape=new SurfaceScene(random,this.field,this.weather)
  this.groundMat.onBeforeCompile=shader=>{
   const args=this.uniform
   Object.assign(shader.uniforms,args,this.landscape.lights)
   patchGroundShader(shader,groundFrag)
  }
  registerTerrain(this.groundMat,'ground',{...this.uniform,...this.landscape.lights})
  this.ground.receiveShadow=true
  // Back-facing ridge slopes block sunlight without self-shadowing lit facets.
  this.groundMat.shadowSide=T.BackSide
  // The ocean never needs a branch for land, city streets, or ice. Give
  // drivers a smaller shader when the ground first appears on re-entry.
  this.oceanMat.defines={...this.groundMat.defines,OPEN_OCEAN:1}
  this.oceanMat.onBeforeCompile=this.groundMat.onBeforeCompile
  this.oceanMat.shadowSide=T.BackSide
  registerTerrain(this.oceanMat,'ocean',{...this.uniform,...this.landscape.lights})
  this.ground.renderOrder=-5
  this.group.add(this.ground,this.stones,this.spray,this.landscape.group,this.prints.group,this.monolith.group)
  this.group.visible=false
 }
 private requested=false
 private touching=false
 private landingGrid=false
 private flight=-1
 private rural=false
 private city=false
 private filtering=1
 private loading?:Promise<void>
 preload(){
  if(this.loading)return this.loading
  this.requested=true
  // A sampler is already live while the WebP is decoding. Give it a flat
  // normal and neutral albedo rather than drawing a black terrain patch.
  const neutral=globalThis.document?.createElement('canvas')
  if(neutral){
   neutral.width=neutral.height=1
   const ctx=neutral.getContext('2d')
   if(ctx){ctx.fillStyle='#808057';ctx.fillRect(0,0,1,1)}
  }
  const loader=new T.TextureLoader()
  const load=(name:'lunar'|'stone')=>new Promise<void>(resolve=>{
   // A descent can draw before decode finishes. Three keeps immutable
   // storage per texture, so retire the 1×1 allocation before the next
   // upload. Keep the sampler shared with the rock and landscape materials.
   let provisional=false
   const t:T.Texture=loader.load(import.meta.env.BASE_URL+'maps/'+name+'.webp',ready=>{
    if(provisional)ready.dispose()
    resolve()
   },undefined,()=>resolve())
   if(neutral&&!t.image){provisional=true;t.image=neutral;t.needsUpdate=true}
   t.wrapS=t.wrapT=T.RepeatWrapping;this.uniform[name].value=t
  })
  return this.loading=Promise.all([load('lunar'),load('stone')]).then(()=>{})
 }
 private elevation(x:number,z:number){
  const r=B[this.body].r
  const p=this.localAnchor.clone().addScaledVector(this.localE,x).addScaledVector(this.localS,z)
  const sag=(x*x+z*z)/(2*r)
  p.addScaledVector(this.localN,-sag)
  let h=(this.water?0:relief(this.body,p.x,p.y,p.z))-sag
  if(this.lunarPortTerrain){
   // The flight datum is the finished pad. Keep the underlying terrain
   // below its geometry so the two surfaces never flicker on approach.
   const d=Math.hypot(x-SELENE.hubX,z-SELENE.hubZ)
   h-=.31*(1-smooth(d,405,468))
  }
  // Broad undulations fill in the low-resolution Earth elevation raster.
  // Preserve the touchdown height and tie the subgrid relief to the crust.
  if(this.rural){
   const d=Math.hypot(x,z),weight=smooth(d,32,186)*(1-smooth(d,1490,4120))
   if(weight){
    const u=p.x-p.z*.44,w=p.y*.56+p.z
    h+=weight*(62*(noise(u/314,18,w/314)-.45)+9*(noise(u/97,5,w/97)-.42))
   }
  }
  if(this.city&&Math.abs(z+422)<165)h-=16*(1-smooth(Math.abs(z+422),95,154))
  return h
 }
 private height(x:number,z:number,center?:number){
  const h=this.elevation(x,z)
  if(center===undefined||x*x+z*z>=42*42)return h
  // A small level touchdown patch represents the site chosen by the local guidance radar.
  const blend=smooth(Math.hypot(x,z),8,42)
  return center*(1-blend)+h*blend
 }
 private mesh(f:Flight,axes:Axes,level:number,lunarPortTerrain=false){
  const {d}=f
  const prior=this.localAnchor,priorId=this.body
  const sameFlight=this.flight===f.startCount&&priorId===d.id
  this.flight=f.startCount
  this.body=d.id;this.level=level
  this.lunarPortTerrain=lunarPortTerrain
  if(lunarPortTerrain&&this.uniform.basins.value===this.uniform.rocks.value)this.uniform.basins.value=impactField()
  this.lunarDeck=SELENE.radius+SELENE.deck-d.base
  const profile=groundProfile(d.id)
  const procedural=profile.kind>=20
  const lunarAxes=lunarPortTerrain?portFrame(axes):undefined
  this.localN=local(lunarAxes?.y??d.n,axes)
  this.localE=local(lunarAxes?.x??d.east,axes)
  this.localS=lunarAxes?local(lunarAxes.z,axes):local(d.north,axes).negate()
  this.localAnchor=this.localN.clone().multiplyScalar(d.base)
  // The navigation frame follows the hull. Keep a separate origin for
  // the rocks so a small sideways drift cannot reroll the whole field.
  if(!sameFlight||this.rockOrigin.distanceToSquared(this.localAnchor)>36)this.rockOrigin.copy(this.localAnchor)
  // Keep the fine material and sea phases fixed as the local grid recentres.
  const offset=this.uniform.patchOffset.value
  if(d.id==='mann'){
   // Initialise the texture origin from the rotating body once. On small
   // moves keep the actual east/south displacement, even near the poles.
   const delta=this.localAnchor.clone().sub(prior)
   if(sameFlight&&delta.lengthSq()<16e6){
    offset.set(offset.x+delta.dot(this.localE),offset.y+delta.dot(this.localS))
   }else{
    const {x,y,z}=this.localN
    const east=Math.atan2(z,x)*d.base*Math.hypot(x,z)
    offset.set((east+8192)%16384,(-Math.asin(clamp(y,-1,1))*d.base)%8192)
   }
  }else if(sameFlight){
   const delta=this.localAnchor.clone().sub(prior)
   if(delta.lengthSq()<16e6){
    offset.set((offset.x+delta.dot(this.localE))%16384,(offset.y+delta.dot(this.localS))%16384)
   }else offset.set(0,0)
  }else offset.set(0,0)
  const tide=d.id==='miller'
  const coast=knownAir(d.id)
  this.wetPatch=d.water
  this.spray.visible=tide&&level<2
  this.water=tide||d.id==='earth'&&d.water
  this.uniform.coast.value=coast
  this.waveRate=coast?waveRate(d.b.mu/(d.b.r*d.b.r)):1
  const site=nearby(d.id,this.localN)
  this.rural=d.id==='earth'&&!this.water&&site==='plain'
  this.city=site==='city'
  if(this.city)offset.set(0,0)
  this.uniform.sea.value=tide?2:this.water?1:0
  this.uniform.planet.value=profile.kind
  if(isImperial(d.id))this.uniform.groundTint.value.copy(fieldProfile(d.id).tint)
  else this.uniform.groundTint.value.set(d.b.color)
  this.uniform.hazeColor.value.set(profile.haze)
  this.uniform.fogDensity.value=profile.fog
  if(tide){
   const w=MILLER_WAVE
   const k=v(w.x,w.y,w.z).multiplyScalar(TAU/w.spacing)
   this.uniform.tideField.value.set(k.dot(this.localE),k.dot(this.localN),k.dot(this.localS),0)
  }else this.uniform.tideField.value.set(0,0,0,0)
  if(!sameFlight||offset.lengthSq()===0){
   this.uniform.anchor.value.set(this.localAnchor.x%10000,this.localAnchor.y%10000,this.localAnchor.z%10000)
  }
  this.groundMat.roughness=this.water?.25:profile.roughness
  this.groundMat.metalness=profile.metalness
  if(d.id==='mann'){
   this.contact??=new IceContact()
   this.contact.clear()
   this.iceMat??=glacialMaterial(this.uniform,this.contact)
   this.ground.material=this.iceMat
  }else if(d.id==='earth'&&this.water){
   this.oceanMat.metalness=profile.metalness
   this.ground.material=this.oceanMat
  }else this.ground.material=this.groundMat
  const small=smallDevice(),frontier=isFrontier(d.id)
  const nearSea=(this.water&&!tide||coast&&d.water)&&level<2
  const approach=!frontier&&!nearSea&&d.b.r*.57>=23000
  const keepRidges=approach&&(level===1||level===2&&(d.id==='mars'||d.id==='titan'))
  const padReady=level===0||approach&&level===1&&d.horizontal<12
  // Earth adds close meadow geometry in the final metres. Other dry
  // sites with the full grid and an aligned pad can reuse their mesh.
  this.landingGrid=approach&&padReady&&d.id!=='earth'||nearSea&&this.water
  const detail=lunarPortTerrain?(small?126:200):tide?(small?172:244):nearSea?(small?152:216):frontier?(small?126:194):
   procedural&&d.b.r<1000?(small?68:96):
   procedural?(small?[94,82,72,64]:[142,126,112,96])[keepRidges?0:level]:small?100:152
  const grid=new T.PlaneGeometry(1,1,detail,detail)
  grid.rotateX(-Math.PI/2)
  const h=level===0?0:level===1?150:level===2?1400:9000
  const far=level===0?23000:level===1?55000:level===2?114000:158000
  const axis=(u:number)=>{
   if(lunarPortTerrain){
    // Share a fixed survey across all the descent LODs. Reserve more
    // resolution for the bright crest than an ordinary landing needs.
    const t=Math.abs(u),outer=Math.max(0,(t-.73)/.27)
    return 1250*u+420*u**3+Math.sign(u)*155000*outer**4
   }
   if(nearSea){
    const tail=Math.max(0,(Math.abs(u)-.79)/.21)
    return 102*u+317*u*u*u+Math.sign(u)*23000*tail**5
   }
   if(tide){
    // Reserve a dense central patch for chop, then bound distant spacing
    // so the narrow travelling ridges do not collapse into triangles.
    const t=Math.abs(u),a=Math.max(0,t-.23)
    return (46+Math.min(6000,h*2))*u+2100*u**3+Math.sign(u)*a*a/(a+.15)*26700
   }
   if(!frontier&&level<=2)return surveyAxis(u,level===2?120000:55000)
   return (h*1.5+33)*u+(500+h*3)*u**3+far*u**7
  }
  const pos=grid.getAttribute('position')
  const datum=new Float32Array(pos.count)
  let nearShore=false
  if(procedural){
   const patch=patchAxis(d.b.r,level,keepRidges)
   this.uniform.extent.value=patch.edge
   const sample=patchSampler(d.id,{x:this.localE,y:this.localN,z:this.localS},f.port)
   const center=sample(0,0).height
   const pad=Math.min(42,d.b.r*.17)
   for(let i=0;i<pos.count;i++){
    const x=patch.axis(pos.getX(i)*2),z=patch.axis(pos.getZ(i)*2)
    const vertex=sample(x,z)
    const w=padReady?smooth(x*x+z*z,Math.min(64,pad*pad*.31),pad*pad):1
    pos.setXYZ(i,x,center+w*(vertex.height-center),z)
    datum[i]=vertex.datum
    if(coast&&vertex.datum<shorelineLimit&&x*x+z*z<1500**2)nearShore=true
   }
  }else{
   const center=padReady?this.elevation(0,0):undefined
   if(lunarPortTerrain)datum.fill(1)
   for(let i=0;i<pos.count;i++){
    const x=axis(pos.getX(i)*2),z=axis(pos.getZ(i)*2)
    pos.setXYZ(i,x,this.height(x,z,center),z)
   }
  }
  this.edge=procedural?this.uniform.extent.value*.62:Math.abs(pos.getX(0))*.94
  grid.setAttribute('terrainDatum',new T.BufferAttribute(datum,1))
  if(d.id==='mann'||this.water)grid.computeVertexNormals()
  else terrainNormals(grid)
  grid.computeBoundingSphere()
  this.ground.geometry.dispose();this.ground.geometry=grid
  this.rockLevel=false
  this.meshHeight=undefined
  this.dynamicSea=undefined
  if(nearSea||nearShore&&level<2){
   // The hull and wake sample the same three displaced vertices that
   // the GPU rasterizes. Reuse shared samples for all six hull contacts.
   const stamp=new Float64Array(pos.count).fill(-1),y=new Float32Array(pos.count)
   this.dynamicSea=groundHeight(grid,undefined,(x,z,base,index)=>{
    if(coast&&datum[index]>=shorelineLimit)return base
    const time=this.uniform.tClock.value
    if(stamp[index]!==time){
     stamp[index]=time
     const raised=this.liquidHeight(x,z,base)
     y[index]=coast?base+(raised-base)*swellWeight(datum[index]):raised
    }
    return y[index]
   })
  }
  const shores=!isImperial(d.id)||seaWorld(worldOf(d.id))||d.id==='enfeil'
  this.datum=shores&&(profile.kind===25||profile.kind>=28&&profile.kind!==30)?groundHeight(grid,'terrainDatum'):undefined
  this.field.clear()
  this.prints.clear()
  for(const item of this.stones.children){
   if(item instanceof T.Mesh){item.geometry.dispose();item.material.dispose();if(item instanceof T.InstancedMesh)item.dispose()}
  }
  this.stones.clear()
  this.stones.visible=true
  this.ground.castShadow=!this.water&&level<=1
  if(!this.water&&level<=1&&site!=='city')this.addRocks(grid)
  else this.meshHeight=groundHeight(grid)
  this.landscape.rebuild(f,this,this.meshHeight!,small,this.uniform.stone.value)
  this.monolith.rebuild(f,this,this.field,small)
  if(lunarPortTerrain)this.markLunarPort()
 }
 private meshHeight?:ReturnType<typeof groundHeight>
 // Test the whole boom against the same triangles used to place the rocks.
 // On a steep ridge, lift the lens while keeping the hull in frame.
 clearCamera(camera:T.PerspectiveCamera){
  const tide=this.body==='miller'
  if(!this.group.visible||this.level>1||!tide&&(this.water||!this.meshHeight))return
  const inv=this.group.quaternion.clone().invert()
  const origin=this.group.position.clone().negate().applyQuaternion(inv)
  const boom=camera.position.clone().applyQuaternion(inv)
  let rise=this.body==='mann'&&this.contact?this.contact.clearance(origin,boom)*this.uniform.iceCover.value:0
  for(let i=1;i<=16;i++){
   const k=i/16
   const x=origin.x+k*boom.x,z=origin.z+k*boom.z
   let h
   if(this.uniform.planet.value>=20&&Math.hypot(x,z)>=.95*this.uniform.extent.value)continue
   if(tide){
    const p=this.uniform.tideField.value,w=MILLER_WAVE
    const y=-(x*x+z*z)/(2*B.miller.r)
    h=y+w.height*(.5+.5*Math.cos(p.w+p.x*x+p.y*y+p.z*z))**w.power-w.mean
   }else h=this.meshHeight!(x,z)
   rise=Math.max(rise,(h+1.85-origin.y)/k-boom.y)
  }
  if(rise<=0)return
  const before=camera.position.clone().normalize()
  camera.position.addScaledVector(v(0,1).applyQuaternion(this.group.quaternion),rise)
  const rotate=new T.Quaternion().setFromUnitVectors(before,camera.position.clone().normalize())
  camera.quaternion.premultiply(rotate)
  camera.updateMatrixWorld()
 }
 private addRocks(grid:T.PlaneGeometry){
  const height=this.meshHeight=groundHeight(grid)
  this.rockLevel=true
  if(this.body==='mann'){
   pressureIce(this.stones,this.uniform,height,smallDevice(),this.level,this.contact!)
   return
  }
  const rand=seeded(Math.floor(this.rockOrigin.x*.2)+611)
  const delta=this.rockOrigin.clone().sub(this.localAnchor)
  const dx=delta.dot(this.localE),dz=delta.dot(this.localS)
  const procedural=this.uniform.planet.value>=20
  const span=procedural?this.uniform.extent.value*.8:Infinity
  const count=Math.floor((smallDevice()?220:450)*clamp(span/480,.22,1)*(this.body==='earth'?.27:1))
  const tint=this.uniform.groundTint.value
  const shades=this.body==='mars'?[0x93492e,0x542a20]:this.body==='venus'?[0xa7805e,0x47332b]:
   this.body==='titan'?[0xaf845b,0x523828]:undefined
  for(let pass=0;pass<3;pass++){
   const g=new T.IcosahedronGeometry(1,pass===0?2:1)
   const pos=g.attributes.position
   for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const f=.68+noise(x*2+pass,y*3,z*3)*.65
    pos.setXYZ(i,x*f,y*f,z*f)
   }
   g.computeVertexNormals()
   const material=standard(0xffffff,procedural?this.groundMat.metalness:.016,procedural?this.groundMat.roughness:.92)
   material.onBeforeCompile=shader=>{
    shader.uniforms.stone=this.uniform.stone
    patchRockShader(shader)
   }
   registerTerrain(material,'rock',{stone:this.uniform.stone})
   const rock=new T.InstancedMesh(g,material,count)
   const c=new T.Color(),dummy=new T.Object3D()
   let placed=0
   for(let i=0;i<count;i++){
    const theta=rand()*TAU
    const start=pass===0?Math.min(16,span*.36):pass===1?Math.min(55,span*.6):8
    const width=Math.min(span-start,pass===0?120:pass===1?930:67)
    const radius=start+rand()**(pass===0?1.8:pass===1?1.7:1)*width
    const x=radius*Math.cos(theta)+dx,z=radius*Math.sin(theta)+dz
    const size=Math.min(span*.04,pass===0?.74:pass===1?5.4:.22)*(.082+rand()**3)*(this.body==='earth'?.42:1)
    if(this.body==='moon'&&this.onLunarApron(x,z))continue
    const y=height(x,z)
    if((this.body==='titan'||this.uniform.planet.value>=28&&this.uniform.planet.value!==30)&&y<.26+size*.7)continue
    dummy.position.set(x,y-.07*size,z)
    dummy.scale.set(size,.22*size+rand()*size*.62,size*(.58+rand()*.65))
    if(dummy.scale.y>.36)this.field.block(x,z,Math.max(size,dummy.scale.z)*.89)
    dummy.rotation.set((rand()-.5)*.49,TAU*rand(),(rand()-.5)*.4)
    dummy.updateMatrix();rock.setMatrixAt(placed,dummy.matrix)
    const color=this.body==='edmunds'?(rand()>.41?0xb77343:0x5d3630):
     this.body==='draugr'?0x7d5140:this.body==='io'?(rand()>.42?0x493326:0x9b622f):this.body==='earth'?0x61563f:this.body==='europa'?0xc9ddea:0x87847e
    if(shades)c.set(shades[+(rand()<.52)])
    else if(procedural)c.copy(tint).multiplyScalar(.36+.55*rand())
    else c.set(color)
    rock.setColorAt(placed++,c.multiplyScalar(.17+rand()*.95))
   }
   rock.count=placed
   rock.castShadow=true;rock.receiveShadow=true
   this.stones.add(rock)
  }
 }
 private onLunarApron(x:number,z:number){
  const {localAnchor:a,localE:e,localS:s}=this
  return overApron(a.x+x*e.x+z*s.x,a.y+x*e.y+z*s.y,a.z+x*e.z+z*s.z)
 }
 private markLunarPort(){
  for(const item of moonbaseObstacles){
   if(item.x===90&&item.z===36)this.field.building(item.x,item.z,47,21)
   else if(item.x===105&&item.z===53)this.field.building(item.x,item.z,21,12)
   else this.field.block(item.x,item.z,item.radius)
  }
  for(const [a,b] of [[.85,2.57],[3.62,4.68],[4.93,5.61]]){
   for(let p=a;p<b;p+=.026)this.field.block(60.4*Math.cos(p),60.4*Math.sin(p),1.08)
  }
  this.field.mark('selene-perilune','Perilune · Arrivals',57,this.lunarDeck,-27,4)
 }
 private showLunarPort(f:Flight,axes:Axes,dist:number){
  if(dist>10000){if(this.moonbase)this.moonbase.visible=false;this.lunarContact=undefined;return}
  if(!this.moonbase){
   this.moonbase=createMoonbase()
   this.group.add(this.moonbase)
  }
  const {x,y,z,center}=portFrame(axes)
  const inverse=this.group.quaternion.clone().invert()
  this.moonbase.position.copy(center).sub(f.s.p).sub(this.group.position)
   .addScaledVector(y,-MOONBASE_SITE.padDeckY).applyQuaternion(inverse)
  this.moonbase.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z)).premultiply(inverse)
  this.moonbase.visible=true
  if(this.lunarFlight!==f.startCount){this.lunarFlight=f.startCount;this.lunarContact=undefined}
  if(f.s.onGround&&dist<MOONBASE_SITE.padRadius)this.lunarContact??=f.clock
  else this.lunarContact=undefined
  const offset=this.lunarContact!==undefined&&f.seleneLander&&f.s.vehicle==='pl01'&&!f.s.destroyed&&dist<.8?
   f.s.p.clone().sub(center):undefined
  updateMoonbase(this.moonbase,f.clock,this.lunarContact===undefined?-1:Math.max(0,f.clock-this.lunarContact),
   offset?{x:offset.dot(x),z:offset.dot(z)}:undefined,f.s.spec.beam>30)
 }
 // More distant terrain uses moving tangents, without shifting the
 // landing site, parked craft or landmarks in the simulation.
 startWalk(f:Flight){
  if(this.traverse)return
  const {d}=f,site=this.survey
  if(site?.platform||d.id==='mann'||d.id==='miller'||d.b.r<10000||irregular(d.id))return
  const axes=f.e.axes(d.id)
  const basis=(p:V)=>local(p.applyQuaternion(this.group.quaternion),axes)
  const home={x:basis(v(1)),y:basis(v(0,1)),z:basis(v(0,0,1))}
  const threshold=site?Math.max(outerChart,Math.hypot(site.port.p.x,site.port.p.z)+1200):
   Math.min(d.base*.13,this.field.relief?7400:3400)
  this.traverse=new Traverse(d.b,home,d.base,{radius:threshold,x:-(site?.offset??0),z:0,
   release:threshold-Math.min(350,threshold*.15)})
  this.originalExtent=this.uniform.extent.value
  this.originalOffset.copy(this.uniform.patchOffset.value)
  this.homeMaterial=this.uniform.planet.value
 }
 private showLanding(visible:boolean){
  if(this.survey)this.survey.visible=visible
  this.ground.visible=this.landscape.group.visible=this.stones.visible=visible&&!this.survey
  if(this.moonbase)this.moonbase.visible=visible&&this.lunarPortTerrain
  if(this.offsite)this.offsite.mesh.visible=!visible
  this.prints.pause(!visible||!!this.survey)
  if(visible)this.uniform.patchOffset.value.copy(this.originalOffset)
  if(this.body==='earth'){
   // The expedition coastline shader mixes land and water per vertex.
   // Keep the crafted landing district and original ocean model at home.
   this.uniform.planet.value=visible?this.homeMaterial:31
   this.uniform.sea.value=visible&&this.water?1:0
   this.uniform.coast.value=!visible
  }
  this.field.path.invalidate()
  this.roamingField.clear()
 }
 shift(p:V){
  const frame=this.traverse
  if(!frame)return false
  const was=frame.away,oldX=p.x,oldZ=p.z
  if(!frame.recenter(p))return false
  this.scatter?.reset()
  this.roamingField.clear()
  if(frame.away){
   const offset=this.uniform.patchOffset.value
   offset.set((offset.x+oldX-p.x)%32768,(offset.y+oldZ-p.z)%32768)
   if(!this.offsite){
    if(!this.requested)this.preload()
    const wave=this.body==='earth'||this.uniform.coast.value
    this.offsite=new RangeTerrain(frame.body.r,smallDevice(),this.groundMat,wave?
     (x,z,base,datum)=>datum>=shorelineLimit?base:base+(this.liquidHeight(x,z,base)-base)*swellWeight(datum):undefined)
    this.group.add(this.offsite.mesh)
   }
   this.offsite.rebuild(frame)
   this.uniform.extent.value=this.offsite.extent
  }else this.uniform.extent.value=this.originalExtent
  if(was!==frame.away)this.showLanding(!frame.away)
  this.roamingField.path.invalidate()
  return true
 }
 // Supply the sky and terrain with a camera-centred origin. No commands,
 // physics, mission progress or time advancement use this observer.
 viewpoint(f:Flight,p:V){
  const frame=this.traverse
  if(!frame)return f
  const site=this.localSurvey
  const center=site?230:560
  if(!frame.away&&Math.hypot(p.x,p.z)<center-145){
   if(this.scatter?.mesh.visible)this.scatter.reset()
  }else if(!this.driver||this.driver.kind==='rover'){
   if(!this.scatter){
    this.scatter=new Scatter(frame,smallDevice())
    this.group.add(this.scatter.mesh)
   }
   this.scatter.update(p,this.footprints,(x,z)=>this.surfaceHeight(x,z),(x,z)=>{
    if(this.liquidAt(x,z))return true
    if(this.body==='moon'&&!frame.away&&this.onLunarApron(x,z))return true
    if(frame.away)return false
    if(!site)return Math.hypot(x,z)<center
    return Math.hypot(padX(site.port.id,x+site.offset),z)<center||
     Math.hypot(x-site.x,z-site.z)<58||site.blocked(x,z)
   })
  }
  if(!frame.away)return f
  const {observer,orientation,origin}=observerView(f,frame,p)
  this.group.quaternion.copy(orientation)
  this.group.position.copy(origin)
  return observer
 }
 endWalk(){
  if(!this.traverse)return
  if(this.travelling)this.showLanding(true)
  this.uniform.extent.value=this.originalExtent
  this.traverse=undefined
  this.offsite?.dispose();this.offsite=undefined
  this.scatter?.dispose();this.scatter=undefined
 }
 endSurvey(){
  this.endWalk()
  if(!this.survey)return
  this.survey.dispose()
  this.survey=undefined
  this.field.clear()
  this.flight=-1
  this.touching=false
  this.group.visible=false
  this.ground.visible=this.landscape.group.visible=this.stones.visible=true
 }
 // The near terrain is transparent at the port horizon. Bring the
 // moving patch in above it before the distant mesh is released.
 fadeField(weight:number){this.uniform.fade.value*=weight}
 update(f:Flight,filtering=1){
  const {s,d,e}=f
  if(this.travelling&&s.onGround){
   this.group.visible=true
   this.uniform.direction.value.copy(d.n)
   this.uniform.sunVec.value.copy(e.sunDir(d.id))
   this.uniform.tClock.value=f.clock*this.waveRate
   this.uniform.fade.value=1
   this.weather.update(d.id,true,d.water,f.clock,f.startCount)
   this.landscape.update(f,this)
   this.monolith.update(f,this,lunarAge(f),this.roamingField)
   return
  }
  if(f.port?.onChart&&s.onGround){
   this.monolith.group.visible=false
   if(this.moonbase)this.moonbase.visible=false
   // ImperialLanding draws the site and the actual terrain. Keep just
   // the EVA equipment and vehicle under the shared rotating frame.
   if(!this.survey?.matches(f.port,s.vehicle)){
    this.endSurvey()
    this.body=f.port.id
    this.water=false
    this.edge=outerChart
    this.datum=undefined
    const profile=groundProfile(d.id)
    this.uniform.planet.value=profile.kind
    this.uniform.hazeColor.value.set(profile.haze)
    this.uniform.fogDensity.value=profile.fog
    this.uniform.groundTint.value.set(d.b.color)
    this.uniform.sea.value=0
    this.uniform.coast.value=false
    this.uniform.patchOffset.value.set(0,0)
    this.landscape.lights.grTerrain.value=0
    this.level=0
    this.ground.visible=this.stones.visible=this.landscape.group.visible=false
    this.prints.group.visible=this.spray.visible=false
    if(this.drift)this.drift.visible=false
    this.survey=new PortSurvey(f.port,s.vehicle,this.field)
    this.survey.mount(this.group)
   }
   this.group.visible=true
   this.survey.align(this.group,s.p)
   return
  }
  if(this.survey)this.endSurvey()
  // Water detection starts at 28 km. Defer the two large land maps until
  // we know the approach crosses land, ahead of the 8.6 km surface fade.
  const approachLand=d.id==='earth'?d.alt<28000&&!d.water:d.alt<175000&&d.id!=='miller'
  if(!this.requested&&approachLand&&solid(d.id)&&!f.jump)this.preload()
  if(this.requested&&this.filtering!==filtering){
   this.filtering=filtering
   const target=smallDevice()?1:Math.min(6,filtering)
   for(const sampler of [this.uniform.lunar,this.uniform.stone]){
    const texture=sampler.value
    if(texture.anisotropy!==target){texture.anisotropy=target;texture.needsUpdate=true}
   }
  }
  const far=d.id==='earth'?8600:d.id==='mann'?8350:Math.min(22800,Math.max(45,d.b.r*.35))
  // Tie the transition to height above the actual terrain. An elevated
  // landing site (e.g. Olympus Mons) still needs a fully opaque surface.
  const altitude=irregular(d.id)||d.id==='earth'||d.id==='mars'?d.height:d.alt
  this.group.visible=!f.jump&&solid(d.id)&&altitude<far
  this.weather.update(d.id,this.group.visible,d.water,f.clock,f.startCount)
  if(!this.group.visible){this.touching=false;return}
  const axes=e.axes(d.id)
  const level=d.height<73?0:d.height<900?1:d.height<6700?2:3
  const unit=local(d.n,axes)
  const lunarDistance=d.id==='moon'?surfaceDistance(unit):Infinity
  const lunarPortTerrain=lunarDistance<(this.lunarPortTerrain?5250:4750)
  const drift=lunarPortTerrain?0:unit.distanceTo(this.localN)*d.base
  // Avoid rebuilding identical terrain at 73 m and again at contact.
  // A drifted site still needs the level pad centred under the feet.
  const touchdown=s.onGround&&!this.touching
  const aligned=this.landingGrid&&level<=1&&(touchdown||this.level!==level)&&drift<.65&&
   Math.abs((this.meshHeight?.(0,0)??Infinity)-d.ground)<.01
  if(aligned)this.level=level
  const settle=touchdown&&!aligned&&drift>.005&&(this.uniform.planet.value>=20||this.landingGrid)
  const shore=(d.id==='earth'||knownAir(d.id))&&d.water!==this.wetPatch
  if(d.id!==this.body||this.level!==level||this.flight!==f.startCount||this.landscape.needsSurvey(f)||shore||settle||
   this.lunarPortTerrain!==lunarPortTerrain||drift>Math.min([11,360,3600,24000][level],d.b.r*(level?.09:.022)))
   this.mesh(f,axes,level,lunarPortTerrain)
  this.touching=s.onGround
  const n=inertial(this.localN,axes),x=inertial(this.localE,axes),z=inertial(this.localS,axes)
  this.group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,n,z))
  this.group.position.copy(n).multiplyScalar(this.localAnchor.length()).sub(s.p)
  this.showLunarPort(f,axes,lunarDistance)
  // Transparent regolith is drawn after the opaque apron. At kilometre
  // ranges both can quantize to the same depth on mobile GPUs.
  this.groundMat.polygonOffset=lunarPortTerrain&&d.height>100
  this.groundMat.polygonOffsetUnits=4
  this.uniform.tClock.value=f.clock*this.waveRate
  this.prints.update(f.clock,f.startCount,s.onGround&&!d.water,this.weather.rain,this.weather.storm,this.driver)
  this.landscape.update(f,this)
  this.monolith.update(f,this,lunarAge(f))
  if(d.id==='miller'){
   const a=this.localAnchor
   this.uniform.tideField.value.w=millerWavePhase(a.x,a.y,a.z,e.time)
  }
  // The glacial canopy is rendered by the planetary atmosphere pass.
  // Fade the tangent patch before the observer enters the frozen deck.
  if(this.drift)this.drift.visible=false
  if(d.id==='mann'){
   this.uniform.iceHeight.value=d.alt
   this.uniform.iceCover.value=1-smooth(d.height,620,890)
   this.stones.visible=this.uniform.iceCover.value>.001
   const light=e.sunDir(d.id)
   this.uniform.iceSun.value.set(light.dot(x),light.dot(n),light.dot(z))
   this.uniform.iceEast.value.copy(x)
   if(d.height<190&&this.meshHeight){
    if(!this.drift){
     this.drift=new Spindrift(this.uniform.rocks.value,smallDevice())
     this.group.add(this.drift)
    }
    this.drift.update(f,this.meshHeight,this.uniform.patchOffset.value,this.uniform.iceSun.value)
   }
  }
  this.uniform.fade.value=1-smooth(altitude,d.id==='mann'?4650:far*.49,far)
  this.uniform.direction.value.copy(d.n)
  this.uniform.sunVec.value.copy(e.sunDir(d.id))
  const wet=s.onGround&&d.water,age=splashAge(f)
  this.uniform.floating.value=wet?smooth(age,0,.89):0
  const impact=this.uniform.splashWave.value.setScalar(0)
  if(wet&&f.splash&&age<6){
   const t=age*splashRate(d.gravity)
   const strength=.48+.51*clamp(Math.sqrt(f.splash.speed/3))
   const decay=Math.exp(-.59*t)*smooth(age,0,.16)*(1-smooth(age,4.6,6))
   impact.set(t,strength*decay,collarRadius(age))
  }
 }
}
