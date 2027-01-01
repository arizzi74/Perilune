import * as T from 'three'
import {clamp,Q,TAU,v,type V} from '../../sim/math'
import {lyraRoof} from '../../sim/lyra-hull'
import {Parts,type P,standard} from '../../view/model'
import {isDuneVehicle,vehicles,type DuneVehicle,type VehicleId} from '../../sim/vehicles'
import {serviceDeck,shipExclusion} from '../../sim/imperial-hulls'
import type {Surface} from '../../view/surface'
import type {Finishes} from './finish'
import {hatch,hatchNormal,type Suit} from './motion'
import {evaShipRadius} from './variant-hulls'
import {systemsList,componentNames,type Component} from '../survival'

const horizontal:P=[-Math.PI/2,0,0]
const unitY=v(0,1),unitZ=v(0,0,1)
type Station={point:V,normal:V,system:Component,label:string,hardware:T.Group,bracket:T.Group}
type SocketFitting=[point:P,normal?:P]

// Panel origins and outward normals, measured in ship coordinates. The
// panel cases clear the outer skin while their brackets seat into the shell.
const sockets={
 viper:[
  [[0,1.203,4.23],[0,.992,.123]],[[-1.60,.31,2.60],[-.918,.397,0]],
  [[1.60,.31,2.60],[.918,.397,0]],[[.05,.41,-3.18],[0,.977,-.212]],
  [[-.92,.495,-.54],[-.849,.529,0]],[[.92,.495,-.54],[.849,.529,0]],
 ],
 pl01:[
  [[0,2.19,3.85]],[[-3.056,1.447,-1.602],[.022,.999,.035]],
  [[3.056,1.447,-1.602],[-.022,.999,.035]],[[0,.939,-8.468],[0,.976,-.218]],
  [[0,2.361,-3.925],[0,.995,-.099]],[[0,2.246,.017],[0,.999,.034]],
 ],
 eagle:[
  [[0,2.095,-.7]],[[-1.994,-.087,-1.027],[-.992,0,-.126]],
  [[1.994,-.087,-1.027],[.992,0,-.126]],[[2.146,-.974,1],[.924,-.383,0]],
  [[-2.153,.957,1],[-.924,.383,0]],[[2.153,.957,1],[.924,.383,0]],
 ],
 dragon:[
  [[0,2.141,2.76]],[[-2.082,.594,.531],[-.961,.277,-.002]],
  [[2.082,.594,.531],[.961,.277,-.002]],[[0,2.016,-1.616],[0,.981,-.194]],
  [[-2.093,.071,-1.227],[-.98,.021,-.199]],[[2.093,.071,-1.227],[.98,.021,-.199]],
 ],
 soyuz:[
  [[0,1.45,1.768],[0,1,-.029]],[[-1.252,.045,-.236],[-.99,.029,-.138]],
  [[1.252,.045,-.236],[.99,.029,-.138]],[[0,1.293,-2.778],[0,.936,-.352]],
  [[-1.056,.929,-2.095],[-.747,.665,.02]],[[1.056,.929,-2.095],[.747,.665,.02]],
 ],
 apollo:[
  [[0,2.181,2.25]],[[-1.869,1.122,.59],[-.857,.515,0]],
  [[1.869,1.122,.59],[.857,.515,0]],[[0,1.922,-2.366],[0,.913,-.409]],
  [[-1.242,1.78,-1.063],[-.568,.823,.003]],[[1.242,1.78,-1.063],[.568,.823,.003]],
 ],
 starship:[
  [[0,4.694,14.4]],[[-4.455,1.478,-2],[-.949,.315,0]],
  [[4.455,1.478,-2],[.949,.315,0]],[[0,3.114,-21.066],[0,.953,-.304]],
  [[0,4.694,-2.17]],[[0,4.585,-13.015],[0,.998,-.07]],
 ],
 shuttle:[
  [[-.543,3.141,-1.3],[-.196,.981,0]],[[-2.781,.985,-6.801],[-.992,.128,-.006]],
  [[2.782,.985,-6.801],[.992,.128,-.006]],[[0,2.817,-12.085],[0,.921,-.389]],
  [[-1.93,2.653,-9.814],[-.782,.62,-.065]],[[1.929,2.651,-9.815],[.782,.62,-.067]],
 ],
 modular:[
  [[0,2.608,-9.1]],[[-2.95,1.136,-14.1],[-.944,.33,0]],
  [[2.95,1.136,-14.1],[.944,.33,0]],[[-1.082,3.002,-18.782],[-.329,.941,.073]],
  [[-1.351,2.876,-17.601],[-.412,.911,-.004]],[[1.351,2.876,-17.601],[.412,.911,-.004]],
 ],
 nuclear:[
  [[0,2.608,-17.1]],[[-2.95,1.136,-22.1],[-.944,.33,0]],
  [[2.95,1.136,-22.1],[.944,.33,0]],[[1.082,3.002,-26.782],[.329,.941,.073]],
  [[-1.351,2.876,-25.601],[-.412,.911,-.004]],[[1.351,2.876,-25.601],[.412,.911,-.004]],
 ],
 asterion:[
  [[0,8.356,-40.658],[-.002,.981,.193]],[[-4.024,8.198,-40.757],[-.111,.974,.199]],
  [[4.026,8.202,-40.757],[.117,.973,.197]],[[0,9.032,-48.008],[-.002,.999,-.036]],
  [[-4.025,8.875,-48.008],[-.116,.992,-.039]],[[4.023,8.875,-48.008],[.105,.994,-.039]],
 ],
 aurora:[
  [[8.017,32.354,-117.982],[.076,.994,.083]],[[-4.017,32.757,-119.983],[-.076,.994,.076]],
  [[10,34.693,-127]],[[5,34.693,-132]],
  [[-3,34.693,-131]],[[0,34.693,-125]],
 ],
 enterprise:[
  [[0,69.218,-136]],[[-5.001,69.219,-142],[-.005,1,0]],
  [[5.001,69.219,-142],[.005,1,0]],[[0,68.293,-148.618],[0,.841,-.541]],
  [[-3.506,69.047,-146.025],[-.028,.993,-.111]],[[3.506,69.047,-146.025],[.028,.993,-.111]],
 ],
 galactica:[
  [[227,39.163,-243]],[[215,39.163,-259]],
  [[240,38.218,-259]],[[227,39.318,-274]],
  [[220,39.163,-268]],[[236,39.163,-250]],
 ],
} satisfies Record<Exclude<VehicleId,'lyra'|DuneVehicle>,SocketFitting[]>

const seleneSockets:SocketFitting[]=[
 [[0,4.61,4.83],[0,.967,.254]], [[-4.81,0,3.37],[-1,0,0]],
 [[4.81,0,3.37],[1,0,0]], [[0,2.03,-6.53],[0,.96,-.28]],
 [[-2.97,1.33,-2.36],[-.9,.38,-.2]], [[2.97,1.33,-2.36],[.9,.38,-.2]],
]

// After separation the panels belong to the ascent module alone.
const eagleAscent:SocketFitting[]=[
 [[-1.276,.933,-.668],[-.695,.365,-.619]],[[-1.947,0,.223],[-.992,0,-.126]],
 [[1.947,0,.223],[.992,0,-.126]],[[.253,-2.139,.22],[0,-1,0]],
 [[-2.045,-.491,.927],[-.998,-.018,-.057]],[[2.045,-.491,.927],[.998,-.018,-.057]],
]

// Lyra's walkable roof and the rendered hull share the same loft.
const lyraSockets:SocketFitting[]=[[2.3,-48],[-2.35,-53],[2.65,-57],[1.7,-64],[-1.85,-62],[-.5,-59]].map(([x,z])=>{
 const slopeX=(lyraRoof(x+.2,z)-lyraRoof(x-.2,z))/.4
 const slopeZ=(lyraRoof(x,z+.2)-lyraRoof(x,z-.2))/.4
 const normal=v(-slopeX,1,-slopeZ).normalize()
 const point=v(x,lyraRoof(x,z),z).addScaledVector(normal,.226)
 return [point.toArray(),normal.toArray()]
})

function socketFitting(id:VehicleId,i:number,stagedEagle:boolean,selene:boolean):SocketFitting{
 if(isDuneVehicle(id)){
  const {roof,z,width,spacing}=serviceDeck[id]
  return [[i%2?width:-width,roof+.255,z+spacing*[1,-1,-1.69][i>>1]]]
 }
 if(id==='lyra')return lyraSockets[i]
 if(id==='pl01'&&selene)return seleneSockets[i]
 return (id==='eagle'&&stagedEagle?eagleAscent:sockets[id])[i]
}

export function socket(id:VehicleId,i:number,stagedEagle=false,selene=false){
 return v(...socketFitting(id,i,stagedEagle,selene)[0])
}

function station(m:Finishes){
 const group=new T.Group(),p=new Parts()
 p.box([.792,.565,.24],[0,0,-.077],m.dark,.04)
 p.box([.731,.518,.064],[0,0,.053],m.yellow,.02)
 p.box([.655,.421,.042],[0,0,.095],m.black)
 for(let i=0;i<5;i++){
  const x=-.245+i*.121
  p.tube([x,.061,.106],[x,.061,.169],.043,m.metal,10)
  p.tube([x,.061,.17],[x,.061,.184],.03,i===2?m.alert:m.ice,10)
  p.box([.081,.066,.029],[x,-.104,.126],i%2?m.alloy:m.red)
 }
 for(const s of [-1,1]){
  p.tube([s*.419,-.141,.053],[s*.419,.141,.053],.024,m.yellow)
  for(const t of [-1,1])p.tube([s*.419,t*.141,.053],[s*.367,t*.141,-.04],.024,m.yellow)
 }
 p.finish(group,false)
 return group
}

function hullBracket(m:Finishes){
 const group=new T.Group(),p=new Parts()
 // The gasket seats into the curved shell, below the removable panel case.
 p.box([.64,.42,.165],[0,0,-.3035],m.dark,.018)
 p.box([.68,.46,.052],[0,0,-.216],m.metal,.019)
 p.finish(group,false)
 return group
}

function lockCollar(m:Finishes){
 const p=new Parts(),root=new T.Group()
 p.tube([0,-1.23,0],[0,.02,0],.72,m.black,32,.786)
 for(const [start,end,r,mat] of [[.002,.023,.71,m.alloy],[.021,.057,.62,m.dark],[.055,.064,.44,m.plates]] as const)
  p.tube([0,start,0],[0,end,0],r,mat,32)
 for(const [y,r,mat] of [[.031,.733,m.ice],[.044,.648,m.yellow],[.078,.459,m.metal]] as const)
  p.rim([0,y,0],r,.021,mat,horizontal,48)
 for(let i=0;i<14;i++){
  const t=TAU*i/14
  p.box([.082,.041,.088],[.545*Math.sin(t),.082,.545*Math.cos(t)],m.alloy,0,[0,t,0])
 }
 for(const s of [-1,1]){
  p.tube([s*.939,-.44,-.45],[s*.939,.24,-.45],.036,m.metal)
  p.tube([s*.939,-.44,.45],[s*.939,.24,.45],.036,m.metal)
  p.tube([s*.939,.24,-.45],[s*.939,.24,.45],.036,m.yellow)
 }
 m.stamp(p,'ENTRY',[0,.071,0],.892,.228,horizontal)
 p.finish(root,false)
 return root
}
function lift(m:Finishes){
 const p=new Parts(),root=new T.Group()
 p.box([2.11,.22,1.78],[0,-.039,.15],m.metal,.04)
 p.box([1.98,.031,1.635],[0,.081,.15],m.deck)
 for(const s of [-1,1]){
  p.box([.088,.03,1.7],[s*.833,.11,.136],m.yellow)
  p.tube([s*.914,.031,.021],[s*.914,1.121,.021],.035,m.alloy)
  p.tube([s*.914,1.121,.021],[s*.914,1.121,.741],.043,m.yellow)
  p.box([.13,2.83,.179],[s*.834,1.429,.772],m.metal)
  p.box([.027,2.52,.027],[s*.815,1.389,.66],m.ice)
  p.box([.096,.067,.15],[s*.843,.839,.569],m.green)
 }
 p.box([1.68,.388,.133],[0,2.639,.779],m.dark,.026)
 m.stamp(p,'BOARD',[0,2.664,.696],1.19,.224,[0,Math.PI,0])
 p.box([1.684,.05,.062],[0,2.471,.709],m.white)
 p.box([.86,1.653,.019],[0,1.232,.814],m.black)
 for(let i=0;i<6;i++)p.box([.62,.03,.046],[0,.64+i*.243,.795],m.metal)
 p.finish(root,false)
 return root
}

class Line{
 private geometry=new T.BufferGeometry()
 private count=80
 private positions=new T.BufferAttribute(new Float32Array((this.count+1)*6*3),3).setUsage(T.DynamicDrawUsage)
 private normals=new T.BufferAttribute(new Float32Array(this.positions.array.length),3).setUsage(T.DynamicDrawUsage)
 private mesh=new T.Mesh(this.geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.7,emissive:0x362814}))
 private a=v()
 private b=v()
 private tangent=v()
 private basis=v()
 private side=v()
 private cross=v()
 private tip=v()
 constructor(parent:T.Group){
  const colors=[],index:number[]=[]
  for(let i=0;i<=this.count;i++)for(let j=0;j<6;j++){
   const k=i*6+j,l=i*6+(j+1)%6
   if(i<this.count)index.push(k,l,k+6,l,l+6,k+6)
   const marker=i%8===0
   colors.push(marker?.034:1,marker?.028:.61,marker?.021:.081)
  }
  this.geometry.setAttribute('position',this.positions)
  this.geometry.setAttribute('normal',this.normals)
  this.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));this.geometry.setIndex(index)
  this.mesh.frustumCulled=false;parent.add(this.mesh)
 }
 update(suit:Suit,look:Q,clock:number){
  const points=suit.line.points
  // The tether clips to the left side of the pack behind the shoulder.
  // A lead in front of the visor can sweep across the repair controls.
  this.tip.set(-.311,-.22,.184).applyQuaternion(look)
  const point=(i:number,out:V)=>{
   const f=i/this.count,x=f*(points.length-1)
   const n=Math.min(points.length-2,Math.floor(x))
   out.lerpVectors(points[n],points[n+1],x-n)
   // Elastic payout, bowed away from the hull while the reel is slack.
   const bow=Math.sin(f*Math.PI)*clamp((25.9-suit.line.length)*.2)*clamp(suit.line.length*.26)
   out.y+=bow*.37
   out.x+=bow*.129*Math.sin(clock*.84+f*4)
   out.addScaledVector(this.tip,f**4)
  }
  for(let i=0;i<=this.count;i++){
   point(i,this.a);point(i===this.count?i-1:i+1,this.b)
   this.tangent.subVectors(this.b,this.a).normalize()
   if(i===this.count)this.tangent.negate()
   const axis=Math.abs(this.tangent.y)<.98?unitY:unitZ
   this.basis.crossVectors(axis,this.tangent).normalize()
   this.side.crossVectors(this.tangent,this.basis)
   for(let j=0;j<6;j++){
    const angle=j/6*TAU
    this.cross.copy(this.basis).multiplyScalar(Math.cos(angle)).addScaledVector(this.side,Math.sin(angle))
    this.normals.setXYZ(i*6+j,this.cross.x,this.cross.y,this.cross.z)
    this.positions.setXYZ(i*6+j,this.a.x+.016*this.cross.x,this.a.y+.016*this.cross.y,this.a.z+.016*this.cross.z)
   }
  }
  this.positions.needsUpdate=this.normals.needsUpdate=true
 }
}

function glove(m:Finishes,s:number){
 const group=new T.Group(),p=new Parts()
 const fabric=standard(0xe4ded3,.043,.81)
 // Local -Z follows the forearm. Overlapping segmented finger pads form
 // a relaxed grip, with a folded thumb on the inner side of each hand.
 p.tube([0,-.157,.195],[0,-.006,-.007],.083,fabric,16,.061)
 for(let i=0;i<6;i++){
  const y=-.127+i*.017,z=.15-i*.023
  p.tube([0,y,z],[0,y+.01,z-.013],.083-i*.003,i===2?m.red:fabric,14,.082-i*.003)
 }
 for(const [i,mat] of [m.dark,m.alloy,m.yellow,m.rubber].entries()){
  const z=.026-i*.013
  p.tube([0,-.014,z],[0,-.012,z-.013],.063,mat,20)
 }
 p.box([.124,.075,.122],[0,-.011,-.085],fabric,.03)
 p.box([.093,.037,.071],[0,.023,-.082],m.paint,.014)
 for(let k=0;k<4;k++){
  const x=s*(-.041+.027*k),z=-.127+Math.abs(k-1)*.008
  p.tube([x,.006,z],[x,.008,z-.043],.0155,fabric,8,.014)
  p.tube([x,.008,z-.043],[x,-.019,z-.071],.0145,fabric,8,.013)
  p.tube([x,-.019,z-.071],[x,-.042,z-.068],.013,m.rubber,8)
  p.ball([x,-.042,z-.068],.013,m.rubber)
  p.tube([x,.023,z-.012],[x,.023,z-.026],.005,m.dark,8)
 }
 p.tube([-s*.041,-.028,-.066],[-s*.076,-.049,-.103],.023,fabric)
 p.tube([-s*.076,-.049,-.103],[-s*.062,-.058,-.149],.021,fabric,8,.018)
 p.ball([-s*.062,-.058,-.149],.018,m.rubber)
 if(s<0){
  p.box([.094,.04,.074],[0,.049,.008],m.dark,.01,[.19,0,0])
  for(let i=0;i<7;i++)p.box([.008,.005,.034],[-.033+i*.011,.072,.013],i===6?m.amber:m.ice)
 }
 p.finish(group,false);return group
}

// Exact critically damped response for a constant target over one frame.
// The pose and its velocity stay continuous when the pilot changes controls.
class DampedOffset{
 value=0
 private speed=0
 reset(){this.value=this.speed=0}
 step(target:number,rate:number,dt:number){
  const d=this.value-target,b=this.speed+rate*d,e=Math.exp(-rate*dt)
  this.value=target+(d+b*dt)*e
  this.speed=(this.speed-rate*b*dt)*e
 }
}
export class GloveMotion{
 private last?:number
 private thrust=new DampedOffset()
 private repair=new DampedOffset()
 get lift(){return this.thrust.value}
 get reach(){return this.repair.value}
 reset(){
  this.last=undefined
  this.thrust.reset();this.repair.reset()
 }
 update(clock:number,firing:number,work:boolean,reduced:boolean){
  const dt=clock-(this.last??clock)
  if(reduced||dt<0||dt>.5)this.reset()
  this.last=clock
  if(reduced||dt<=0||dt>.5)return
  // Suit.firing records the delta-v spent in this step. Divide by the
  // elapsed time to keep the same response across display refresh rates.
  const h=Math.min(.1,dt)
  this.thrust.step(.032*clamp(firing/(1.45*dt)),13.8,h)
  this.repair.step(work?.077:0,11.5,h)
 }
}

export class Equipment{
 readonly group=new T.Group()
 private space=new T.Group()
 private ground=new T.Group()
 private collar:T.Group
 private lift:T.Group
 private mast:T.Group
 private stations:Station[]=[]
 private lamp=new T.SpotLight(0xffefcf,0,49,.613,.68,1.72)
 private line=new Line(this.space)
 private suitScene=new T.Scene()
 private suitCam=new T.PerspectiveCamera(59,1,.02,2)
 private hands:T.Group[]
 private gloves=new GloveMotion()
 private probe=new T.PointLight(0x9de8ff,0,3.4,1.5)
 constructor(m:Finishes){
  this.collar=lockCollar(m);this.space.add(this.collar)
  this.lift=lift(m);this.ground.add(this.lift)
  const mast=new T.Group(),p=new Parts()
  for(const x of [-.491,.491]){
   p.box([.106,1,.087],[x,.5,0],m.dark)
   p.box([.022,1,.093],[x,.5,0],m.yellow)
  }
  for(let i=0;i<24;i++)p.box([1,.008,.057],[0,i/24,0],m.alloy)
  p.finish(mast,false);this.mast=mast;this.ground.add(mast)
  const mount=station(m),mountBracket=hullBracket(m)
  this.stations=systemsList.map((system,i)=>{
   const hardware=mount.clone(),bracket=mountBracket.clone()
   hardware.add(bracket)
   this.group.add(hardware)
   return {point:v(),normal:v(),hardware,bracket,label:componentNames[i],system}
  })
  this.group.add(this.space,this.ground,this.lamp,this.lamp.target,this.probe)
  this.hands=[glove(m,-1),glove(m,1)]
  const fill=new T.DirectionalLight(0xffe6c6,2.64)
  fill.position.set(-1.3,1.7,.3)
  this.suitScene.add(...this.hands,fill,new T.HemisphereLight(0xd0eeff,0x849ab2,1.31))
  this.group.visible=false
 }
 station(system:string){return this.stations.find(s=>s.system===system)}
 setup(id:VehicleId,suit:Suit,terrain?:Surface,centre=v(),stagedEagle=false,selene=false){
  this.gloves.reset()
  this.space.visible=!terrain;this.ground.visible=!!terrain
  this.collar.position.copy(hatch(id,selene))
  this.collar.quaternion.setFromUnitVectors(unitY,hatchNormal(id,selene))
  this.collar.scale.setScalar(id==='viper'?.56:1)
  this.lift.position.copy(suit.anchor)
  this.lift.position.y=terrain?.surfaceHeight(suit.anchor.x,suit.anchor.z)??0
  this.mast.position.copy(this.lift.position);this.mast.position.z+=.882
  this.mast.scale.y=selene?13.4:id==='viper'?2.18:isDuneVehicle(id)?vehicles[id].gearHeight:id==='starship'?28:id==='eagle'?3.25:9
  const panelScale=terrain?1:id==='viper'?.61:id==='eagle'?.7:id==='soyuz'?.75:1
  this.stations.forEach(({point,normal,hardware,bracket},i)=>{
   bracket.visible=!terrain
   if(terrain){
    const t=[2.6,4.6,1.36,0,5.7,.73][i]
    normal.set(Math.sin(t),0,Math.cos(t))
    point.copy(centre).addScaledVector(normal,id==='viper'||selene?evaShipRadius(id,selene)+.32:
     isDuneVehicle(id)?shipExclusion(id)+.22:id==='starship'?9:7.6)
    point.y=terrain.surfaceHeight(point.x,point.z)+1.2
   }else{
    const [position,outward]=socketFitting(id,i,stagedEagle,selene)
    point.set(...position)
    if(outward)normal.set(...outward).normalize()
    else normal.copy(unitY)
   }
   hardware.position.copy(point);hardware.quaternion.setFromUnitVectors(unitZ,normal)
   hardware.scale.set(panelScale,panelScale,1)
  })
 }
 pose(surface:Surface|undefined,q:Q,suit:Suit,look:Q,clock:number,light:boolean,working?:string,damage:string[]=[],hatchRange=Infinity){
  this.group.visible=true
  if(surface){this.group.quaternion.copy(surface.group.quaternion);this.group.position.copy(surface.group.position)}
  else{this.group.quaternion.copy(q);this.group.position.setScalar(0);this.line.update(suit,look,clock)}
  this.lamp.position.copy(suit.p);this.lamp.target.position.set(0,0,-1).applyQuaternion(look).add(suit.p)
  this.ground.visible=!!surface&&!surface.travelling
  let range=surface?.travelling?Infinity:Math.min(hatchRange,suit.distance)
  for(const s of this.stations){
   s.hardware.visible=!surface?.travelling&&damage.includes(s.system)
   if(s.hardware.visible)range=Math.min(range,s.point.distanceTo(suit.p))
  }
  // Automatic dimmer keeps the headlamp usable on reflective hatches.
  this.lamp.intensity=light?Math.min(56,1.28*Math.pow(range,1.72)):0
  const item=working&&this.station(working)
  if(item){
   this.probe.position.copy(item.point).addScaledVector(item.normal,.42)
   this.probe.intensity=4.5+3.32*Math.sin(clock*31)
  }else this.probe.intensity=0
 }
 handsView(camera:T.PerspectiveCamera,clock:number,suit:Suit,work:boolean,walking:boolean,reduced:boolean){
  this.suitCam.aspect=camera.aspect;this.suitCam.updateProjectionMatrix()
  this.gloves.update(clock,suit.firing,work,reduced)
  for(let i=0;i<2;i++){
   const s=i*2-1,g=this.hands[i]
   const walk=walking&&!reduced?s*Math.sin(suit.stride*.5)*.032:0
   const drift=reduced?0:Math.sin(clock*1.95+i)*.008
   const tool=i===1?this.gloves.reach:0
   g.position.set(s*(Math.min(.342,camera.aspect*.193)-tool),-.294+walk+drift+tool+this.gloves.lift,-.452)
   g.rotation.set(.26+tool*2,-s*(.249+tool*2),s*.48)
  }
  return {scene:this.suitScene,camera:this.suitCam}
 }
}
