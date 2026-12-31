import * as T from 'three'
import {TAU,v,V} from '../../sim/math'
import type {P} from '../../view/model'
import {dirs,Yard} from './yard'
import {Hardware} from './hardware'
import {skin,dragonSkin,soyuzSkin,apolloSkin} from './capsule-skins'

const radial=(a:number,r:number,z:number):P=>[r*Math.sin(a),r*Math.cos(a),z]
function windowAt(p:Hardware,point:P,normal:V,width:number,height:number){
 const n=normal.normalize(),a=Math.atan2(n.x,n.y),tilt=Math.acos(n.z)
 // The frame's long edge follows the local tangent; a shortest-arc
 // rotation alone twists the outboard windows as the azimuth changes.
 const frame=(w:number,h:number,depth:number,offset:number,mat:T.Material)=>{
  const shape=new T.Shape()
  const x=w*.5,y=h*.5,r=Math.min(x,y)*.43
  shape.moveTo(-x+r,-y)
  shape.lineTo(x-r,-y);shape.quadraticCurveTo(x,-y,x,-y+r)
  shape.lineTo(x,y-r);shape.quadraticCurveTo(x,y,x-r,y)
  shape.lineTo(-x+r,y);shape.quadraticCurveTo(-x,y,-x,y-r)
  shape.lineTo(-x,-y+r);shape.quadraticCurveTo(-x,-y,-x+r,-y)
  const g=depth?new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:2}):new T.ShapeGeometry(shape,2)
  p.record(g.rotateX(-tilt).rotateZ(-a),mat,v(...point).addScaledVector(n,offset).toArray())
 }
 frame(width,height,.077,-.051,p.m.grey)
 frame(width*.94,height*.93,.009,.026,p.m.carbon)
 frame(width*.75,height*.72,0,.036,p.m.glass)
}
// Combined command and service module, high-gain antenna and SPS.
export function apollo(p:Hardware){
 const {m}=p
 const {command,service}=apolloSkin()
 p.tube([0,0,-4.67],[0,0,-4.25],.49,m.metal,40,.84)
 skin(p,[[-4.25,.84],[-1.95,1.87],[-1.73,1.95]],command,[0,1,1024,191],TAU,64)
 skin(p,[[-1.73,1.95],[-1.54,1.91],[-1.45,1.94]],m.carbon)
 skin(p,[[-1.45,1.94],[2.52,1.94]],service,[0,196,1024,314],TAU,64)
 skin(p,[[2.52,1.94],[2.767,1.849],[2.786,1.773]],m.grey)
 for(const z of [-4.26,-1.69,-1.49,-.841,2.52]){
  const r=z< -4?.84:1.946
  p.tube([0,0,z-.023],[0,0,z+.023],r+.013,m.metal,40,r+.018,true)
 }
 p.tube([0,0,-5.18],[0,0,-4.56],.3,m.grey,24,.51)
 p.rim([0,0,-5.14],.29,.061,m.metal)
 p.tube([0,0,-5.5],[0,0,-5.18],.07,m.white,14,.12)
 p.ball([0,0,-5.49],.059,m.metal)
 for(let i=0;i<3;i++){
  const a=i/3*TAU
  p.tube(radial(a,.083,-5.39),radial(a,.33,-5.1),.027,m.grey,6)
 }
 for(let i=0;i<24;i++){
  const a=i*TAU/24
  if(i%4===0){
   p.tube(radial(a,1.944,-.8),radial(a,1.944,2.51),.019,m.grey,6)
   p.tube(radial(a,1.887,-1.9),radial(a,1.979,-1.45),.066,m.carbon,8)
  }
  if(i%6!==0){
   p.box([.4,.046,1],[...radial(a,1.95,1.82)],m.blanket,0,[0,0,-a])
   for(let j=0;j<4;j++)p.box([.021,.028,.974],radial(a+(j-1.5)*.043,1.985,1.82),m.metal,0,[0,0,-a])
  }
 }
 for(const a of [-1.23,-.52,0,.52,1.23]){
  const h=Math.abs(a)>.8?-2.76:-3.24,r=.85+(-h-4.25)*-.447
  const normal=v(Math.sin(a),Math.cos(a),-.449)
  windowAt(p,radial(a,r+.008,h),normal,.37,.31)
 }
 for(const a of [0,Math.PI]){
  p.box([.44,.121,.73],radial(a,1.91,-1.17),m.metal,0,[0,0,-a])
  for(const s of dirs)p.tube(radial(a+s*.105,1.97,-.89),radial(a+s*.105,1.96,.97),.032,m.brass,6)
 }
 for(let j=0;j<4;j++){
  const a=j*TAU/4+Math.PI/4
  p.quad(radial(a,2.03,-.39),v(Math.sin(a),Math.cos(a)),.221)
 }
 // Six heat-shield sectors surround the flexible engine seal. Keep
 // the gimbal and umbilical fittings separate from the nozzle liner.
 p.tube([0,0,2.667],[0,0,2.713],1.832,m.carbon,40)
 for(let i=0;i<6;i++){
  const a=i*TAU/6,arc=new T.RingGeometry(.874,1.787,10,2,a+.014,TAU/6-.028)
  p.record(arc,i%2?m.grey:m.metal,[0,0,2.735])
  const t=a+Math.PI/6
  p.tube(radial(t,.852,2.738),radial(t,1.83,2.738),.036,m.carbon,6)
  p.box([.263,.113,.083],radial(t,1.631,2.756),m.metal,0,[0,0,-t])
  const b=a+.212
  p.box([.209,.271,.068],radial(b,1.392,2.764),m.grey,0,[0,0,-b])
  p.box([.149,.186,.043],radial(b,1.392,2.792),m.carbon,0,[0,0,-b])
  for(const j of dirs){
   p.tube(radial(t+j*.129,.913,2.745),radial(t+j*.129,.913,2.793),.042,m.brass,6)
  }
 }
 skin(p,[[2.59,1.872],[2.784,1.842],[2.797,1.755],[2.727,1.733]],m.metal)
 skin(p,[[2.69,.975],[2.783,.967],[2.809,.836],[2.769,.809]],m.shadow)
 for(const a of [.31,1.83,3.55,5.02]){
  p.tube(radial(a,1.192,2.726),radial(a,.551,3.225),.072,m.metal,8)
  p.tube(radial(a,1.133,2.783),radial(a,.792,3.055),.089,m.grey,8)
 }

 p.tube([0,0,2.64],[0,0,3.22],.9,m.gold,20,.48)
 p.rim([0,0,3.095],.652,.066,m.metal,undefined,24)
 p.bell([0,0,5.515],1.22,2.43,true,7.64)
 const mast:P=[-2.49,-1.2,3.12]
 p.tube([-1.28,-.43,2.46],mast,.081,m.grey)
 p.tube([-1.06,-.88,2.42],mast,.046,m.brass,8)
 for(const i of dirs)for(const j of dirs){
  const pt:P=[mast[0]+i*.364,mast[1]+j*.364,mast[2]+.16]
  p.tube(mast,pt,.04,m.grey)
  p.dish(pt,v(-.4,-.23,1),.332)
 }
}
// When the hinged fairing is closed the capture assembly is completely
// inside. When open it seats at the same z=-4.05 used by docking guidance.
function dragonNose(p:Hardware){
 const {m}=p
 const pivot=1.187,cover=new T.Group(),lid=new Yard(),port=new Hardware()
 port.adapter(-4.05,.737)
 for(let i=0;i<8;i++){
  const a=i*TAU/8+.39
  port.tube(radial(a,.83,-3.52),radial(a,.766,-3.85),.039,m.metal,6)
  port.box([.17,.094,.069],radial(a,.776,-3.71),i%4?m.grey:m.lamp,0,[0,0,-a])
 }
 port.finish(port.group)
 skin(lid,[[-.58,0],[-.568,.29],[-.527,.53],[-.436,.768],[-.281,.993],[-.126,1.121],[0,1.186]],m.white,undefined,TAU,32)
 lid.tube([0,0,-.055],[0,0,-.006],1.162,m.grey,32,1.184)
 lid.tube([0,0,-.008],[0,0,.005],1.091,m.black,32)
 lid.tube([0,0,.004],[0,0,.014],.737,m.metal,24)
 lid.tube([0,0,.012],[0,0,.021],.651,m.black,24)
 for(let i=0;i<12;i++){
  const a=i*TAU/12
  lid.box([.061,.355,.043],radial(a,.929,.026),m.grey,0,[0,0,-a])
 }
 const dome=new T.Group()
 lid.finish(dome)
 dome.position.y=-pivot;cover.add(dome)
 cover.position.set(0,pivot,-3.47)
 p.group.add(cover,port.group)
 p.tube([-.248,pivot,-3.47],[.248,pivot,-3.47],.071,m.carbon,10)
 for(const x of dirs){
  p.tube([x*.145,pivot,-3.47],[x*.21,1.328,-3.09],.063,m.grey,7)
  p.tube([x*.139,pivot,-3.47],[x*.217,pivot,-3.47],.087,m.metal,10)
 }
 p.motions.push(f=>{
  const open=!!(f.s.station||f.portOpen)
  cover.rotation.x=open?3.075:0
  port.group.visible=open
 })
 port.group.visible=false
}
function dragonTrunk(p:Hardware){
 const {m}=p,paint=dragonSkin()
 skin(p,[[.076,1.923],[4.044,1.923]],paint,[2,258,508,250],Math.PI,32)
 const cells=new T.CylinderGeometry(1.923,1.923,3.968,32,1,true,-Math.PI/2,Math.PI)
 p.record(cells.rotateX(Math.PI/2),m.silicon,[0,0,2.06])
 skin(p,[[.078,1.852],[4.046,1.852]],paint,[514,260,508,244],TAU,32,true)
 // Thin flange cross-sections replace toruses at each trunk join.
 for(const z of [.114,1.143,4.027]){
  skin(p,[[z-.04,1.91],[z-.029,1.951],[z+.032,1.95],[z+.039,1.837]],m.metal,undefined,TAU,40)
 }
 p.tube([0,0,.073],[0,0,.109],1.856,m.black,32)
 for(const z of [.185,1.174,3.61]){
  skin(p,[[z-.042,1.863],[z-.031,1.786],[z+.031,1.786],[z+.043,1.863]],m.grey,undefined,TAU,32,true)
 }
 for(let i=0;i<12;i++){
  const a=i*TAU/12
  p.box([.065,.09,3.85],radial(a,1.802,2.068),m.grey,0,[0,0,-a])
  p.box([.12,.126,.238],radial(a,1.767,3.792),m.metal,0,[0,0,-a])
  p.box([.065,.046,.128],radial(a,1.699,3.807),m.carbon,0,[0,0,-a])
  if(i%3===0){
   p.tube(radial(a+.044,1.76,.161),radial(a+.044,1.76,3.63),.028,m.brass,6)
   p.box([.249,.191,.422],radial(a,1.731,1.944),m.metal,0,[0,0,-a])
   p.box([.183,.066,.328],radial(a,1.636,1.944),m.carbon,0,[0,0,-a])
  }
 }
 for(const s of dirs){
  p.box([.073,.099,3.94],[s*1.93,0,2.058],m.grey)
  for(const z of [.37,1.74,2.77,3.563])p.box([.117,.18,.163],[s*1.945,0,z],m.metal)
 }
 for(let i=0;i<4;i++){
  const a=i*TAU/4+.77,r=v(Math.sin(a),Math.cos(a),0),side=v(Math.cos(a),-Math.sin(a),0)
  const corner=(x:number,w:number,z:number)=>r.clone().multiplyScalar(x).addScaledVector(side,w).add(v(0,0,z)).toArray()
  for(const sign of dirs)p.face([corner(1.89,sign*.041,.42),corner(1.89,sign*.041,4),corner(2.42,sign*.039,4),corner(2.42,sign*.039,1.91)],m.white,side.clone().multiplyScalar(sign))
  p.face([corner(1.89,-.041,4),corner(1.89,.041,4),corner(2.42,.039,4),corner(2.42,-.039,4)],m.grey,v(0,0,1))
  p.tube(corner(1.917,0,.46),corner(2.414,0,1.917),.045,m.metal,6)
  p.tube(corner(2.41,0,1.92),corner(2.41,0,3.99),.047,m.grey,6)
  p.box([.143,.069,2.89],corner(1.933,0,2.503),m.grey,0,[0,0,-a])
  for(const z of [1.32,2.48,3.76])p.box([.238,.075,.133],corner(1.947,0,z),m.metal,0,[0,0,-a])
 }
}
// The four paired launch-escape nacelles are separate from the orbital jets.
export function dragon(p:Hardware){
 const {m}=p
 skin(p,[[-3.47,1.19],[-2.9,1.42],[-2.04,1.71],[-1.03,1.91],[-.37,1.98],[-.06,1.97]],dragonSkin(),[0,2,1024,252],TAU,64)
 p.tube([0,0,-3.516],[0,0,-3.44],1.117,m.carbon,40,1.186)
 p.tube([0,0,-.08],[0,0,.079],1.98,m.carbon,48,1.928)
 dragonNose(p)
 for(const k of dirs){
  for(const a of [.24,.76]){
   const theta=a*k
   windowAt(p,radial(theta,1.609,-2.36),v(Math.sin(theta),Math.cos(theta),-.35),.564,.471)
  }
  for(const j of dirs){
   const a=k*(Math.PI/2+j*.58)
   // Follow each local tangent. Rotating a flat plate in world space
   // left two of the old nozzle pods buried and the other two floating.
   const pod=(w:number,h:number,len:number,r:number,z:number,mat:T.Material)=>{
    const g=new T.BoxGeometry(w,h,len).rotateX(-.196).rotateZ(-a)
    p.record(g,mat,radial(a,r,z))
   }
   pod(.698,.115,1.034,1.816,-1.487,m.grey)
   pod(.628,.093,.805,1.871,-1.441,m.carbon)
   for(const side of dirs){
    const t=a+side*.079,base=radial(t,1.887,-1.555),out=radial(t,2.076,-1.166)
    p.tube(base,out,.119,m.grey,16,.161)
    p.tube(radial(t,2.047,-1.227),out,.163,m.metal,16,.164,true)
    p.tube(out,radial(t,2.083,-1.151),.135,m.shadow,16)
    p.vernier(radial(t,1.46,-2.88),v(Math.sin(t),Math.cos(t),-.31).normalize(),.055)
   }
   p.vernier(radial(a,2.03,.04),v(.26*Math.sin(a),.26*Math.cos(a),1).normalize(),.112,true)
  }
 }
 dragonTrunk(p)
}
function soyuzService(p:Hardware){
 const {m}=p
 skin(p,[[.732,1.072],[.83,1.186],[1.22,1.214]],m.black)
 skin(p,[[1.21,1.216],[2.665,1.258]],soyuzSkin(),[0,376,1024,133])
 skin(p,[[2.659,1.26],[2.951,1.318],[3.255,1.319],[3.319,1.279]],m.grey)
 for(const [z,r] of [[.805,1.179],[1.211,1.228],[2.644,1.282],[2.944,1.335],[3.266,1.335]]){
  p.tube([0,0,z-.025],[0,0,z+.025],r,m.metal,32,r,true)
 }
 for(let i=0;i<12;i++){
  const a=i*TAU/12
  p.tube(radial(a,1.193,.875),radial(a,1.22,1.226),.029,m.metal,6)
  p.tube(radial(a,1.265,2.597),radial(a,1.326,2.944),.029,m.metal,6)
  p.box([.369,.064,.186],radial(a,1.318,3.102),i%3?m.metal:m.black,0,[0,0,-a])
  if(i%3===0){
   const t=a+TAU/8
   // The transition section carries the attitude-control clusters.
   // Their jets need to clear the skirt and the solar panel roots.
   p.quad(radial(t,1.248,1.033),v(Math.sin(t),Math.cos(t)),.112)
   p.tube(radial(t,1.288,1.16),radial(t,1.316,2.774),.037,m.brass,7)
   for(const z of [1.32,2.38])p.box([.155,.083,.061],radial(t,1.304,z),m.metal,0,[0,0,-t])
  }
 }
 // Recessed engine mount. The narrow, interrupted bands at the adapter
 // edge and cable elbows give the aft face relief in the chase view.
 p.tube([0,0,3.187],[0,0,3.237],1.29,m.carbon,32)
 for(const [r,w,mat] of [[1.292,.063,m.metal],[.919,.039,m.grey],[.424,.033,m.metal]] as const){
  skin(p,[[3.202,r+w],[3.298,r+w],[3.307,r-w],[3.213,r-w]],mat,undefined,TAU,32)
 }
 for(let i=0;i<8;i++){
  const a=i*TAU/8,t=a+.31
  p.box([.206,.251,.084],radial(a,1.067,3.282),i%2?m.grey:m.metal,0,[0,0,-a])
  p.box([.107,.145,.093],radial(a,1.067,3.31),m.black,0,[0,0,-a])
  p.box([.303,.314,.087],radial(t,.683,3.273),i%2?m.metal:m.gold,0,[0,0,-t])
  p.tube(radial(a,.403,3.283),radial(a,.887,3.311),.043,m.grey,6)
  p.tube(radial(a,.872,3.317),radial(t,1.102,3.309),.023,m.brass,6)
  if(i%2===0){
   p.tube(radial(t,1.114,3.229),radial(t,1.114,3.427),.082,m.grey,10,.115)
   p.tube(radial(t,1.114,3.412),radial(t,1.114,3.431),.093,m.shadow,10)
  }
 }
 p.bell([0,0,3.6],.279,.33,true,2.44)
 for(const k of dirs){
  p.tube([k*1.167,0,1.92],[k*1.544,0,1.92],.244,m.grey)
  p.tube([k*1.413,0,1.92],[k*1.502,0,1.92],.283,m.metal)
  p.tube([k*1.23,0,1.92],[k*5.31,0,1.92],.061,m.metal,8)
  p.blanket([k*1.54,.035,1.92],[k*5.3,.035,1.92],1.68,m.silicon,k*Math.PI/2)
  for(const z of [1.111,2.733]){
   p.tube([k*1.401,0,1.92],[k*1.581,.01,z],.037,m.grey,6)
   for(const x of [1.56,2.77,4.04,5.26])p.box([.147,.116,.133],[k*x,.043,z],m.grey)
  }
  for(const h of [1.53,2.77,4.04,5.26])p.tube([k*h,.053,1.092],[k*h,.053,2.747],.034,m.brass,6)
 }
}
// Fitted insulation on the spherical orbital and bell-shaped descent modules.
// A side hatch, periscope and rendezvous antenna mounts sit above the wraps.
export function soyuz(p:Hardware){
 const {m}=p,wrap=soyuzSkin()
 skin(p,[[-3.293,.458],[-3.199,.673],[-3.032,.906],[-2.751,1.073],[-2.421,1.157],[-2.091,1.179],
  [-1.832,1.149],[-1.574,1.067],[-1.334,.951],[-1.166,.831]],wrap,[0,2,1024,208])
 skin(p,[[-1.161,.823],[-1.051,.706],[-.918,.781],[-.77,.942]],m.metal)
 skin(p,[[-.788,.935],[-.442,1.006],[.294,1.105],[.584,1.116],[.789,1.063]],wrap,[0,216,1024,152])
 p.adapter(-3.59,.48)
 for(const [z,r] of [[-2.75,1.079],[-1.59,1.089],[-1.17,.837],[-.824,.926],[.616,1.121]]){
  p.tube([0,0,z-.018],[0,0,z+.018],r,m.grey,32,r,true)
 }
 p.tube([0,1.029,-1.99],[0,1.256,-1.99],.487,m.black,24,.509)
 p.tube([0,1.245,-1.99],[0,1.285,-1.99],.479,m.metal,24)
 p.tube([0,1.267,-1.99],[0,1.309,-1.99],.411,m.grey,24)
 p.tube([0,1.299,-1.99],[0,1.329,-1.99],.253,m.carbon,24)
 p.tube([0,1.329,-1.99],[0,1.331,-1.99],.201,m.glass,24)
 for(let i=0;i<8;i++){
  const a=i*TAU/8
  p.box([.091,.066,.132],[Math.sin(a)*.431,1.29,-1.99+Math.cos(a)*.431],i%4?m.metal:m.brass,0,[0,a,0])
 }
 for(const k of dirs){
  windowAt(p,[k*.874,.631,.143],v(k*.8,.58,-.12),.34,.372)
  const a=k*1.19
  p.tube(radial(a,1.089,-2.62),radial(a,1.229,-2.47),.038,m.metal,7)
  p.tube(radial(a,1.229,-2.47),radial(a,1.229,-1.67),.038,m.brass,7)
  p.tube(radial(a,1.229,-1.67),radial(a,1.056,-1.52),.038,m.metal,7)
  p.tube([k*.84,.57,-2.51],[k*1.35,.72,-2.84],.041,m.grey,8)
  p.tube([k*.83,.445,-2.829],[k*1.35,.72,-2.84],.023,m.metal,6)
  p.dish([k*1.32,.72,-2.84],v(.4*k,.33,-1),.277)
  p.box([.398,.128,.449],radial(k*2.091,1.084,.163),m.grey,0,[0,0,-k*2.091])
  p.tube([k*.44,-.459,-3.137],[k*.89,-.722,-2.86],.047,m.grey,7)
  p.tube([k*.868,-.72,-2.86],[k*1.263,-.874,-2.794],.017,m.metal,6)
 }
 p.box([.28,.19,.317],[0,1.012,-.249],m.carbon)
 p.tube([0,1.01,-.256],[0,1.286,-.256],.113,m.grey,12,.093)
 p.box([.267,.183,.196],[0,1.261,-.256],m.metal)
 p.box([.205,.139,.016],[0,1.26,-.357],m.glass)
 soyuzService(p)
}
