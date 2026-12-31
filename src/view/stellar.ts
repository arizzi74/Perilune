import {signature,isImperialRegion} from '../imperium/orbits'
import * as T from 'three'
import {Flight} from '../sim/flight'
import {emitterLight} from '../sim/eclipse'
import {V,v,delta,LIGHT,TAU} from '../sim/math'
import {AU,B,Key,regionOf,Region} from '../sim/world'
import {isSurveyStar,isSurveyRegion,surveyRegions,surveySystems,SurveyRegion} from '../sim/survey'
import {stellarAppearance} from '../expedition/environment/stars'
import {GalacticSky,inertialToChart,chartStars} from '../expedition/environment/galactic-sky'
import {lightYear,position,unit} from '../expedition/galaxy/spatial'
import kerr from '../expedition/gravity/kerr.frag?raw'
import {isco} from '../expedition/gravity/model'
import {isHole} from '../sim/world'
import {CompactMotion} from './compact-motion'
import {LightPaths,rows} from './light-paths'
import {FallPaths} from './fall-paths'
import {kerrCenter,kerrContour} from './kerr-shadow'
import {Textures} from './assets'
import stellar from './stellar.frag?raw'
import lens from './black-hole.frag?raw'
import golden from './gargantua.frag?raw'
import caustics from './gargantua-fall.frag?raw'
import pulsar from './pulsar.frag?raw'
import screenVert from './screen.vert?raw'
import {stellarSource} from './programs.js'
import type {Galaxy} from '../expedition/deep/model'

const u=<Value>(value:Value)=>({value})
function stellarField(reg:SurveyRegion,i:number){
 return surveySystems[reg].members.filter(isSurveyStar).map((id,j)=>({
  id,seed:i*1.783+j*4.129,...stellarAppearance(id)
 }))
}
const stellarFields=new Map<SurveyRegion,ReturnType<typeof stellarField>>(surveyRegions.map((reg,i)=>[reg,stellarField(reg,i)]))
const keplerStars=(['k16a','k16dwarf'] as const).map((id,i)=>({id,seed:16.05+4.129*i,...stellarAppearance(id)}))
export class Stellar{
 spinning=false
 motion=false
 private boost=new CompactMotion()
 prepareMotion(f:Flight,dt:number){return this.boost.step(f,dt,this.motion)}
 observer?:{spin:number,beta:V,cycle:number,step:number}
 private relativistic=new Map<Region,T.Mesh<T.PlaneGeometry,T.ShaderMaterial>>()
 private paths?:LightPaths
 private portal?:LightPaths
 // Inverse observer radius for the active, static-frame optical model.
 // The WebGL lookup is filled lazily only when that backend draws the view.
 lensRadius=0
 private lensPreview=false
 private falling?:FallPaths
 private chart?:GalacticSky
 clearChart(){this.chart=undefined}
 hide(){
  this.lensRadius=0
  for(const m of this.meshes.values())m.visible=false
  for(const m of this.relativistic.values())m.visible=false
 }
 private uniforms
 private meshes=new Map<Region,T.Mesh<T.PlaneGeometry,T.ShaderMaterial>>()
 private shape=new T.PlaneGeometry(2,2)
 constructor(private scene:T.Scene,private ref:Record<string,T.IUniform>,maps:Textures){
  this.uniforms={
   localBeta:u(v()),pulseOffset:u(v()),kSpin:u(0),kEdge:u(6),kCycle:u(0),kStep:u(.106),
   paths:u<T.Texture|null>(null),angleRows:u(rows),milkyway:maps.values.milkyway,gas:u(maps.noise),
   toChart:u(inertialToChart()),chartSky:u<T.Texture>(maps.noise),eyeLY:u(v()),
   externalAxis:u(v(0,1)),externalSeed:u(0),
   starOne:u(new T.Vector4()),starTwo:u(new T.Vector4()),glareMask:u(new T.Vector2(1,1)),starsTint:u(v()),spin:u(v(0,1)),quiet:u(0),
   spectrumA:u(new T.Vector4()),spectrumB:u(new T.Vector4()),profileA:u(new T.Vector4()),profileB:u(new T.Vector4()),
   dustKind:u(0),dustEye:u(v()),
   fallCurves:u<T.Texture|null>(null),shadowAngle:u(0),diskCycle:u(0),diskRate:u(0),jetTime:u(0),
   kerrTable:u<T.Texture|null>(null),shadowShift:u(kerrCenter),outerRays:u<T.Texture|null>(null),
   plungeAge:u(0),plungeRate:u(1),scale:u(1),lum:u(1)
  }
 }
 evictRegion(code:Region){
  const m=this.meshes.get(code)
  if(!m||!code.startsWith('mw')&&!isImperialRegion(code))return
  for(const child of m.children)if(child instanceof T.Points){
   child.geometry.dispose();child.material.dispose()
  }
  this.scene.remove(m);m.material.dispose();this.meshes.delete(code)
  if(isSurveyRegion(code))stellarFields.delete(code)
 }
 update(f:Flight,eye:V,quiet:boolean,preview=false,host?:Galaxy){
  this.lensRadius=0
  const reg=regionOf(f.d.id)
  for(const [code,m] of this.meshes)m.visible=code===reg
  for(const m of this.relativistic.values())m.visible=false
  if(reg==='sol')return
  const gargantua=reg==='gargantua'
  const survey=isSurveyRegion(reg)
  const black=reg==='binary'||reg==='nucleus'||gargantua,psr=reg==='pulsar'
  const un=this.uniforms
  const trace=!f.jump&&!f.plunge&&isHole(f.d.id)&&f.d.r/f.d.b.r<5000&&(this.spinning||!!this.observer)
  const registry=trace?this.relativistic:this.meshes
  if(trace&&this.meshes.has(reg))this.meshes.get(reg)!.visible=false
  if(!registry.has(reg)){
   const generated=reg.startsWith('mw')&&!host
   const mat=new T.ShaderMaterial({
    defines:{REGION:survey?6:reg==='kepler'?1:reg==='binary'?2:psr?3:gargantua?5:4,CHARTED:generated?1:0,...(host?{EXTERNAL:1}:{})},
    transparent:!!host,premultipliedAlpha:!!host,
    uniforms:{...this.ref,...un},depthTest:false,depthWrite:false,
    vertexShader:screenVert,fragmentShader:stellarSource({stellar,kerr,lens,golden,caustics,pulsar},trace,black,gargantua,psr)
   })
   const m=new T.Mesh(this.shape,mat)
   m.frustumCulled=false;m.renderOrder=host?-1e6:-102
   if(black&&!trace)m.onBeforeRender=()=>{
    const inv=this.lensRadius
    if(!inv)return
    // Keep alternating arrival and departure observers separate at a jump.
    if(!this.lensPreview&&this.portal?.matches(inv)){
     const old=this.paths
     this.paths=this.portal;this.portal=old
    }
    const lens=this.lensPreview?(this.portal??=new LightPaths()):(this.paths??=new LightPaths())
    lens.update(inv)
    un.paths.value=lens.texture
   }
   if(generated){
    const address=Number(reg.slice(2))
    const p=position(address).multiplyScalar(.001)
    const near=Math.exp(-Math.abs(p.y)/.89-.047*Math.max(0,Math.hypot(p.x,p.z)-26))
    mat.uniforms.chartOrigin=u(new T.Vector4(p.x,p.y,p.z,near))
    m.add(chartStars(address,un))
    m.onBeforeRender=renderer=>{
     this.chart??=new GalacticSky(renderer,un.gas.value)
     un.chartSky.value=this.chart.view(address)
    }
   }
   registry.set(reg,m);this.scene.add(m)
  }
  registry.get(reg)!.visible=true
  if(host){
   un.externalAxis.value.copy(host.axis)
   un.externalSeed.value=(host.seed%123)*.1038
  }
  const beta=this.observer?.beta??(preview?undefined:this.boost.beta(f,this.motion))
  if(beta)un.localBeta.value.copy(beta)
  else un.localBeta.value.setScalar(0)
  const lamp=(id:Key,arr:T.Vector4)=>{
   const p=delta(f.e.get(id).p,eye)
   const r=Math.max(p.length(),B[id].r*1.00001)
   arr.set(p.x/r,p.y/r,p.z/r,B[id].r/r)
  }
  un.quiet.value=+quiet
  un.starsTint.value.set(.31,.44,.69)
  un.starTwo.value.set(0,0,0,0)
  if(survey||reg==='kepler'){
   if(reg.startsWith('mw'))un.eyeLY.value.copy(eye).divideScalar(lightYear)
   if(survey&&!stellarFields.has(reg))stellarFields.set(reg,stellarField(reg,(isImperialRegion(reg)?signature(reg):unit(Number(reg.slice(2)),191))*47))
   const [primary,secondary]=survey?stellarFields.get(reg)!:keplerStars
   const draw=(s:typeof primary,source:T.Vector4,color:T.Vector4,profile:T.Vector4)=>{
    lamp(s.id,source)
    color.set(s.tint.x,s.tint.y,s.tint.z,s.kind)
    profile.set(s.temperature,(f.time*B[s.id].spin)%TAU,s.active,s.seed)
   }
   // Paint the nearer photosphere last. A white dwarf can be closer
   // than its luminous companion despite having a much smaller disk.
   const reverse=secondary&&f.e.get(primary.id).p.distanceToSquared(eye)<f.e.get(secondary.id).p.distanceToSquared(eye)
   const first=reverse?secondary:primary,last=reverse?primary:secondary
   draw(first,un.starOne.value,un.spectrumA.value,un.profileA.value)
   if(last)draw(last,un.starTwo.value,un.spectrumB.value,un.profileB.value)
   un.glareMask.value.set(emitterLight(f.e,eye,first.id),last?emitterLight(f.e,eye,last.id):0)
   un.dustKind.value=reg==='betelgeuse'?1:reg==='betapic'?2:reg==='hr8799'?3:0
   un.dustEye.value.copy(eye).sub(f.e.get(primary.id).p).divideScalar(reg==='betelgeuse'?B[primary.id].r:AU)
  }else if(black){
   const hole=reg==='binary'?B.cygnus:gargantua?B.gargantua:B.quasar
   lamp(hole.id,un.starOne.value)
   if(reg==='binary')lamp('hde',un.starTwo.value)
   const fall=f.falling
   if(trace){
    const settings=this.observer
    // Stellar and nuclear spins are demonstration settings, not measured here.
    un.kSpin.value=settings?.spin??(reg==='binary'?.92:gargantua?.998:.75)
    un.kEdge.value=isco(un.kSpin.value)
    un.kCycle.value=settings?.cycle??(reg==='binary'?f.clock*2.35:f.time*LIGHT/(7.348469*hole.r))
    un.kStep.value=settings?.step??.099
    return
   }
   if(gargantua){
    un.kerrTable.value??=kerrContour()
    un.outerRays.value=(this.falling??=new FallPaths()).disk
    // Sample the cinematic layer on the same timeline as the trajectory.
    // The disk still uses geodesic proper time below.
    un.plungeAge.value=fall?.age??0
    un.plungeRate.value=f.playback
   }
   // Orbital phase at the ISCO, with the r^(-3/2) factor applied in
   // the shader. Cygnus's millisecond disk uses illustrative slow motion
   // outside free fall to prevent temporal aliasing and strobing.
   const age=fall?fall.properTime:f.time
   const omega=LIGHT/(Math.sqrt(54)*hole.r)
   un.diskCycle.value=reg==='binary'&&!fall?f.clock*2.35:age*omega
   un.diskRate.value=fall?omega*fall.rate:gargantua?omega*f.actualRate:0
   if(reg==='nucleus')un.diskRate.value=omega*f.actualRate
   un.jetTime.value=age*LIGHT/hole.r
   if(gargantua)un.starsTint.value.set(.29,.34,.47)
   else un.starsTint.value.set(.34,.38,.55)
   if(fall){
    const lens=this.falling??=new FallPaths()
    lens.update(fall.radiusRs)
    const n=f.d.n
    un.starOne.value.set(-n.x,-n.y,-n.z,1/fall.radiusRs)
    un.fallCurves.value=lens.curves
    un.paths.value=lens.disk
    un.shadowAngle.value=lens.shadow
    return
   }
   un.shadowAngle.value=0
   this.lensRadius=Math.min(.99,un.starOne.value.w)
   this.lensPreview=preview
   un.paths.value=null
  }else if(psr){
   lamp('lich',un.starOne.value)
   // Preserve the difference of two nearly parallel unit vectors in
   // double precision before uploading the offset to a long lens.
   const {x,y,z}=un.starOne.value
   un.pulseOffset.value.set(-x,-y,-z).add(this.ref.uLook.value)
   un.starsTint.value.set(.31,.38,.78)
  }
 }
}
