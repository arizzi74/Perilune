import * as T from 'three'
import {clamp,mix,smooth,TAU} from '../sim/math'
import type {Flight} from '../sim/flight'
import {bevel,fullShell,plate,shell,SurfaceBatch,type P,type Ring,type Section} from './asterion-geometry'

const pearl=0xe6e1d3,pale=0xf5ebd6,bone=0xb1b5b8,champagne=0xc6b58f
const titanium=0x74828a, gunmetal=0x394659, shadow=0x202838, cobalt=0x28364c
const copper=0xb37049, rose=0xd4a37a, oxide=0x704b40
const cyan=0x63dcff, frost=0xc7f7ff, amber=0xffac58, warm=0xffdca3
const degree=Math.PI/180
const sides=[-1,1]

function surfaces(){
 return {
  ceramic:new SurfaceBatch(),metal:new SurfaceBatch(),copper:new SurfaceBatch(),
  frame:new SurfaceBatch(),glass:new SurfaceBatch(),lamps:new SurfaceBatch(),
 }
}
type Surfaces=ReturnType<typeof surfaces>
type Finish=keyof Surfaces

const physical=(name:string,roughness:number,metalness:number,clearcoat=0,clearcoatRoughness=.31)=>{
 const material=new T.MeshPhysicalMaterial({vertexColors:true,roughness,metalness,clearcoat,clearcoatRoughness})
 material.name='Asterion · '+name
 return material
}
const emitter=(name:string)=>{
 const material=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 material.name='Asterion · '+name
 return material
}
function finishes():Record<Finish,T.Material>{
 return {
  ceramic:physical('pearl ceramic',.36,.18,.42,.29),
  metal:physical('brushed titanium',.37,.64,.12),
  copper:physical('copper',.34,.72,.24),
  frame:physical('indigo graphite',.53,.39,.09),
  glass:physical('panoramic glazing',.21,.33,.92,.19),
  lamps:emitter('operational lighting'),
 }
}
function mount(parent:T.Group,batches:Surfaces,material:Record<Finish,T.Material>,label:string){
 for(const [key,batch] of Object.entries(batches) as [Finish,SurfaceBatch][]){
  if(!batch.empty)parent.add(batch.mesh(material[key],label+' · '+key,key!=='lamps'))
 }
}

const keelSections:Section[]=[
 [-84,0,-6.8,.24,.31],[-81,0,-6.8,1.5,1.19],[-75,0,-6.7,3.8,2.2],
 [-65,0,-6.5,5.25,2.55],[-56,0,-6.4,6.35,2.8],[-44,0,-6.2,7.65,4.0],
 [-33,0,-4.5,11.1,6.7],[-13,0,-1.7,12.2,9.1],[2,0,-.8,8.8,7.4],
 [19,0,-.2,9.1,7.8],[34,0,.4,12.9,9.2],[51,0,-.8,11.7,8.4],
 [68,0,-.9,7.8,5.1],[78,0,-.7,4.9,3.43],[84,0,-.8,2.09,1.65],
]
const keel=shell(keelSections,.88)
const bridge=shell([
 [-66.7,0,2.8,.38,.38],[-63.5,0,3.27,3.5,1.27],[-59,0,4.0,6.45,2.5],
 [-53.8,0,4.8,8.1,3.34],[-46.2,0,5.1,8.9,3.47],[-38,0,4.61,7.35,2.72],
 [-29,0,3.86,3.3,1.35],[-26,0,3.4,1.28,.88],
],.74)

function spindle(b:Surfaces){
 fullShell(b.frame,keel,-84,84,cobalt,68,44)
 const breaks=[-83.62,-75,-64,-49,-36,-21,-7,7,23,37,52,68,78,83.8]
 const stripes=[bone,pearl,pale,pearl,bone,champagne,pearl,bone,gunmetal,gunmetal,bone,pearl]
 for(let j=1;j<breaks.length;j++)for(let i=0;i<stripes.length;i++){
  const arc=TAU/stripes.length,offset=(j%3===0?.12:0)*arc
  const a=i*arc+offset,z0=breaks[j-1]+.16,z1=breaks[j]-.17
  const heel=i===8||i===9
  const carbon=heel&&j%3!==1
  const tint=j===1?(i%3===0?champagne:pearl):stripes[i]
  plate(carbon?b.frame:b.ceramic,keel,a+.009,a+arc-.009,z0,z1,.29,carbon?gunmetal:tint,.115,5,8)
 }
 // Longitudinal tooling marks, navigation lights, and louver banks.
 for(const s of sides){
  const upper=s>0?.55:Math.PI-.55
  const lower=s>0?-.41:Math.PI+.41
  for(const [z0,z1] of [[-76,-66],[-64,-49],[-46,-34],[-30,-12],[14,27],[51,67],[69,77]]){
   plate(b.metal,keel,lower-.038,lower+.038,z0,z1,.48,titanium,.25,3,7)
   plate(b.copper,keel,lower-.013,lower+.012,z0+.35,z1-.27,.59,rose,.22,2,7)
  }
  for(const z of [-71,-57,-34,-10,17,28,57,72]){
   for(let j=0;j<3;j++){
    const t=j*.66+z
    plate(b.frame,keel,upper-.036,upper+.07,t-.21,t+.21,.51,shadow,.19,2,4)
    plate(b.lamps,keel,upper-.022,upper+.043,t-.125,t+.125,.60,z<0?frost:warm,.17,2,4)
   }
  }
  for(const z of [-22,13,35,57]){
   const theta=s>0?-.82:Math.PI+.82
   plate(b.frame,keel,theta-.135,theta+.21,z-3.9,z+4.1,.53,shadow,.16,4,8)
   for(let j=0;j<8;j++){
    const station=z+(j-3.5)*.81
    plate(b.metal,keel,theta-.105,theta+.167,station-.13,station+.14,.71,j%3===1?titanium:gunmetal,.15,3,4)
   }
  }
 }
 for(const z of [-79,-38,3,29,76]){
  const at:Ring=(a,r,d)=>keel(a,z+d,r)
  b.metal.band(at,0,TAU,bevel(.38,0,.13,z===3?.62:.28),44,titanium)
  b.copper.band(at,0,TAU,bevel(.52,z===3?.31:0,.08,.08),44,z<0?champagne:copper)
 }
 // Flush-looking optical facets sit inside the pointed bow fairing.
 for(let i=0;i<6;i++){
  const angle=i*TAU/6+.19
  plate(b.frame,keel,angle-.18,angle+.18,-82.63,-79.75,.41,shadow,.21,4,7)
  plate(b.glass,keel,angle-.128,angle+.128,-82.44,-80.02,.50,0x344e62,.23,4,7)
  plate(b.lamps,keel,angle-.032,angle+.032,-81.68,-80.72,.57,frost,.24,2,5)
 }
 tail(b)
}

function cabin(b:Surfaces){
 fullShell(b.frame,bridge,-66.7,-26,shadow,36,44)
 const cladding=[[1.07,2.21,-52.7,-31],[2.22,3.02,-40,-27],[3.23,4.62,-64.7,-29],[4.63,6.13,-64.8,-29],
  [.14,1.06,-39,-27],[2.29,2.61,-62.7,-46],[-.14,-.095,-63.9,-28]] as const
 for(const [i,[a0,a1,z0,z1]] of cladding.entries()){
  plate(b.ceramic,bridge,a0,a1,z0,z1,.28,i%3===0?pale:pearl,.16,10,14)
 }
 // Forward-facing, raked panes with graphite mullions and recessed light.
 const banks=[
  [-.085,.47,-63.4,-40.5],[.49,1.01,-62.6,-53.9],[1.04,1.52,-61.5,-53.9],
  [1.61,2.09,-61.5,-53.9],[2.11,2.61,-62.6,-53.9],[2.64,3.22,-63.4,-40.5],
 ] as const
 for(const [i,[a0,a1,z0,z1]] of banks.entries()){
  const strip=i===0||i===5
  const count=strip?4:2
  for(let j=0;j<count;j++){
   const start=mix(z0,z1,j/count)+.18,end=mix(z0,z1,(j+1)/count)-.20
   plate(b.metal,bridge,a0,a1,start,end,.39,gunmetal,.18,7,7)
   plate(b.glass,bridge,a0+.023,a1-.023,start+.20,end-.20,.48,strip?0x305475:0x23415c,.19,7,7)
   const sill=strip&&i===5?a1-.059:a0+.059
   plate(b.lamps,bridge,sill-.022,sill+.022,start+.46,end-.46,.58,j%3===1?0x9fcee0:0xc2e7ed,.24,2,6)
  }
 }
 // The bridge hangs above the nose on two split yokes. Their feet run
 // into the graphite load frame at either end of the observation deck.
 for(const s of sides){
  const sweep=shell([
   [-64,s*1.35,-4.38,.65,.76],[-61.8,s*2.7,-2.62,.92,1.01],[-59,s*4.62,-.99,1.14,1.3],
   [-56,s*5.31,-.67,1.27,1.88],[-51,s*5.60,-1.58,1.26,1.16],[-47,s*5.35,-3.04,.75,1.47],
  ],.83)
  fullShell(b.metal,sweep,-64,-47,titanium,17,12)
  const rear=shell([
   [-42,s*6.2,-2.81,.65,1.19],[-38,s*5.81,.08,1.34,1.31],[-34,s*4.09,2.4,1.16,1.4],[-28,s*2.24,2.0,.62,1.83],
  ],.8)
  fullShell(b.ceramic,rear,-42,-28,bone,15,12)
  plate(b.copper,sweep,s>0?.37:2.70,s>0?.56:2.89,-62.8,-47.6,.16,copper,.21,3,10)
  const probe=shell([
   [-77,s*3.1,-7.3,.16,.12],[-70,s*7.7,-6.6,1.21,.7],[-59,s*10.4,-5.6,2.4,1.19],
   [-49,s*11.2,-4.8,2.5,1.6],[-37,s*8.15,-3.9,2.22,1.66],[-28,s*6.2,-3.6,.46,.39],
  ],.83)
  fullShell(b.ceramic,probe,-77,-28,pale,24,16)
  const a=s>0?.68:Math.PI-.68
  plate(b.metal,probe,a-.32,a+.34,-71,-40,.20,gunmetal,.21,5,14)
  plate(b.copper,probe,a-.048,a+.025,-69.8,-41,.29,rose,.2,2,12)
  for(const z of [-61,-54,-48])plate(b.lamps,probe,a+.12,a+.21,z-1.11,z+1.11,.34,cyan,.24,2,5)
 }
 dorsalHatch(b)
}

function dorsalHatch(b:Surfaces){
 const hatch:Ring=(a,r,d)=>[r*Math.cos(a),8.65+d,-44.3-r*Math.sin(a)]
 b.frame.band(hatch,0,TAU,bevel(1.43,-.055,.56,.14,.32),12,shadow)
 b.metal.band(hatch,0,TAU,bevel(1.68,.105,.15,.105,.32),12,titanium)
 b.ceramic.band(hatch,0,TAU,bevel(.77,.055,.67,.125,.32),12,champagne)
 b.ceramic.cap(Array.from({length:12},(_,i)=>hatch(i*TAU/12,1.31,.19)),champagne)
 for(let i=0;i<6;i++){
  const a=i*TAU/6+.3
  b.lamps.band(hatch,a,a+.17,bevel(1.53,.125,.052,.04,.32),2,warm)
 }
 b.frame.rod([-.57,8.85,-44.33],[.57,8.85,-44.33],.20,.12,gunmetal)
 for(const s of sides){
  const x=s*2.35
  b.copper.rod([x,8.54,-44.87],[x,8.54,-43.72],.13,.12,rose)
 }
}

function tail(b:Surfaces){
 // Flat rear capacitor stack, with three armored thermal chords.
 const collar:Ring=(a,r,d)=>[r*Math.cos(a),r*Math.sin(a)-.8,80+d]
 b.frame.band(collar,0,TAU,bevel(5.2,.19,.68,1.62),44,shadow)
 b.copper.band(collar,0,TAU,bevel(5.3,1.88,.46,.17),44,copper)
 b.lamps.band(collar,0,TAU,bevel(5.25,2.11,.25,.085),44,amber)
 b.metal.band(collar,0,TAU,bevel(4.41,2.23,.38,.54),44,gunmetal)
 for(let i=0;i<6;i++){
  const a=(i+.18)*TAU/6
  b.metal.band(collar,a-.045,a+.31,bevel(3.92,1.90,.77,.24,.31),6,gunmetal)
 }
 for(const angle of [26,146,266].map(a=>a*degree)){
  const s=Math.sin(angle),c=Math.cos(angle)
  const spine=shell([
   [10,c*7.6,s*6.5,.9,1.2],[23,c*11.7,s*10.6,2.8,2.3],[39,c*14.15,s*12.7,2.2,2.26],
   [56,c*14.6,s*13.0,1.42,1.52],[69,c*11.7,s*10.5,1.1,.96],[81.3,c*6.45,s*5.68,.7,.87],
  ],.82)
  fullShell(b.frame,spine,10,81.3,gunmetal,32,14)
  plate(b.ceramic,spine,angle-.66,angle+.66,20,68.8,.20,bone,.18,7,15)
  plate(b.copper,spine,angle-.40,angle+.36,22.2,63.4,.28,oxide,.11,5,15)
  for(const z of [27,32,37,42,47,52,57,62]){
   plate(b.metal,spine,angle-.46,angle+.45,z-.63,z+.62,.36,titanium,.2,5,5)
   plate(b.lamps,spine,angle-.28,angle+.29,z-.15,z+.17,.43,amber,.22,4,4)
  }
 }
}

function trimOptics(material:T.MeshBasicMaterial){
 const lights=new SurfaceBatch()
 const trimCell:Ring=(a,r,d)=>[r*Math.cos(a),r*Math.sin(a)-.8,81.97+d]
 for(let i=0;i<6;i++){
  const a=(i+.18)*TAU/6
  lights.band(trimCell,a,a+.26,bevel(3.88,.18,.43,.115,.39),5,cyan)
  lights.band(trimCell,a+.05,a+.21,bevel(3.91,.37,.31,.093,.37),4,frost)
 }
 return lights.mesh(material,'Aft trim-ion cells',false)
}

const glyphs:Record<string,[number,number][][]>={
 A:[[[0,0],[.5,1],[1,0]],[[.19,.4],[.81,.4]]],
 S:[[[1,.99],[.19,.99],[0,.8],[0,.58],[.18,.5],[.78,.5],[1,.35],[1,.16],[.83,.01],[0,.01]]],
 T:[[[0,1],[1,1]],[[.5,1],[.5,0]]],
 E:[[[1,1],[0,1],[0,0],[1,0]],[[0,.51],[.78,.51]]],
 R:[[[0,0],[0,1],[.74,1],[1,.79],[1,.67],[.76,.49],[0,.49]],[[.52,.49],[1,0]]],
 I:[[[.5,0],[.5,1]]],
 O:[[[.18,0],[0,.18],[0,.82],[.18,1],[.81,1],[1,.82],[1,.18],[.81,0],[.18,0]]],
 N:[[[0,0],[0,1],[1,0],[1,1]]],
}
function registry(b:Surfaces){
 const marking=(angle:number,side:number)=>{
  for(const [i,glyph] of [...'ASTERION'].entries())for(const path of glyphs[glyph])for(let j=1;j<path.length;j++){
   const [x0,y0]=path[j-1],[x1,y1]=path[j]
   const at=(x:number,y:number):P=>keel(angle+side*(y-.5)*.248,-24-side*(i*2.62+x*1.72-10.0),.48)
   b.frame.rod(at(x0,y0),at(x1,y1),.18,.18,0x27364a)
  }
 }
 marking(.39,1);marking(Math.PI-.39,-1)
}

type Crown={label:string,base:number,number:number,phase:number,aft:boolean,anchors:number[]}
const fore:Crown={label:'Forward compression crown',base:-24,number:8,phase:.16,aft:false,anchors:[35,150,279]}
const aft:Crown={label:'Aft expansion crown',base:45,number:10,phase:.045,aft:true,anchors:[10,177,261]}
const carriageRadius=(spec:Crown)=>spec.aft?44.7:36.4
const carriageStation=(spec:Crown)=>spec.aft?64:-39
const aspect=(spec:Crown)=>spec.aft?.945:.932
const crownHeight=(spec:Crown)=>spec.aft?-.94:.65
function rim(spec:Crown):Ring{
 return (angle,radial,axial):P=>{
  const c=Math.cos(angle),s=Math.sin(angle)
  const r=spec.aft?
   Math.min(57.32,56.15+1.45*Math.cos(2*angle-.12)+.9*Math.cos(3*angle-.4)+.48*Math.sin(angle+.2)):
   46.7+2.35*Math.cos(3*angle+.93)+1.62*Math.cos(2*angle-.44)
  const z=spec.base+(spec.aft?7.2:-10.6)*c+4.9*Math.sin(2*angle+.38)+1.55*Math.cos(3*angle+.2)
  return [c*(r+radial),s*(r+radial)*aspect(spec)+crownHeight(spec),z+axial]
 }
}

function yokes(b:Surfaces,spec:Crown,at:Ring){
 const side=spec.aft?1:-1
 for(const [i,degreeAngle] of spec.anchors.entries()){
  const angle=degreeAngle*degree
  const span=(u:number,v:number,pad=0):P=>{
   const round=v*TAU,body=smooth(u,0,1),theta=angle+(1-u)**1.17*(i===1?-.22:.23)*side
   const footprint=mix(4.8,spec.aft?56:47,u)
   const ring=at(angle,-.25,side*.4)
   const radial=Math.hypot(ring[0],(ring[1]-crownHeight(spec))/aspect(spec))
   const r=footprint+(radial-(spec.aft?56:47))*u+Math.sin(Math.PI*u)*.88
   const z=mix(spec.base-side*21.7,ring[2],body)+side*10*Math.sin(Math.PI*u)*u
   const w=mix(3.92,2.48,u)+(i===2?2.16:1.26)*Math.sin(Math.PI*u)
   const h=mix(5.2,1.47,u)+3.25*Math.sin(Math.PI*u)**1.7
   const lateral=Math.cos(round)*(w+pad)
   return [r*Math.cos(theta)-lateral*Math.sin(theta),
    r*Math.sin(theta)*aspect(spec)+crownHeight(spec)+lateral*Math.cos(theta),
    z+(h+pad)*Math.sin(round)]
  }
  // The winding is the same at each arm, independently of its sector.
  b.frame.surface((u,v)=>span(v,u),22,24,gunmetal)
  b.frame.cap(Array.from({length:22},(_,j)=>span(0,j/22)).reverse(),gunmetal)
  b.frame.cap(Array.from({length:22},(_,j)=>span(1,j/22)),gunmetal)
  b.ceramic.surface((u,v)=>span(mix(.22,.982,v),mix(-.15,.42,u),.21),12,21,i===2?bone:pearl)
  b.ceramic.surface((u,v)=>span(mix(.215,.973,v),mix(.53,.87,u),.24),9,22,champagne)
  b.metal.surface((u,v)=>span(mix(.043,.971,v),mix(.426,.51,u),.28),4,22,titanium)
  b.copper.surface((u,v)=>span(mix(.208,.989,v),mix(.105,.139,u),.34),2,22,rose)
  b.metal.surface((u,v)=>span(mix(.085,.213,v),u,.22),22,9,titanium)
  b.copper.surface((u,v)=>span(mix(.195,.204,v),u,.33),22,3,copper)
  for(const u of [.25,.41,.58,.75,.9]){
   b.lamps.surface((a,v)=>span(mix(u,u+.033,v),mix(.235,.285,a),.36),4,4,spec.aft?warm:frost)
   b.metal.surface((a,v)=>span(mix(u-.014,u+.027,v),mix(.29,.348,a),.27),4,4,titanium)
  }
  const end=at(angle+side*.053,-.14,side*1)
  b.metal.rod(at(angle-.057,-.38,side*1),end,1.65,1.52,titanium)
  b.copper.band(at,angle-.061,angle+.061,bevel(.88,side*1.26,.36,.33),7,copper)
 }
}

// Short swept stator arms locate the rotor with magnetic pole shoes. The
// shoe stops outside the rotor envelope and leaves an axial play window.
function suspension(b:Surfaces,spec:Crown,at:Ring){
 const r0=carriageRadius(spec),z0=carriageStation(spec),aspectY=aspect(spec),y0=crownHeight(spec)
 const polarity=spec.aft?1:-1
 for(const [i,anchor] of spec.anchors.entries()){
  const a0=(anchor+(i===1?-15:15))*degree
  const p=at(a0,.75,0),radius=Math.hypot(p[0],(p[1]-y0)/aspectY)
  const frame=(u:number,v:number,pad=0):P=>{
   const a=a0+polarity*.064*u+Math.sin(Math.PI*u)*.059
   const r=mix(radius,r0+2.10,smooth(u))
   const dt=(mix(2.15,1.09,u)+pad)*Math.cos(-v*TAU)
   const dz=(mix(2.24,2.72,u)+pad)*Math.sin(-v*TAU)
   const z=mix(p[2],z0-polarity*.66,u)
   return [r*Math.cos(a)-dt*Math.sin(a),y0+r*Math.sin(a)*aspectY+dt*Math.cos(a),z+dz]
  }
  b.frame.surface((u,v)=>frame(v,u),12,12,gunmetal)
  b.frame.cap(Array.from({length:12},(_,k)=>frame(0,k/12)).reverse(),gunmetal)
  b.frame.cap(Array.from({length:12},(_,k)=>frame(1,k/12)),gunmetal)
  b.metal.surface((u,v)=>frame(mix(.05,.95,v),mix(.12,.64,u),.16),8,12,titanium)
  b.copper.surface((u,v)=>frame(mix(.25,.87,v),mix(.31,.38,u),.26),4,9,copper)
  const shoe:Ring=(a,r,d)=>{
   const theta=a0+polarity*.064+a
   return [(r0+r)*Math.cos(theta),y0+(r0+r)*Math.sin(theta)*aspectY,z0+d]
  }
  b.metal.band(shoe,-.051,.051,bevel(1.63,-polarity*.34,.68,2.81,.32),8,gunmetal)
  b.copper.band(shoe,-.044,.044,bevel(1.13,-polarity*.34,.22,2.47,.36),8,copper)
  b.lamps.band(shoe,-.032,.032,bevel(.90,-polarity*1.1,.089,.37,.31),7,spec.aft?amber:cyan)
 }
}

function crown(b:Surfaces,spec:Crown,at:Ring){
 yokes(b,spec,at)
 suspension(b,spec,at)
 const side=spec.aft?1:-1
 const tint=spec.aft?amber:cyan,high=spec.aft?warm:frost
 // The continuous ring is a thin load-bearing vacuum race. Larger
 // ceramic segments sit on its outside, without hiding the inner rail.
 b.frame.band(at,0,TAU,bevel(0,0,1.28,1.61),132,shadow)
 b.metal.band(at,0,TAU,bevel(-1.04,-1.54,.27,.25),132,gunmetal)
 b.metal.band(at,0,TAU,bevel(-1.04,1.54,.27,.25),132,titanium)
 const split=TAU/spec.number
 for(let i=0;i<spec.number;i++){
  const start=spec.phase+i*split,end=start+split,mid=(start+end)*.5
  const a=start+.022,z=end-.025
  const envelope:Ring=(theta,r,d)=>{
   const q=clamp((theta-start)/split)
   const flare=Math.sin(Math.PI*q)**1.36
   const axial=side*(.8*Math.sin(TAU*q)+1.4*flare)
   return at(theta,r+(r>0?.96*flare:0),d+axial)
  }
  const w=spec.aft?1.79:2.12
  b.metal.band(envelope,a,z,bevel(.71,0,w,2.59,.48),12,titanium)
  b.ceramic.band(envelope,a+.012,z-.009,bevel(1.38,-side*.19,w-.58,2.05,.48),12,i%3===0?bone:pearl)
  b.ceramic.band(envelope,start+.081,start+split*.39,bevel(1.80,side*.97,w-.85,1.20,.46),8,pale)
  b.copper.band(envelope,start+.037,end-.044,bevel(.24,side*2.48,.61,.18,.35),12,copper)
  b.metal.band(envelope,start+.044,end-.044,bevel(-.72,-side*2.34,.49,.28,.35),12,gunmetal)
  b.metal.band(envelope,a+.043,z-.03,bevel(3.04,side*.53,.22,.46,.39),12,gunmetal)
  for(const [u,v] of [[a+.067,mid-.023],[mid+.026,z-.062]]){
   b.lamps.band(envelope,u,v,bevel(3.29,side*.53,.13,.24,.35),8,tint)
  }
  b.copper.band(at,start-.016,start+.017,bevel(.32,0,1.96,2.6,.35),4,oxide)
  b.metal.band(at,mid-.023,mid+.026,bevel(2.40,-side*1.43,.57,.53,.42),4,titanium)
  for(let j=0;j<8;j++){
   const u=mix(start+.068,end-.066,j/8),v=u+split*.081
   const bend:Ring=(angle,r,d)=>at(angle,r,d+side*.46*Math.cos(j*.88))
   b.frame.band(bend,u,v,bevel(-2.01,side*.32,1.12,1.49,.43),4,shadow)
   b.copper.band(bend,u+.004,v-.003,bevel(-2.80,side*.45,.45,1.43,.49),4,j%3===0?rose:oxide)
   b.lamps.band(bend,u+.008,v-.007,bevel(-3.22,side*.50,.23,.79,.43),4,j%2===0?tint:high)
   if(j===0||j===3||j===6){
    b.lamps.band(envelope,u+.002,v-.008,bevel(1.28,side*2.61,.39,.122,.29),4,high)
    b.metal.band(envelope,u+.01,v-.02,bevel(3.21,-side*.07,.30,.39,.36),3,i%4===0?copper:titanium)
   }
  }
 }
}

function race(spec:Crown,material:Record<Finish,T.Material>,excited:T.MeshBasicMaterial){
 const group=new T.Group()
 group.position.set(0,crownHeight(spec),carriageStation(spec))
 group.scale.y=aspect(spec)
 group.name=spec.aft?'Aft phase carriage':'Forward phase carriage'
 const carriage=new T.Group()
 carriage.name=spec.label+' · rotary bearing'
 group.add(carriage)
 const b=surfaces(),hot=new SurfaceBatch(),r=carriageRadius(spec)
 const side=spec.aft?1:-1
 const section:Ring=(angle,radial,axial)=>[
  (r+radial)*Math.cos(angle),(r+radial)*Math.sin(angle),axial+.9*Math.sin(angle*3+side)
 ]
 b.frame.band(section,0,TAU,bevel(0,0,.42,.53),100,gunmetal)
 b.copper.band(section,0,TAU,bevel(.14,-side*.51,.17,.13),100,copper)
 for(let i=0;i<6;i++){
  const angle=(i+.28)*TAU/6
  b.metal.band(section,angle,angle+.59,bevel(-.39,side*.18,.63,.94,.46),11,titanium)
  b.ceramic.band(section,angle+.034,angle+.4,bevel(-.29,side*.39,.49,.62,.48),7,champagne)
  hot.band(section,angle+.05,angle+.48,bevel(-.97,side*.12,.17,.41),9,spec.aft?amber:cyan)
  for(let j=0;j<3;j++){
   const a=angle+.41+j*.065
   hot.band(section,a,a+.029,bevel(.205,side*1.0,.21,.115),3,spec.aft?warm:frost)
  }
 }
 mount(carriage,b,material,'Phase carriage')
 carriage.add(hot.mesh(excited,'Carriage priming rails',false))
 return {group,carriage}
}

/** Curved sheets of low radiance around the phase carriage. Vertex alpha
 * falls off along each side, so the visible field has soft edges in 3D. */
function fringingField(spec:Crown){
 const group=new T.Group()
 group.name=spec.label+' · field fringe'
 const tint=new T.Color(spec.aft?0xff963a:0x48cdff)
 const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,
  blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,forceSinglePass:true})
 material.name='Asterion · field fringe'
 const pos:number[]=[],colors:number[]=[],indices:number[]=[]
 const radius=spec.aft?47.0:38.5,side=spec.aft?1:-1
 for(let strand=0;strand<6;strand++){
  const count=24,index=pos.length/3,start=(strand+.15)*TAU/6,arc=.48+strand%3*.055
  for(let i=0;i<=count;i++)for(let j=0;j<5;j++){
   const t=i/count,v=(j-2)/2,angle=start+arc*t,r=radius+1.13*v+Math.sin(Math.PI*t)*.41
   pos.push(r*Math.cos(angle),r*Math.sin(angle),side*(2.9+3.68*t+v*1.86))
   colors.push(tint.r,tint.g,tint.b,Math.sin(Math.PI*t)**1.02*(1-v*v)**1.7)
   if(i<count&&j<4){
    const p=index+i*5+j
    indices.push(p,p+1,p+6,p,p+6,p+5)
   }
  }
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,4))
 geometry.setIndex(indices)
 geometry.computeVertexNormals()
 geometry.computeBoundingSphere()
 const mesh=new T.Mesh(geometry,material)
 mesh.renderOrder=5
 group.add(mesh)
 return {group,material}
}

export class Asterion{
 readonly group=new T.Group()
 private readonly electrodes=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 private readonly trim=emitter('trim-ion cells')
 private readonly compression
 private readonly expansion
 private readonly reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')

 constructor(){
  this.group.name='Asterion · Alcubierre survey vessel'
  this.electrodes.name='Asterion · field electrodes'
  const material=finishes(),body=surfaces()
  spindle(body);cabin(body);registry(body)
  mount(this.group,body,material,'Spindle and suspended observation deck')
  this.group.add(trimOptics(this.trim))
  const assembly=(spec:Crown)=>{
   const support=surfaces(),stator=new T.Group()
   stator.name=spec.label
   crown(support,spec,rim(spec))
   mount(stator,support,{...material,lamps:this.electrodes},spec.label)
   const rotor=race(spec,material,this.electrodes)
   const fringe=fringingField(spec)
   rotor.group.add(fringe.group)
   this.group.add(stator,rotor.group)
   return {rotor,fringe}
  }
  this.compression=assembly(fore)
  this.expansion=assembly(aft)
  this.charge(0,0,0)
  this.trim.color.setScalar(.29)
 }

 update(f:Pick<Flight,'s'|'clock'|'jump'>,testCoil=0){
  const burn=clamp(f.s.burn),heat=clamp(f.s.driveHeat)
  const fold=f.jump?.intensity??0,fraction=f.jump?.fraction??0
  const translating=f.s.fieldSpeed>0
  const charge=Math.max(clamp(testCoil),translating?burn:0,fold)
  this.charge(charge,this.reduced?.matches?0:f.clock,fraction)
  this.trim.color.setScalar(.29+(translating?0:1.75*smooth(burn))+.11*heat)
 }

 private charge(charge:number,clock:number,fraction:number){
  const reduced=this.reduced?.matches??false
  const locked=smooth(charge,.08,.76)
  const pulse=reduced?1:.969+.031*Math.cos(clock*3.8+fraction*TAU)
  this.electrodes.color.setScalar(.78+2.27*locked*pulse)
  for(const [i,{rotor,fringe}] of [this.compression,this.expansion].entries()){
   const sense=i===0?1:-1
   const mechanical=sense*locked*(.25+(reduced?0:.16*Math.sin(clock*.58)))
   rotor.carriage.rotation.z=sense*.13+mechanical
   rotor.group.position.z=carriageStation(i===0?fore:aft)+sense*locked*1.42
   fringe.group.rotation.z=sense*(.32-.39*locked-.45*clock)
   fringe.group.visible=locked>.015
   fringe.material.opacity=locked*.6*pulse
  }
 }
}
