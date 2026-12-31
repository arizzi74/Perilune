import * as T from 'three'
import type {Flight} from '../sim/flight'
import {clamp,smooth,TAU,v} from '../sim/math'
import {Parts,type P} from './model'
import {shipMaterials,stencil,type ShipMaterials} from './starship-materials'
import {Raptors,ReactionJets,LandingLegs} from './starship-drive'

// Metres in the vehicle frame. The forward tip is at -26, the skirt at
// +26 and the leading surface during a belly-first return faces -Y.
const bodyRadius=4.5
const radius=(z:number)=>bodyRadius*Math.pow(1-Math.pow(1-clamp((z+26)/16),2),.67)
const boundary=(z:number)=>(1.475-.153*smooth(z,-16,-21))*smooth(z,-25.1,-21.5)
const radial=(a:number,r:number,z:number):P=>[r*Math.sin(a),r*Math.cos(a),z]
const range=(n:number)=>Array.from({length:n+1},(_,i)=>i/n)
type Vertex=[...P,number,number]

// Parameterized sheets preserve a continuous surface normal across panel
// seams. The UVs are arc length and longitudinal station, both in metres.
function sheet(p:Parts,material:T.Material,cols:number[],rows:number[],at:(u:number,t:number)=>Vertex,flip=false){
 const pos:number[]=[],uv:number[]=[],idx:number[]=[]
 const width=cols.length
 for(const [j,t] of rows.entries())for(const [i,u] of cols.entries()){
  const [x,y,z,s,v]=at(u,t)
  pos.push(x,y,z);uv.push(s,v)
  if(i&&j){
   const b=j*width+i,a=b-width-1
   if(flip)idx.push(a,a+1,b,a,b,b-1)
   else idx.push(a,b,a+1,a,b-1,b)
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 p.record(g,material)
}

function hull(p:Parts,m:ShipMaterials){
 const stations=range(36).map(t=>-26+t*t*16)
 for(let z=-9;z<25.86;z+=1.825)stations.push(z)
 stations.push(25.86)
 sheet(p,m.tiles,range(96),stations,(u,z)=>{
  const edge=boundary(z),a=(u-.5)*(TAU-2*edge)
  const r=radius(z)
  return [...radial(Math.PI+a,r,z),a*r,z]
 })
 sheet(p,m.alloy,range(80),stations.filter(z=>z>-25.25),(u,z)=>{
  const a=(u*2-1)*boundary(z),r=radius(z)-.024
  return [...radial(a,r,z),a*r,z]
 })
 for(const side of [-1,1]){
  sheet(p,m.seal,[0,1],stations.filter(z=>z>-25.25),(t,z)=>{
   const a=side*(boundary(z)-.015*t)
   return [...radial(a,radius(z)-.024*t,z),t,z]
  },side>0)
 }
 // The leeward payload door, its two guide rails and a curved stencil.
 const patch=(mat:T.Material,start:number,end:number,arc:number,lift:number)=>{
  sheet(p,mat,range(50),[0,1],(s,t)=>{
   const a=(s*2-1)*arc,z=start+(end-start)*t
   return [...radial(a,radius(z)-.024+lift,z),t,s]
  })
 }
 patch(m.graphite,-10.84,-9.61,.723,.015)
 patch(m.gunmetal,-10.78,-9.67,.705,.025)
 patch(m.steel,-10.68,-9.92,.687,.036)
 patch(m.carbon,-10.06,-9.88,.665,.044)
 patch(m.gunmetal,-10.66,-10.59,.66,.047)
 const mark=stencil()
 if(mark)patch(mark,-6.8,1.56,.155,.009)
 // Ring stiffeners remain visible behind the skirt at oblique angles.
 sheet(p,m.gunmetal,range(96),[22.74,25.89],(s,z)=>[...radial(s*TAU,4.36,z),s,z],true)
 p.tube([0,0,22.58],[0,0,22.76],4.4,m.graphite,72)
 p.record(new T.TorusGeometry(4.41,.09,8,96),m.steel,[0,0,25.91])
 p.rim([0,0,25.74],4.468,.027,m.graphite,undefined,96)
 p.rim([0,0,22.78],4.275,.11,m.gunmetal,undefined,72)
 for(let i=0;i<48;i++){
  const a=TAU*i/48
  p.box([.084,.13,2.96],radial(a,4.309,24.31),i%4?m.gunmetal:m.steel,0,[0,0,-a])
  p.box([.155,.16,.22],radial(a,4.286,25.74),m.gunmetal,0,[0,0,-a])
  if(i%2===0)p.tube(radial(a,1.26,22.77),radial(a,4.27,22.77),.075,m.gunmetal,7)
 }
 // Feed manifolds and service boxes in the sectors between the bells.
 for(const r of [2.41,3.83])p.rim([0,0,22.953],r,.086,m.steel,undefined,60)
 for(let i=0;i<6;i++){
  const a=Math.PI*.5+i*TAU/6
  p.box([.672,.948,.31],radial(a,3.513,23.05),m.gunmetal,.082,[0,0,-a])
  p.box([.502,.722,.084],radial(a,3.513,23.237),m.steel,0,[0,0,-a])
  for(const s of [-1,1]){
   p.tube(radial(a+s*.052,3.798,23.269),radial(a+s*.093,2.994,23.28),.073,m.graphite,7)
   p.tube(radial(a+s*.093,2.994,23.28),radial(a+s*.192,2.745,23.02),.063,m.bronze,7)
   p.tube(radial(a+s*.127,3.102,22.94),radial(a+s*.042,4.118,24.197),.064,m.steel,7)
  }
 }
 for(const z of [-8.795,5.804,16.76,22.224]){
  sheet(p,m.gunmetal,range(72),[z-.022,z+.022],(u,t)=>{
   const a=(u*2-1)*boundary(t)
   return [...radial(a,4.482,t),u,t]
  })
 }
}

function services(p:Parts,m:ShipMaterials){
 // External raceway, cable supports and the return pipes beside it.
 const box=(a:number,r:number,z:number,size:P,mat:T.Material,bevel=0)=>p.box(size,radial(a,r,z),mat,bevel,[0,0,-a])
 const main=-.84
 box(main,4.485,6.6,[.66,.08,34.42],m.graphite)
 box(main,4.53,6.57,[.53,.168,34.26],m.gunmetal,.08)
 box(main,4.609,6.68,[.443,.048,33.85],m.steel)
 for(const a of [main-.085,main+.085,.978]){
  const start=a>0?-7.63:-10.28
  const side=Math.sign(a-main)
  p.tube(radial(a,4.54,start),radial(a,4.54,21.98),.067,m.steel,9)
  p.tube(radial(a,4.54,21.98),radial(a+.12*side,4.54,22.95),.066,m.gunmetal,9)
  p.tube(radial(a+.12*side,4.54,22.95),radial(a+.12*side,4.34,23.33),.069,m.steel,9)
  for(let i=0;i<14;i++){
   const z=start+i*2.18
   box(a,4.536,z,[.188,.162,.09],m.gunmetal)
   if(i%4===0)box(a,4.57,z+.113,[.153,.103,.08],m.bronze)
  }
 }
 for(let i=0;i<16;i++){
  const z=21.28-i*2.046
  box(main,4.604,z,[.592,.09,.078],m.gunmetal)
  box(main,4.612,z+.065,[.588,.082,.038],m.steel)
 }
 for(const [a,z,r] of [[.55,-6.9,.45],[-.377,3.8,.345],[.208,18.22,.62],[.827,23.72,.473],[-.862,24.31,.53]]){
  // Keep the backs of the nested access covers at distinct depths.
  const disc=(depth:number,d:number,mat:T.Material)=>p.tube(radial(a,4.37+depth,z),radial(a,4.48+depth,z),d,mat,24)
  disc(.018,r,m.graphite);disc(.052,r*.9,m.steel);disc(.066,r*.69,m.gunmetal);disc(.074,r*.55,m.graphite)
  for(let i=0;i<10;i++){
   const t=i*TAU/10
   box(a+r*.18*Math.cos(t),4.531,z+r*.813*Math.sin(t),[.046,.028,.046],m.graphite)
  }
 }
 for(const a of [-1.063,1.063]){
  for(const z of [-10.2,15.92,22.36]){
   box(a,4.478,z,[.67,.104,.88],m.graphite,.05)
   box(a,4.55,z,[.54,.088,.74],m.gunmetal)
   for(let i=-1;i<=1;i++)box(a,4.6,z+.17*i,[.475,.058,.068],m.steel)
  }
 }
 for(let i=0;i<6;i++){
  const a=(i-2.5)*.216
  box(a,4.489,22.88,[.53,.099,.746],m.gunmetal,.04)
  box(a,4.544,22.89,[.442,.05,.616],m.steel)
  box(a,4.57,23.04,[.378,.04,.235],m.graphite)
 }
}

function haloTexture(){
 const dim=48,bytes=new Uint8Array(dim*dim*4)
 for(let i=0;i<dim*dim;i++){
  const r=Math.hypot((i%dim+.5)/dim-.5,(Math.floor(i/dim)+.5)/dim-.5)
  bytes.set([255,255,255,Math.round(255*Math.exp(-42*r*r))],i*4)
 }
 const t=new T.DataTexture(bytes,dim,dim)
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearFilter;t.needsUpdate=true
 return t
}

// The forward hinge follows the taper of the ogive and is offset toward
// the leeward side. Both pairs fold up around their own hinge axis.
function flap(parent:T.Group,hull:Parts,m:ShipMaterials,halo:T.Texture,side:number,fore:boolean){
 const mount=new T.Group(),hinge=new T.Group()
 mount.name=(fore?'Forward ':'Aft ')+(side<0?'port':'starboard')+' actuator'
 mount.position.set(side*(fore?3.215:4.485),fore?1.39:.24,fore?-20.14:12.61)
 mount.rotation.y=side*(fore?.148:0)
 mount.add(hinge);parent.add(mount)
 const length=fore?8.23:13.12,span=fore?2.78:4.025
 const fixed=new Parts(),blade=new Parts()
 const pt=(x:number,y:number,z:number):P=>[side*x,y,z]
 fixed.tube(pt(-.085,0,.24),pt(-.085,0,length-.15),fore?.33:.41,m.graphite,20)
 fixed.tube(pt(-.085,0,-.52),pt(-.085,0,.24),.036,m.gunmetal,20,fore?.331:.412)
 for(let i=0;i<6;i++){
  const start=.38+(length-.84)*i/6
  // Seat the inner sleeve behind the face of the steel collar.
  fixed.tube(pt(.028,.012,start+.065),pt(.028,.012,start+length*.11),fore?.347:.432,m.gunmetal,16)
  fixed.tube(pt(.028,.012,start),pt(.028,.012,start+.093),fore?.359:.445,m.steel,16)
 }
 // Bake all four stationary actuators into the existing hull batches.
 mount.updateMatrix()
 for(const [material,pieces] of fixed.parts)for(const piece of pieces){
  hull.record(piece.applyMatrix4(mount.matrix),material)
 }
 const profile=(s:number,t:number,top:boolean):Vertex=>{
  const lead=(fore?.483:.511)*s+.057*s**12
  const trail=1-(fore?.072:.031)*s-.048*s**20
  const x=.061+span*s,z=(lead+t*(trail-lead))*length
  const airfoil=Math.sqrt(Math.max(0,Math.sin(t*Math.PI)))*(1.36-.74*t)
  const height=(fore?.225:.277)*Math.sqrt(1-s**15)*(1-.29*s)*airfoil
  const y=(top?1:-1)*height
  return [side*x,y,z,x+16,z]
 }
 const widths=[0,.037,.12,.33,.60,.805,.89,.93,.966,.985,.995,1]
 const chords=[0,.004,.014,.032,.06,.097,.15,.23,.34,.47,.61,.725,.835,.911,.96,.985,.998,1]
 const top=(s:number,t:number)=>profile(s,t,true)
 const below=(s:number,t:number)=>profile(s,t,false)
 // Tile the windward face, leading edge, tip and trailing lip. Leave the
 // rounded dorsal face in brushed steel, with narrow stiffening beads.
 sheet(blade,m.tiles,widths,chords,below,side>0)
 sheet(blade,m.tiles,widths,chords.slice(0,6),top,side<0)
 sheet(blade,m.tiles,widths.slice(7),chords.slice(5,14),top,side<0)
 sheet(blade,m.tiles,widths,chords.slice(13),top,side<0)
 sheet(blade,m.alloy,widths.slice(0,8),chords.slice(5,14),top,side<0)
 const onTop=(s:number,t:number,lift:number):P=>{
  const [x,y,z]=top(s,t)
  return [x,y+lift,z]
 }
 for(const s of [.13,.885]){
  for(let k=5;k<13;k++)blade.tube(onTop(s,chords[k],.011),onTop(s,chords[k+1],.011),.029,m.steel,6,.026,true)
 }
 for(const t of [.22,.416,.603,.772]){
  for(const [a,b] of [[.136,.60],[.60,.886]])blade.tube(onTop(a,t,.006),onTop(b,t,.006),.022,m.steel,6,.022,true)
 }
 for(const t of [.27,.57,.811]){
  blade.box([.29,.108,fore?.445:.68],onTop(.104,t,.031),m.graphite,.039)
  blade.box([.221,.084,fore?.327:.57],onTop(.104,t,.062),m.steel)
 }
 const tip=onTop(1,.66,0)
 blade.ball(tip,fore?.072:.096,side<0?m.port:m.starboard)
 const light=new T.Sprite(new T.SpriteMaterial({map:halo,color:side<0?0xff301e:0x42ffb2,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))
 light.position.set(...tip);light.scale.setScalar(fore?.94:1.24)
 hinge.add(light)
 blade.finish(hinge)
 return {hinge,light,side,fore}
}

export class Starship{
 readonly group=new T.Group()
 private readonly materials=shipMaterials()
 private readonly engines:Raptors
 private readonly landing:LandingLegs
 private readonly jets:ReactionJets
 private readonly flaps:ReturnType<typeof flap>[]=[]
 private lastClock=-1
 private flightNumber=-1
 constructor(){
  const m=this.materials,p=new Parts(),halo=haloTexture()
  this.group.name='Starship'
  hull(p,m);services(p,m)
  this.jets=new ReactionJets(this.group,p,m)
  for(const side of [-1,1])for(const fore of [true,false]){
   this.flaps.push(flap(this.group,p,m,halo,side,fore))
  }
  p.finish(this.group)
  this.engines=new Raptors(this.group,m)
  // Sub-centimetre lines and markings receive shadows but don't need
  // their own depth pass. Keep the shell, control surfaces and bells.
  this.group.traverse(obj=>{
   if(obj instanceof T.Mesh)obj.castShadow=obj.material===m.alloy||obj.material===m.tiles||obj.material===m.gunmetal
  })
  this.landing=new LandingLegs(this.group,m)
 }
 update(f:Flight):void{
  const {s,d,clock}=f
  const dt=clock-this.lastClock
  const ease=f.startCount!==this.flightNumber||dt<0?1:1-Math.exp(-dt*5.2)
  this.lastClock=clock;this.flightNumber=f.startCount
  this.engines.update(f,ease);this.landing.update(s.gear);this.jets.update(f)
  const aero=smooth(d.pressure,120,6800)
  const slip=d.airspeed>1?d.flow.clone().applyQuaternion(s.q.clone().invert()).x/d.airspeed:0
  const roll=clamp(f.axes.z+.8*s.omega.z-.6*slip*aero,-1,1)
  const pitch=clamp(f.axes.x+.7*s.omega.x,-1,1)
  for(const {hinge,side,fore,light} of this.flaps){
   const trim=(fore?.23:.09)+s.shield*(fore?.15:.19)+aero*(fore?.24:.14)
   const fold=clamp(trim+.39*roll*side+.31*pitch*(fore?1:-1)+.19*side*f.axes.y,.038,1.22)
   hinge.rotation.z+=(side*fold-hinge.rotation.z)*ease
   light.material.opacity=fore?.58:.62+.38*smooth(Math.sin(clock*4.4),.84,.99)
  }
  const glow=smooth(s.skin,715,1600),flux=smooth(s.heat,2e5,2.5e6)
  const hot=glow*glow+.29*flux*(1-.38*s.shield)
  this.materials.tiles.emissive.setRGB(hot,hot*hot*.147,hot*hot*.024)
  this.materials.seal.emissive.setRGB(hot*.24,hot*hot*.029,hot*hot*.004)
 }
}
