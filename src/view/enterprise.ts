import * as T from 'three'
import {clamp,smooth} from '../sim/math'
import type {Flight} from '../sim/flight'
import {glowTexture} from './aurora'
import {Skin} from './enterprise-geometry'
import {saucer} from './enterprise-saucer'
import {impulseExit,stardrive} from './enterprise-stardrive'
import {nacelles} from './enterprise-nacelles'

const inset=(units:number)=>({polygonOffset:true,polygonOffsetFactor:-.12,polygonOffsetUnits:-units})
const emission=(bias=0)=>new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,...(bias?inset(bias):{})})
const glow=(map:T.Texture,color:number)=>new T.SpriteMaterial({
 map,color,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,fog:false,
})

/** Galaxy-class starship in metres, with its bow on -Z and decks toward +Y. */
export class Enterprise{
 readonly group=new T.Group()
 private readonly impulse=emission()
 private readonly saucerImpulse=emission()
 private readonly collectors=emission()
 private readonly warp=emission(1)
 private readonly warpCore=emission(3)
 private readonly navDeflector=emission(2)
 private readonly exhaust=new T.Group()
 private readonly exhaustMaterial:T.MeshBasicMaterial
 private readonly impulseBloom:T.Sprite
 private readonly nacelleBloom:T.SpriteMaterial
 private readonly impulseLight=new T.PointLight(0xff9a5d,0,95,2)
 private readonly worldScale=new T.Vector3()
 private readonly reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')

 constructor(){
  const armor=new T.MeshPhysicalMaterial({
   color:0xffffff,metalness:.39,roughness:.36,clearcoat:.39,clearcoatRoughness:.35,vertexColors:true,
  })
  armor.name='Enterprise · pearl duranium'
  const fittings=armor.clone()
  fittings.setValues(inset(1))
  const ink=new T.MeshStandardMaterial({color:0xffffff,roughness:.61,metalness:.11,vertexColors:true,...inset(3)})
  const hull=new Skin(),details=new Skin(),windows=new Skin(),markings=new Skin(),aux=new Skin()
  const main=new Skin(),deflector=new Skin(),collectors=new Skin(),warp=new Skin(),warpCore=new Skin()
  this.group.name='USS Enterprise · NCC-1701-D'
  saucer(hull,details,windows,markings,aux)
  stardrive(hull,details,windows,deflector,main)
  nacelles(hull,windows,collectors,warp,warpCore)
  this.group.add(
   hull.mesh(armor,'Saucer, stardrive, pylons and nacelle pressure hulls',true),
   details.mesh(fittings,'Command decks, escape pods and window recesses'),
   windows.mesh(emission(2),'Observation windows and navigation lamps'),
   markings.mesh(ink,'U.S.S. ENTERPRISE · NCC-1701-D'),
   aux.mesh(this.saucerImpulse,'Saucer impulse engines'),
   main.mesh(this.impulse,'Main impulse manifold'),
   deflector.mesh(this.navDeflector,'Main navigational deflector'),
   collectors.mesh(this.collectors,'Bussard collectors'),
   warp.mesh(this.warp,'Warp field grilles'),
   warpCore.mesh(this.warpCore,'Warp field emitter filaments'),
  )
  const haze=glowTexture(false)
  this.nacelleBloom=glow(haze,0x68bbff)
  for(const s of [-1,1]){
   const halo=new T.Sprite(this.nacelleBloom)
   halo.position.set(s*152,30,192)
   halo.scale.set(43,38,1)
   halo.renderOrder=6
   this.group.add(halo)
  }
  this.exhaustMaterial=new T.MeshBasicMaterial({
   color:0xff7840,map:glowTexture(true),transparent:true,depthWrite:false,toneMapped:false,
   opacity:0,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true,
  })
  const ribbon=new T.PlaneGeometry(1,1)
  ribbon.rotateX(Math.PI/2);ribbon.translate(0,0,.5)
  this.exhaust.name='Impulse plasma exhaust'
  this.exhaust.position.set(...impulseExit)
  for(let i=0;i<3;i++){
   const sheet=new T.Mesh(ribbon,this.exhaustMaterial)
   sheet.scale.x=i===0?1:.48
   sheet.rotation.z=i===1?Math.PI/3:i===2?-Math.PI/3:0
   sheet.renderOrder=5
   this.exhaust.add(sheet)
  }
  this.impulseBloom=new T.Sprite(glow(haze,0xff7048))
  this.impulseBloom.position.set(0,12,67)
  this.impulseBloom.renderOrder=6
  this.impulseLight.position.set(0,13,71)
  this.group.add(this.exhaust,this.impulseBloom,this.impulseLight)
  this.updateDrive(0,0,0)
 }
 update(f:Pick<Flight,'s'|'clock'|'jump'>,testCoil=0){
  const phase=f.jump?.fraction??0
  const burn=clamp(f.s.burn),field=f.s.fieldSpeed>0
  const transit=clamp(f.jump?.intensity??0)*smooth(phase,0,.17)*smooth(phase,1,.78)
  const warp=Math.max(clamp(testCoil),transit,field?burn:0)
  this.updateDrive(field?0:Math.sqrt(burn),warp,this.reduced?.matches?0:f.clock)
 }
 private updateDrive(power:number,warp:number,time:number){
  const ripple=1+.025*Math.sin(time*8.2)
  this.impulse.color.setScalar(.78+2.35*power)
  this.saucerImpulse.color.setScalar(.26+.17*power)
  this.navDeflector.color.setScalar(.81+.87*warp+.08*power)
  this.collectors.color.setScalar(.88+.43*power+1.27*warp)
  this.warp.color.setScalar(.62+1.59*warp)
  this.warpCore.color.setScalar(.65+2.69*warp*ripple)
  this.nacelleBloom.opacity=.09*warp
  this.exhaust.visible=power>.003
  this.exhaust.scale.set(82-20*power,21-5*power,(30+110*power)*ripple)
  this.exhaustMaterial.opacity=.79*power
  this.impulseBloom.scale.set(54+23*power,22+10*power,1)
  this.impulseBloom.material.opacity=.13+.33*power
  // The inspection bay scales the flight model to its turntable. Match
  // the light's falloff to the scaled distances around the manifold.
  const scale=power?this.group.getWorldScale(this.worldScale).x:1
  this.impulseLight.distance=95*scale
  this.impulseLight.intensity=5400*power*scale*scale
 }
}
