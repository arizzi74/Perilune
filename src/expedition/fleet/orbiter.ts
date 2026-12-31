import * as T from 'three'
import {v} from '../../sim/math'
import {type P,decalMap} from '../../view/model'
import {dirs,Yard} from './yard'
import {Hardware} from './hardware'

function door(p:Hardware,sign:number){
 const group=new T.Group(),parts=new Yard(),{m}=p
 const side=sign>0,end=side?0:-Math.PI/2
 // Cylindrical cargo bay doors hinge on the upper longerons. Their
 // silver interior radiators become visible in the orbital configuration.
 const skin=(r:number,mat:T.Material)=>{
  const g=new T.CylinderGeometry(r,r,16.75,18,1,true,end,Math.PI/2)
  g.rotateX(-Math.PI/2)
  parts.record(g,mat,[-sign*2.52,0,0])
 }
 skin(2.518,m.blanket)
 const inner=m.metal.clone();inner.side=T.BackSide
 skin(2.49,inner)
 const coord=(a:number,z:number,r=2.52):P=>[sign*(r*Math.cos(a)-2.52),r*Math.sin(a),z]
 for(let j=0;j<=8;j++){
  const z=j*16.75/8-8.375
  // A continuous curved rib has no shared end caps at each bend.
  const bow=new T.TorusGeometry(2.52,.032,5,16,Math.PI/2)
  if(sign<0)bow.rotateY(Math.PI)
  parts.record(bow,m.grey,[-sign*2.52,0,z])
  if(j<8){
   parts.box([.15,.21,.53],[0,0,z+.86],m.grey)
   // Radiator panels follow the concave sides of the deployed doors.
   for(let h=0;h<5;h++){
    const a=.046+h*.293,b=a+.274
    const front=v(-sign*Math.cos((a+b)*.5),-Math.sin((a+b)*.5))
    const corner=(angle:number,depth:number)=>coord(angle,depth,2.452)
    parts.face([corner(a,z+.086),corner(b,z+.086),corner(b,z+2.014),corner(a,z+2.014)],(h+j)%4?m.white:m.blanket,front)
   }
  }
 }
 for(let j=0;j<7;j++){
  const a=.12+(j+.1)*.201
  parts.tube(coord(a,-8.34,2.489),coord(a,8.34,2.489),.024,m.white,5)
 }
 parts.tube(coord(0,-8.34),coord(0,8.34),.073,m.grey,7)
 // Give each moving door its own seal, including when both are shut.
 const seal=Math.acos(.041/2.52)
 parts.tube(coord(seal,-8.34),coord(seal,8.34),.039,m.grey,7)
 parts.finish(group)
 group.position.set(sign*2.52,.46,2.06)
 p.group.add(group)
 p.motions.push(f=>{group.rotation.z=f.s.station?-sign*2.34:0})
}
// Orbiter axes: right +X, dorsal +Y and forward -Z. It is already in
// orbit, so only the two smaller maneuvering nozzles can fire.
export function orbiter(p:Hardware){
 const {m}=p
 p.hull([[-18.6,.24,-.64,-.97],[-18.1,1.04,-.01,-1.47],[-17.18,1.59,.32,-1.75],[-15.04,2.17,.64,-2.14],
  [-13.94,2.31,.86,-2.33],[-12.56,2.43,2.38,-2.46],[-11.47,2.56,2.84,-2.49],[-9.14,2.64,3.04,-2.51],[-6.19,2.66,3.02,-2.51]],
 m.blanket,m.black,m.white)
 p.hull([[-18.64,.306,-.57,-1.012],[-18.2,.98,.004,-1.46],[-17.09,1.646,.39,-1.815]],m.black,m.black)
 // Cargo bay side walls surround a tiled lower fuselage.
 p.hull([[-6.31,2.68,.46,-2.52],[10.49,2.9,.47,-2.51],[14.47,2.87,.49,-2.1]],m.grey,m.black,m.blanket)
 p.hull([[10.36,2.76,3.04,-2.44],[13.46,3.12,3.21,-2.24],[16.29,3.23,2.96,-2.09]],m.white,m.black,m.white)
 p.box([5.08,.184,16.88],[0,.48,2.06],m.grey)
 for(let j=0;j<16;j++)p.box([5.02,.105,.139],[0,.594,-5.64+j*1.03],m.metal)
 for(const k of dirs){
  p.box([.436,.66,16.83],[k*2.41,.349,2.08],m.white)
  p.box([.23,.14,16.74],[k*2.46,.728,2.08],m.carbon)
  p.tube([k*2.38,.79,-6.25],[k*2.38,.79,10.36],.068,m.grey,7)
  door(p,k)
 }
 p.vessel([0,.57,-3.3],[0,2.33,-3.3],1.28,m.blanket,false)
 p.tube([0,2.29,-3.3],[0,2.964,-3.3],1.07,m.grey,24)
 const mast=new T.Group(),collar=new Yard()
 collar.tube([0,0,0],[0,.91,0],.877,m.metal,24)
 collar.tube([0,.83,0],[0,1.066,0],1.076,m.carbon,24)
 collar.rim([0,1.041,0],1.014,.06,m.metal,[-Math.PI/2,0,0])
 collar.finish(mast);mast.position.set(0,2.954,-3.3);p.group.add(mast)
 p.motions.push(f=>{mast.visible=!!f.s.station})
 p.vessel([0,1.57,.82],[0,1.57,6.21],1.016,m.gold,false)
 p.box([3.52,1.35,2.58],[0,1.18,8.66],m.blanket)
 for(let j=0;j<6;j++)p.box([.418,.149,2.33],[-1.39+j*.562,1.935,8.62],j%3===0?m.grey:m.gold)
 for(const k of dirs){
  const mirrored=(x:number,y:number,z:number):P=>[k*x,y,z]
  const plan:P[]=[mirrored(2.02,-.35,-9.4),mirrored(3.21,-.57,-6.64),mirrored(4.44,-.86,-1.52),
   mirrored(5.71,-.99,1.05),mirrored(11.9,-1.2,8.53),mirrored(11.76,-1.21,12.41),
   mirrored(4.14,-.96,12.71),mirrored(2.28,-.38,11.67)]
  p.wing(plan,.68,m.blanket,m.carbon,m.black)
  for(let i=0;i<4;i++){
   const a=plan[i],b=plan[i+1]
   p.tube([a[0],a[1]-.31,a[2]],[b[0],b[1]-.31,b[2]],.345,m.black,9)
   p.tube(a,b,.137,m.carbon,8)
  }
  for(const [a,b] of [[4.56,8.48],[8.56,11.64]]){
   const flap=(x:number,t:number,lift:number):P=>mirrored(x,-.96-(x-4.14)*.033+lift,10.432+t*(2.17-(x-4.14)*.031))
   for(const [mat,lift] of [[m.white,.057],[m.black,-.738]] as const){
    const white=lift>0
    p.face([flap(a,0,lift),flap(b,0,lift),flap(b,1,lift),flap(a,1,lift)],mat,v(0,white?1:-1))
    p.tube(flap(a,0,lift),flap(b,0,lift),.034,m.carbon,6)
    for(const x of [a,b])p.tube(flap(x,0,lift),flap(x,1,lift),.031,m.carbon,6)
   }
   for(const x of [a+.22,b-.22])p.tube(flap(x,.03,-.74),flap(x,.81,-.74),.089,m.black,7,.035)
  }
  for(const z of [1,3.16,5.27,7.36,9.43]){
   const edge=z<2?5.3:Math.min(11.6,4.87+z*.75)
   p.tube(mirrored(2.38,-.55,z),mirrored(edge,-1.11,z),.027,m.grey,6)
  }
  p.box([.55,.31,12.9],mirrored(2.87,-.69,3.07),m.grey,.05)
  // Six front windows, side hatch and overhead rendezvous glazing.
  // Fit each window to the sloping facets of the forward pressure cabin.
  // A single flat rectangle here clips through the changing nose profile.
  const glass=(x:number,z:number):P=>{
   const a=z< -12.56?[-13.94,2.31,.86,-2.33]:z< -11.47?[-12.56,2.43,2.38,-2.46]:[-11.47,2.56,2.84,-2.49]
   const b=z< -12.56?[-12.56,2.43,2.38,-2.46]:z< -11.47?[-11.47,2.56,2.84,-2.49]:[-9.14,2.64,3.04,-2.51]
   const s=(z-a[0])/(b[0]-a[0])
   const y=a[2]+s*(b[2]-a[2]),width=a[1]+s*(b[1]-a[1]),base=a[3]+s*(b[3]-a[3])
   const height=y-Math.max(0,x/width-.53)*.60*(y-base)
   return mirrored(x,height+.13,z)
  }
  type Pt=[number,number]
  const lerp=(a:Pt,b:Pt,u:number):Pt=>[a[0]*(1-u)+b[0]*u,a[1]*(1-u)+b[1]*u]
  const pane=(a:Pt,b:Pt,c:Pt,d:Pt)=>{
   const at=(i:number,j:number)=>glass(...lerp(lerp(a,b,i/4),lerp(d,c,i/4),j/4))
   for(let i=0;i<4;i++)for(let j=0;j<4;j++){
    const A=at(i,j),B=at(i+1,j),C=at(i+1,j+1),D=at(i,j+1)
    p.face([A,B,C,D],m.glass,v(0,1))
    if(i===0)p.tube(A,D,.067,m.shadow,7)
    if(i===3)p.tube(B,C,.067,m.shadow,7)
    if(j===0)p.tube(A,B,.077,m.shadow,7)
    if(j===3)p.tube(D,C,.069,m.shadow,7)
   }
  }
  pane([.061,-13.775],[1.184,-13.751],[1.243,-12.579],[.104,-12.594])
  pane([1.208,-13.743],[2.146,-12.916],[2.24,-12.168],[1.245,-12.578])
  pane([2.206,-12.19],[2.417,-10.711],[1.806,-10.849],[1.673,-12.181])
  p.tube(mirrored(.041,1.028,-13.848),mirrored(1.218,1.06,-13.816),.047,m.carbon,7)
  p.tube(mirrored(1.218,1.06,-13.816),mirrored(2.181,.932,-12.924),.048,m.carbon,7)
  p.tube(mirrored(2.181,.932,-12.924),mirrored(2.488,.995,-10.633),.054,m.carbon,7)
  p.box([.79,.16,1.14],mirrored(.58,2.914,-9.17),m.carbon,.081)
  p.box([.62,.11,.953],mirrored(.58,2.96,-9.17),m.glass)
  p.tube(mirrored(2.43,.44,-9.9),mirrored(2.612,.44,-9.9),.77,m.grey,24)
  p.tube(mirrored(2.57,.44,-9.9),mirrored(2.643,.44,-9.9),.629,m.white,24)
  p.tube(mirrored(2.61,.44,-9.9),mirrored(2.662,.44,-9.9),.296,m.glass,20)
  p.plane(2.34,.5,mirrored(2.59,.325,-8.43),decalMap('ORBITER'),[0,k*Math.PI/2,0])
  for(const n of [0,1,2]){
   p.vernier(mirrored(1.76+n*.156,.11,-16.72+n*.559),v(k,.22,-.13).normalize(),.152)
   p.vernier(mirrored(.77,.589,-16.62+n*.448),v(0,1,-.093).normalize(),.137)
  }
  // Flush belly doors, tile joints and inspection panels.
  const rail=(x:number,a:number,b:number)=>{
   const h=(z:number)=>-2.552+(z+6.31)*.000596
   p.tube(mirrored(x,h(a),a),mirrored(x,h(b),b),.017,m.shadow,5)
  }
  for(const x of [.025,1.23])rail(x,-6.271,10.31)
  for(const z of [-5.91,-2.16,1.53,7.77,10.21])p.tube(mirrored(.023,-2.552,z),mirrored(1.226,-2.552,z),.017,m.shadow,6)
  for(const x of [.369,1.026])p.box([.161,.043,.384],mirrored(x,-2.557,3.717),m.carbon,.012)
  for(const [lo,hi,z] of [[.28,1.067,-4.06],[.212,1.089,8.58]]){
   p.box([hi-lo,.066,.552],mirrored((lo+hi)*.5,-2.553,z),m.carbon,.023)
   p.box([hi-lo-.152,.024,.362],mirrored((lo+hi)*.5,-2.596,z),m.black)
  }
  // Orbital maneuvering system pods and aft RCS.
  p.hull([[8.17,.23,1.42,.84],[10.66,.936,2.99,.16],[12.68,1.16,3.48,.04],
   [14.95,1.246,3.41,.012],[16.05,1.024,2.96,.21]],m.blanket,m.black,m.white,k*2.12)
  p.bell(mirrored(2.29,2.59,17.625),.661,1.61,true,8.82)
  for(let n=0;n<3;n++)p.vernier(mirrored(3.28,.987+n*.47,14.4),v(k),.17)
  p.bell(mirrored(1.535,-.323,18.48),1.196,2.573,false)
 }
 p.bell([0,1.918,18.51],1.18,2.488,false)
 // Swept stabilizer, rudder split and tiled body flap.
 const tail:P[]=[[0,2.92,7.8],[0,11.68,15.48],[0,11.58,18.44],[0,2.84,16.07]]
 for(const k of dirs){
  const plan=tail.map(([_,y,z])=>[k*(y>5?.108:.487),y,z] as P)
  p.face(plan,m.blanket,v(k,0,0))
  const rudder=plan.map(([x,y,z],i)=>[x+k*.017,y,i===0?14.12:i===1?17.15:z] as P)
  p.face(rudder,m.black,v(k,0,0))
 }
 p.tube([0,2.88,7.93],[0,11.65,15.42],.467,m.black,8,.112)
 p.tube([0,11.58,18.42],[0,2.79,16.1],.11,m.carbon,8,.483)
 p.tube([0,11.64,15.42],[0,11.6,18.44],.129,m.black,7)
 p.box([4.32,.37,4.65],[0,-2.38,15.72],m.black,.092,[.122,0,0])
 p.plane(3.94,.97,[8.12,-.999,8.73],decalMap('ORBITER'),[-Math.PI/2,0,0])
}
