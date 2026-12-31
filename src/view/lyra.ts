import * as T from 'three'
import {clamp,mix,smooth,TAU} from '../sim/math'
import {lyraFacets,lyraHull as seedHull} from '../sim/lyra-hull'
import type {Flight} from '../sim/flight'
import type {P} from './model'
import {glowTexture,Yard} from './aurora'

const gold=0xc5934a,honey=0xefd59d,ivory=0xf2e5c4,blush=0xb6abc1
const mauve=0x76617e,umber=0x423045,black=0x1b1529
const orchid=0xde9aff,flame=0xffd095,fire=0xff82b6
// The transverse ribs on the outer sail border both the pearl foil
// and the illuminated strip. Use pale gold so the thin metal doesn't
// blink dark as its projected width drops below a pixel.
const ribGold=0xe0a755
const sides=[-1,1]
const sailThickness=.78
const light=(tint=0xffffff)=>new T.MeshBasicMaterial({color:tint,vertexColors:true,toneMapped:false,side:T.DoubleSide})

/** The endpoints are curled toward the bow, while the membrane billows
 * into the flow. Tension ribs stay perpendicular to each local chord. */
function sailPoint(s:number,t:number,u:number,lift:number,index:number):P{
 const width=(index===0?39:19)*Math.sin(Math.PI*t)**.86+1
 const spread=index===0?75:58
 const x=18+spread*Math.sin(Math.PI*.5*t)-.19*u*width
 const fillet=Math.sin(t*Math.PI)*(index===0?9:-9)
 const y=(index===0?-8:10)+Math.sin(Math.PI*t)*lift+t*t*(index===0?21:-14)+u*(index===0?3:-4)
 const z=(index===0?82:92)-(index===0?194:154)*t+fillet+u*width
 return [s*x,y,z]
}

type SailPoint=(t:number,u:number)=>P
type Quad=[P,P,P,P]
type UV=[number,number]

function sailFrame(p:SailPoint,s:number,t:number,u:number){
 const tangent=new T.Vector3(...p(Math.min(1,t+.001),u)).sub(new T.Vector3(...p(Math.max(0,t-.001),u))).normalize()
 const chord=new T.Vector3(...p(t,.52)).sub(new T.Vector3(...p(t,-.52)))
 const inward=new T.Vector3().crossVectors(tangent,chord).normalize().multiplyScalar(s)
 return {inward,tangent}
}

function sailFace(yard:Yard,points:P[],tint:number,reverse:boolean){
 yard.face(reverse?[points[0],...points.slice(1).reverse()]:points,tint)
}

// Subdivide a faceted quad for inset coloring. Each piece stays on the
// original triangle, including tiles that straddle the facet diagonal.
function sailPaint(quad:Quad,skin:Yard,paint:Yard,base:number,accent:number,reverse:boolean,
                   along:number[],across:number[]){
 const [a,b,c,d]=quad.map(p=>new T.Vector3(...p))
 const point=([t,u]:UV):P=>new T.Vector3().addScaledVector(a,1-Math.max(t,u))
  .addScaledVector(b,Math.max(0,t-u)).addScaledVector(c,Math.min(t,u)).addScaledVector(d,Math.max(0,u-t)).toArray()
 for(let i=1;i<along.length;i++)for(let j=1;j<across.length;j++){
  const t0=along[i-1],t1=along[i],u0=across[j-1],u1=across[j]
  const tile:UV[]=[[t0,u0],[t1,u0],[t1,u1],[t0,u1]]
  const inset=i===2&&j===2
  for(const sign of sides){
   const polygon:UV[]=[]
   for(let k=0;k<4;k++){
    const p=tile[k],q=tile[(k+1)%4],a=sign*(p[0]-p[1]),b=sign*(q[0]-q[1])
    if(a>=0)polygon.push(p)
    if(a*b<0){const t=mix(p[0],q[0],a/(a-b));polygon.push([t,t])}
   }
   if(polygon.length>=3)sailFace(inset?paint:skin,polygon.map(point),inset?accent:base,reverse)
  }
 }
}

function sparSection(at:P,tangent:T.Vector3,inward:T.Vector3,width:number,height:number):Quad{
 const across=new T.Vector3().crossVectors(tangent,inward).normalize().multiplyScalar(width/2)
 const center=new T.Vector3(...at)
 const top=center.clone().addScaledVector(inward,(sailThickness-height)/2)
 const bottom=center.addScaledVector(inward,(sailThickness+height)/2)
 return [top.clone().sub(across).toArray(),top.add(across).toArray(),
  bottom.clone().add(across).toArray(),bottom.sub(across).toArray()]
}

function sparFaces(armor:Yard,light:Yard,[a,b,c,d]:Quad,[e,f,g,h]:Quad,tint:number,glow?:number){
 const top:Quad=[a,e,f,b]
 if(glow===undefined)armor.face(top,tint)
 else sailPaint(top,armor,light,tint,glow,false,[0,.06,.85,1],[0,.32,.68,1])
 armor.face([b,f,g,c],tint);armor.face([c,g,h,d],tint);armor.face([d,h,e,a],tint)
}

function sailEdge(p:SailPoint,s:number,edge:number,count:number,armor:Yard,light:Yard){
 const leading=edge<0
 const stations=Array.from({length:count+1},(_,i)=>{
  const t=i/count,{inward,tangent}=sailFrame(p,s,t,edge)
  return sparSection(p(t,edge),tangent,inward,mix(leading?1.46:1.33,.32,t),mix(leading?2.4:2.6,.9,t))
 })
 for(let i=0;i<count;i++){
  const tint=leading?gold:i%4?umber:honey
  sparFaces(armor,light,stations[i],stations[i+1],tint,leading&&i%3!==0?(i%4?flame:orchid):undefined)
 }
 armor.face(stations[0],leading?gold:honey)
 armor.face([...stations[count]].reverse(),leading?gold:umber)
}

function sails(s:number,armorMat:T.Material,sparMat:T.Material,veinMat:T.Material){
 const mantle=new T.Group(),skin=new Yard(),rib=new Yard(),light=new Yard()
 for(let layer=0;layer<2;layer++){
  const p=(t:number,u:number,lift=14)=>sailPoint(s,t,u,lift,layer)
  const count=21
  const lower=(t:number,u:number):P=>new T.Vector3(...p(t,u)).addScaledVector(sailFrame(p,s,t,u).inward,sailThickness).toArray()
  sailEdge(p,s,-.52,count,rib,light)
  sailEdge(p,s,.52,count,rib,light)
  for(let i=0;i<count;i++){
   const a=i/count,b=(i+1)/count
   const c0=p(a,-.52),c1=p(b,-.52),c2=p(b,.52),c3=p(a,.52)
   const facet:Quad=[c0,c1,c2,c3]
   const tint=layer===0?[ivory,honey,ivory,blush,ivory][i%5]:[honey,blush,mauve,ivory][i%4]
   if(i>2&&i<count-2){
    const accent=i%4===1?honey:i%3===0?blush:ivory
    sailPaint(facet,skin,skin,tint,accent,s>0,[0,.003*count,1-.004*count,1],
     [0,.08/1.04,(i%3===0?.86:.79)/1.04,1])
   }else sailFace(skin,facet,tint,s>0)
   sailFace(skin,[lower(a,-.52),lower(b,-.52),lower(b,.52),lower(a,.52)],i%3===0?gold:umber,s<0)
   if(i%2===0&&i!==0){
    const tangent=new T.Vector3(...c3).sub(new T.Vector3(...c0)).normalize()
    const cross=(u:number)=>sparSection(p(a,u),tangent,sailFrame(p,s,a,u).inward,.54,1.3)
    const first=cross(-.51),last=cross(.51),tint=layer===0?ribGold:mauve
    sparFaces(rib,light,first,last,tint,layer===0?(i%4===0?flame:orchid):flame)
    rib.face(first,tint);rib.face([...last].reverse(),tint)
   }
  }
  for(const t of [.20,.38,.56,.74,.92]){
   const edge=p(t,-.5),[x,y,z]=edge
   const a:P=[x,y+1,z+1],b:P=[x+s*4,y+1.5,z-4],c:P=[x+s*3.1,y-1.6,z+5.8]
   skin.face([a,b,c],honey)
   light.rod(a,b,.35,.34,orchid)
  }
  rib.rod([s*15,0,71],p(.24,-.05),4.6,4.6,umber)
  rib.rod([s*16,3,44],p(.40,.16),3.7,3.8,gold)
  light.rod([s*16,4.9,44],p(.40,.16,15.2),.36,.40,flame)
 }
 mantle.name=s>0?'Lyra starboard sail assembly':'Lyra port sail assembly'
 mantle.add(skin.mesh(armorMat,'Pearlescent electromagnetic sails',true),rib.mesh(sparMat,'Sail spars and foil edges',true),
  light.mesh(veinMat,'Sail waveguides'))
 return mantle
}

type Rim=[radius:number,depth:number,tint:number]

// Sweep a single section so the outer armor, shoulders, and lit rim meet
// along shared edges of the ring.
function ringShell(armor:Yard,veins:Yard,point:(a:number,r:number,d:number)=>P,rim:Rim[],count:number){
 const sections=Array.from({length:count},(_,i)=>rim.map(([r,d])=>point(i*TAU/count,r,d)))
 for(let i=0;i<count;i++){
  const a=sections[i],b=sections[(i+1)%count]
  for(let j=0;j<rim.length;j++){
   const next=(j+1)%rim.length,tint=rim[j][2]
   const yard=tint===orchid||tint===flame?veins:armor
   yard.face([a[j],b[j],b[next],a[next]],tint)
  }
 }
}

function heart(armor:Yard,veins:Yard){
 armor.loft(seedHull,[gold,ivory,ivory,honey,ivory,honey,gold,mauve,black,mauve,umber,black,umber,mauve,honey,ivory],lyraFacets)
 armor.loft([[-113.7,0,0,1.87,1.8],[-111.4,0,0,2.32,2.04],[-101.94,0,1,2.09,2.04]],[umber,gold,ivory],12)
 const collar=(a:number,r:number,d:number):P=>[r*Math.cos(a),r*Math.sin(a),-114+d]
 ringShell(armor,veins,collar,[
  [1.08,-.24,gold],[1.62,-.24,gold],[1.62,-.31,orchid],[1.86,-.31,orchid],
  [1.86,-.24,gold],[2.04,-.24,gold],[2.04,.57,gold],[1.08,.57,gold],
 ],16)
 for(let i=1;i<seedHull.length;i++){
  const a=seedHull[i-1][0],b=seedHull[i][0]
  for(const s of sides){
   const angle=s>0?.37:2.5
   armor.skin(seedHull,a+.6,b-.6,angle-.12,angle+.26,.74,mauve)
   for(let j=0;j<4;j++){
    const z=mix(a,b,(j+.5)/4),w=(b-a)*.084
    veins.skin(seedHull,z-w,z+w,angle,angle+.113,.93,j%3===0?flame:orchid)
   }
   const a0=s>0?.8:2.2
   armor.skin(seedHull,a+.64,b-.51,a0,a0+.11,.47,gold)
  }
 }
 // The forward observation nacelle hangs below the sail roots.
 const cab=[[ -96,0,1,2.1,2],[-84,0,4,4.8,4.2],[-73,0,8,7.8,5.3],[-55,0,10,10.6,4.2],[-35,0,8,9.1,3.8]] as typeof seedHull
 armor.loft(cab,[gold,honey,ivory,black,umber],12)
 for(const s of sides){
  const angle=s>0?.21:2.72
  armor.skin(cab,-73,-55,angle,angle+.27,.55,black)
  for(const z of [-71,-68,-65,-62,-59,-56])veins.skin(cab,z-.72,z+.78,angle+.044,angle+.22,.77,flame)
  for(const [a,b] of [[-69,-45],[-38,-19],[-6,21]])armor.skin(seedHull,a,b,s>0?.095:3.01,s>0?.132:3.05,.83,honey)
 }
 // Curved bands suspend the resonant core on opposite phases of a helix.
 for(let bank=0;bank<3;bank++){
  const centre=-32+bank*27
  const p=(a:number,r:number,d:number):P=>[r*Math.cos(a),r*Math.sin(a)*.70+1.2,centre+d+12*Math.sin(a+bank*.95)]
  ringShell(armor,veins,p,[
   [21.9,-1.12,gold],[23.84,-1.12,gold],[23.84,-1.16,orchid],[23.84,-1.47,orchid],
   [24.4,-1.47,orchid],[24.4,-1.16,gold],[24.4,-.54,umber],[25.8,-.54,umber],
   [25.8,.54,umber],[24.4,.54,gold],[24.4,1.16,flame],[24.4,1.45,flame],
   [23.96,1.45,flame],[23.96,1.16,gold],[23.96,1.12,gold],[21.9,1.12,gold],
  ],48)
  for(let i=0;i<6;i++){
   const a=(i+.41*bank)*TAU/6
   armor.rod(p(a,22.0,0),p(a,15.4,bank-1),1.5,1.22,umber)
  }
 }
 // A cluster of asymmetric sensor petals surrounds the head.
 for(const s of sides)for(let i=0;i<3;i++){
  const y=5+i*2.9,z=-89+8*i
  armor.loft([[z-13,s*(6+i),y,.7,.5],[z-5,s*(10+2*i),y,2.7,1.8],[z+6,s*(15+2.4*i),y,4.3,1.7],[z+13,s*(18+2.1*i),y,1.1,.4]],
   [honey,ivory,gold,umber],8)
  veins.rod([s*(8+i),y+2.05,z-8],[s*(17+2*i),y+2.2,z+7],.29,.43,orchid)
 }
}

function nozzle(armor:Yard,veins:Yard){
 for(const [z,r] of [[57,12],[71,16],[91,21],[111,25]]){
  const at=(a:number,w:number,d:number):P=>[Math.cos(a)*w,-3+Math.sin(a)*w*.77,z+d]
  const tint=z===111?orchid:flame
  ringShell(armor,veins,at,[
   [r-2.1,-.82,gold],[r,-.82,gold],[r,-.46,black],[r+1.12,-.46,black],
   [r+1.12,.46,black],[r,.46,gold],[r,.82,gold],[r-1.05,.82,gold],
   [r-1.05,.83,tint],[r-1.05,1.27,tint],[r-1.76,1.27,tint],
   [r-1.76,.83,gold],[r-1.76,.82,gold],[r-2.1,.82,gold],
  ],32)
  for(let i=0;i<10;i++){
   const a=(i+.22)*TAU/10
   armor.rod(at(a,r,1),at(a+.12,r*1.14,-7),1.02,1.2,umber)
  }
 }
 for(let i=0;i<8;i++){
  const a=(i+.45)*TAU/8
  const p=(r:number,z:number,u:number):P=>[Math.cos(a+u)*r,-3+Math.sin(a+u)*r*.77,z]
  armor.rod(p(16,66,0),p(23,104,.14),.81,1.27,gold)
  veins.rod(p(22.1,88,.13),p(25.6,110.2,.14),.33,.37,fire)
 }
}
export class Lyra{
 readonly group=new T.Group()
 private wings:T.Group[]=[]
 private readonly waveguides=light()
 private readonly sailLights=light()
 private readonly spars:T.MeshPhysicalMaterial
 private readonly field=light()
 private readonly plumeMaterial:T.MeshBasicMaterial
 private readonly plume=new T.Group()
 private readonly bloom:T.Sprite
 private readonly nozzleLamp=new T.PointLight(0xe49dff,0,66)
 private readonly reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 constructor(){
  const armorMat=new T.MeshPhysicalMaterial({color:0xffffff,metalness:.52,roughness:.33,vertexColors:true,
   side:T.DoubleSide,clearcoat:.24,clearcoatRoughness:.44})
  armorMat.name='Lyra · nacre composite'
  // Broaden highlights on the narrow, brushed edges independently of
  // the polished panels so they don't sparkle at grazing angles.
  const sparMat=this.spars=armorMat.clone()
  sparMat.name='Lyra · brushed spars';sparMat.roughness=.39;sparMat.metalness=.45
  // The WebGL basic material goes straight to the display. The native
  // film needs the light's full radiance before exposure and tone mapping.
  this.sailLights.name='Lyra · sail light guides'
  this.sailLights.userData.hdrGain=2.64
  const armor=new Yard(),veins=new Yard(),nozzleArmor=new Yard(),nozzleLight=new Yard()
  this.group.name='Lyra · Choir expedition vessel'
  heart(armor,veins);nozzle(nozzleArmor,nozzleLight)
  this.group.add(armor.mesh(armorMat,'Ceramic hull and resonant suspension bands',true),veins.mesh(this.waveguides,'Resonant sensors and window banks'),
   nozzleArmor.mesh(armorMat,'Magnetic nozzle rings',true),nozzleLight.mesh(this.field,'Magnetic throat filaments'))
  const shears=new T.PlaneGeometry(1,1)
  shears.rotateX(Math.PI*.5);shears.translate(0,0,.5)
  this.plumeMaterial=new T.MeshBasicMaterial({color:0xf6a7ff,map:glowTexture(true),transparent:true,opacity:.2,
   depthWrite:false,toneMapped:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true})
  for(let i=0;i<3;i++){
   const mesh=new T.Mesh(shears,this.plumeMaterial)
   mesh.rotation.z=i*Math.PI/3
   mesh.renderOrder=5;mesh.frustumCulled=false
   this.plume.add(mesh)
  }
  this.plume.position.set(0,-3,103)
  this.plume.name='Hydrogen plasma · magnetic expansion'
  this.bloom=new T.Sprite(new T.SpriteMaterial({map:glowTexture(false),color:0xdf86ff,
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
  this.bloom.position.set(0,-3,111);this.bloom.renderOrder=6
  this.nozzleLamp.position.set(0,-3,117)
  this.group.add(this.plume,this.bloom,this.nozzleLamp)
  for(const s of sides){
   const wing=sails(s,armorMat,sparMat,this.sailLights)
   this.wings.push(wing);this.group.add(wing)
   const node=new T.Sprite(new T.SpriteMaterial({map:this.bloom.material.map,color:0xffc7ba,
    transparent:true,opacity:.35,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}))
   node.position.set(s*90,14,-102);node.scale.setScalar(12)
   wing.add(node)
  }
 }
 update(f:Pick<Flight,'s'|'clock'|'jump'>,test=0){
  const power=Math.sqrt(clamp(f.s.burn)),phase=f.jump?.fraction??0
  const unfold=Math.max(test,smooth(phase,.035,.43)*(1-smooth(phase,.65,.995)))
  const clock=this.reduced?.matches?0:f.clock
  const current=.95+.05*Math.sin(10.3*clock)
  this.waveguides.color.setScalar(.79+.56*power+1.36*unfold)
  // The narrow conductors sit inside polished spars. Match their core
  // radiance to the lit metal so partial coverage doesn't cut a moving
  // dark line through the reflection. The windows keep their own level.
  // Under tension the thin edges expose their frosted coating. Broaden
  // the highlight as they deploy so a subpixel rib can't flash white.
  this.spars.roughness=mix(.39,.61,unfold)
  this.spars.metalness=mix(.45,.22,unfold)
  const level=1+.22*power+.52*unfold
  const coverage=mix(1,.75,unfold)
  this.sailLights.color.setScalar(level*coverage)
  this.sailLights.userData.hdrGain=2.64/coverage
  this.field.color.setScalar(.26+1.51*power+1.9*unfold)
  this.plume.visible=power>.003
  this.plume.scale.set(68-20*power,68-20*power,(65+165*power)*current)
  this.plumeMaterial.opacity=power*(.86+.12*current)
  this.bloom.scale.setScalar(45+59*power)
  this.bloom.material.opacity=.13+.33*power+.31*unfold
  this.nozzleLamp.intensity=55+7250*f.s.burn
  for(const [i,s] of sides.entries()){
   this.wings[i].rotation.z=s*mix(-.03,.22,unfold)
   this.wings[i].rotation.y=s*mix(0,-.17,unfold)
  }
 }
}
