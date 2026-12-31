import * as T from 'three'
import {Parts,standard,type P} from '../../view/model'
import {TAU,v} from '../../sim/math'
import {axles,track,wheelRadius,type RideMotion} from './mobility'

const X=Math.PI*.5
const across:P=[0,X,0],flat:P=[X,0,0]
const up=v(0,1)
type Animate=(motion:RideMotion)=>void
type Paint=ReturnType<typeof paint>

function paint(){
 return {
  ivory:standard(0xe4e3d8,.22,.46),
  strip:standard(0xea5015,.3,.46),
  amber:standard(0xffb52c,.31,.36),
  metal:standard(0xa6a7aa,.68,.39),
  slate:standard(0x38414e,.55,.42),
  black:standard(0x171b22,.24,.68),
  glass:standard(0x0c2139,.5,.16,{emissive:0x011427}),
  green:new T.MeshBasicMaterial({color:0x61ffc5}),
  rear:new T.MeshBasicMaterial({color:0xff361b}),
  white:new T.MeshBasicMaterial({color:0xe6f8ff})
 }
}

function antenna(g:Parts,m:Paint,x:number,y:number,z:number){
 g.tube([x,y,z],[x,y+.17,z],.081,m.slate)
 g.tube([x,y+.16,z],[x,y+.53,z],.018,m.metal,7,.009)
 g.ball([x,y+.54,z],.021,m.rear)
}
function deckPanel(b:Parts,m:Paint,x:number,y:number,z:number,w:number,d:number){
 b.box([w,.023,d],[x,y,z],m.slate)
 b.box([w*.92,.012,d*.93],[x,y+.016,z],m.ivory)
 for(const side of [-1,1])for(const end of [-1,1]){
  const u=x+w*.393*side,t=z+d*.382*end
  b.tube([u,y+.021,t],[u,y+.035,t],Math.min(.019,w*.056),m.slate,6)
 }
 b.box([w*.38,.026,.046],[x,y+.034,z+.23*d],m.black)
 b.box([w*.22,.013,.024],[x,y+.05,z+.23*d],m.metal)
}
function connector(b:Parts,m:Paint,x:number,y:number,z:number,r:number){
 b.tube([x,y,z],[x,y,z+r*.42],r,m.black,12)
 b.rim([x,y,z+r*.45],r*.85,r*.113,m.metal,undefined,12)
 b.tube([x,y,z+r*.41],[x,y,z+r*.52],r*.52,m.slate,8)
 for(let i=0;i<5;i++){
  const a=i*TAU/5,u=x+Math.sin(a)*r*.59,t=y+Math.cos(a)*r*.59
  b.tube([u,t,z+r*.44],[u,t,z+r*.56],r*.093,m.amber,5)
 }
}
function sensor(g:Parts,m:Paint,x:number,y:number,z:number,s:number){
 g.box([1.13*s,.37*s,.52*s],[x,y,z],m.ivory,.047*s)
 g.box([.9*s,.27*s,.56*s],[x,y,z],m.slate,.035*s)
 for(const k of [-1,1]){
  const a=x+s*k*.208
  g.tube([a,y,z-.32*s],[a,y,z+.33*s],.125*s,m.black,16)
  g.tube([a,y,z-.33*s],[a,y,z+.34*s],.087*s,m.glass,16)
  g.tube([a,y,z-.34*s],[a,y,z+.35*s],.034*s,k===1?m.green:m.white,8)
 }
}
function lamp(group:T.Group,position:P,distance:number,intensity:number){
 const spot=new T.SpotLight(0xfff3e5,intensity,distance,.72,.69,2)
 spot.position.set(...position)
 spot.target.position.copy(spot.position).add(v(0,-.26,-1))
 group.add(spot,spot.target)
}
function rover(group:T.Group,m:Paint):Animate{
 const b=new Parts()
 b.hull([[-1.54,.48,1.08,.76],[-1.32,.81,1.25,.58],[.86,.81,1.25,.59],[1.41,.7,1.12,.71]],m.ivory,m.slate,m.strip)
 b.box([1.63,.085,2.77],[0,1.23,-.02],m.black,.025)
 b.box([1.51,.1,2.69],[0,1.3,-.03],m.ivory,.018)
 // Fore mast and panoramic stereo pair with thermal shrouds.
 b.tube([.29,1.35,-.84],[.29,2.3,-.84],.079,m.metal)
 for(const y of [1.4,1.92,2.19])b.tube([.29,y,-.84],[.29,y+.12,-.84],.126,m.ivory)
 b.tube([.29,1.63,-.84],[.29,1.79,-.84],.081,m.strip)
 sensor(b,m,.29,2.37,-.84,.77)
 b.box([.48,.065,.37],[.29,2.54,-.84],m.black,.016)
 b.tube([.43,1.34,-.76],[.43,2.23,-.76],.018,m.black,6)
 for(const y of [1.71,2.08])b.box([.17,.026,.12],[.372,y,-.801],m.metal)
 for(const x of [-.045,.616])b.box([.041,.033,.036],[x,2.345,-.629],m.amber)
 antenna(b,m,-.56,1.35,.27)
 b.tube([-.43,1.33,-.74],[-.43,1.54,-.74],.104,m.slate)
 b.tube([-.43,1.54,-.74],[-.43,1.62,-.74],.179,m.ivory,16)
 b.tube([-.43,1.62,-.74],[-.43,1.65,-.74],.16,m.amber,16)
 // Heat rejection fins, equipment boxes and wrap-around rails.
 b.box([1.36,.21,1.3],[0,1.42,.51],m.ivory,.06)
 b.box([1.31,.048,1.24],[0,1.54,.51],m.slate)
 for(let i=0;i<9;i++)b.box([1.23,.035,.075],[0,1.57,.013+.127*i],m.metal,.009)
 deckPanel(b,m,-.101,1.374,-.568,.34,.52)
 b.box([.437,.121,.136],[0,1.432,1.19],m.slate,.022)
 for(let i=0;i<7;i++)b.box([.026,.061,.012],[-.142+i*.047,1.44,1.261],i===0?m.green:i===6?m.strip:m.amber)
 b.box([.58,.44,.49],[0,1.12,1.33],m.black,.037)
 for(let i=0;i<7;i++)b.box([.39,.026,.26],[0,.961+i*.053,1.52],m.metal)
 for(const s of [-1,1]){
  const x=s*.631
  b.box([.049,.079,1.209],[s*.55,1.593,.516],m.ivory)
  for(const z of [-.045,.515,1.083]){
   b.tube([s*.55,1.622,z],[s*.55,1.65,z],.024,m.slate,6)
  }
  for(const z of [-.86,.68])b.tube([s*.739,1.45,z],[s*.739,1.45,z+.26],.03,m.strip,8)
  b.tube([s*.679,1.3,-1.34],[s*.679,1.3,1.25],.021,m.slate,7)
  b.box([.082,.041,.33],[s*.575,1.368,-.358],m.strip)
  connector(b,m,s*.252,1.067,1.58,.052)
  b.box([.223,.3,1.36],[x,.953,.2],m.amber)
  b.box([.31,.36,.33],[x*.75,1.067,1.36],m.strip,.047)
  b.box([.245,.19,.04],[x*.75,1.08,1.55],m.slate)
  b.box([.142,.078,.025],[x*.75,1.115,1.582],m.rear)
  b.box([.095,.035,.024],[x*.75,1.032,1.582],m.white)
  b.box([.28,.13,.06],[x,1.133,-1.408],m.slate)
  b.box([.216,.061,.035],[x,1.136,-1.45],m.white)
  b.tube([x*1.17,1.46,-1.09],[x*1.17,1.46,1.17],.026,m.metal,8)
  for(const z of [-1.09,-.34,.38,1.17])b.tube([x*1.17,1.21,z],[x*1.17,1.48,z],.023,m.slate,8)
  for(const z of [-1.12,.31,.88]){
   b.box([.08,.264,.51],[s*.779,.949,z],m.ivory,.02)
   for(let j=0;j<4;j++)b.box([.016,.134,.043],[s*.822,.949,z-.14+.081*j],m.black)
  }
  b.tube([s*.61,.88,-.24],[s*.938,.88,-.24],.108,m.slate,12)
  b.tube([s*.92,.88,-.24],[s*.968,.88,-.24],.079,m.strip,12)
 }
 // Folded coring arm held across the front bumper.
 const elbow:P=[-.13,.67,-1.69]
 b.tube([-.56,.91,-1.28],elbow,.07,m.metal)
 b.tube(elbow,[.59,.98,-1.69],.059,m.strip)
 b.ball(elbow,.106,m.slate)
 b.tube([.59,.94,-1.69],[.59,.69,-1.69],.129,m.ivory)
 b.tube([.59,.69,-1.69],[.59,.58,-1.69],.071,m.slate)
 b.finish(group)
 lamp(group,[0,1.22,-1.73],22,186)
 return suspension(group,m)
}

// Each wheel has its own travel, tread rotation and (on the two end
// axles) steering angle. A rocker and two-wheel bogie follow each side.
// https://science.nasa.gov/mission/mars-2020-perseverance/rover-components/
function suspension(group:T.Group,m:Paint):Animate{
 const b=new Parts(),rig=new T.Group()
 b.tube([-.164,0,0],[.164,0,0],.359,m.black,26)
 b.tube([-.177,0,0],[.177,0,0],.286,m.slate,26)
 b.tube([-.201,0,0],[.201,0,0],.143,m.metal,18)
 b.tube([-.221,0,0],[.221,0,0],.08,m.strip,12)
 for(const s of [-1,1]){
  b.rim([s*.167,0,0],.272,.022,m.metal,across,24)
  for(let j=0;j<7;j++){
   const a=j*TAU/7,u=Math.cos(a),w=Math.sin(a)
   b.tube([s*.2,u*.11,w*.11],[s*.211,u*.11,w*.11],.015,m.black,6)
   b.box([.021,.096,.043],[s*.181,u*.197,w*.197],m.metal,0,[a,0,0])
  }
  for(let i=0;i<21;i++){
   const a=TAU*i/21
   b.box([.188,.041,.046],[s*.081,.366*Math.cos(a),.366*Math.sin(a)],m.black,0,[a,-s*.29,0])
  }
 }
 b.finish(rig)
 const wheels=(rig.children as T.Mesh[]).map(child=>new T.InstancedMesh(child.geometry,child.material,6))
 const links=new T.InstancedMesh(new T.CylinderGeometry(.047,.047,1,7),standard(0x7d848a,.64,.41),16)
 const joints=new T.InstancedMesh(new T.SphereGeometry(.082,9,6),standard(0xdd5813,.34,.51),10)
 for(const o of [...wheels,links,joints]){
  o.frustumCulled=false;o.castShadow=true;o.receiveShadow=true
  o.instanceMatrix.setUsage(T.DynamicDrawUsage)
  group.add(o)
 }
 const hub=[v(),v(),v()]
 const a=v(),b2=v(),axis=v(),link=new T.Object3D(),q=new T.Matrix4()
 const connect=(i:number,l:T.Vector3,r:T.Vector3)=>{
  axis.subVectors(r,l)
  link.position.lerpVectors(l,r,.5)
  link.scale.y=axis.length()
  link.quaternion.setFromUnitVectors(up,axis.normalize())
  link.updateMatrix()
  links.setMatrixAt(i,link.matrix)
 }
 return state=>{
  for(let side=0;side<2;side++){
   const s=side?1:-1
   for(let j=0;j<3;j++){
    const i=side*3+j,y=wheelRadius+state.wheels[i]
    link.scale.setScalar(1)
    link.rotation.set(-state.travel/wheelRadius,(j-1)*state.turn*.497,0,'YXZ')
    link.position.set(s*track,y,axles[j])
    link.updateMatrix()
    for(const part of wheels)part.setMatrixAt(i,link.matrix)
    const center=hub[j].set(s*.831,y,axles[j])
    connect(side*8+j,center,v(s*track,y,axles[j]))
    joints.setMatrixAt(side*5+j,q.makeTranslation(center.x,y,center.z))
   }
   a.set(s*.91,.88,-.24)
   b2.lerpVectors(hub[1],hub[2],.54);b2.y+=.31
   connect(side*8+3,a,hub[0])
   connect(side*8+4,a,b2)
   connect(side*8+5,b2,hub[1])
   connect(side*8+6,b2,hub[2])
   connect(side*8+7,hub[0],v(s*.81,.82,-.54))
   joints.setMatrixAt(side*5+3,q.makeTranslation(a.x,a.y,a.z))
   joints.setMatrixAt(side*5+4,q.makeTranslation(b2.x,b2.y,b2.z))
  }
  for(const o of [...wheels,links,joints])o.instanceMatrix.needsUpdate=true
 }
}

function propeller(group:T.Group,m:Paint,x:number,y:number,z:number,r:number){
 const b=new Parts(),spinner=new T.Group()
 b.tube([0,0,-r*.17],[0,0,r*.17],r*.23,m.slate,9,r*.15)
 for(let j=0;j<4;j++){
  const a=j*TAU/4
  b.box([r*.32,r*.74,r*.063],[-Math.sin(a)*r*.55,Math.cos(a)*r*.55,0],m.slate,0,[0,.36,a])
 }
 b.finish(spinner,false)
 spinner.position.set(x,y,z)
 group.add(spinner)
 return spinner
}

function boat(group:T.Group,m:Paint):Animate{
 const b=new Parts(),screws:T.Group[]=[]
 for(const s of [-1,1]){
  const x=s*1.14
  b.hull([[-3.4,.046,.68,.26],[-2.8,.24,.63,-.17],[-1.42,.431,.52,-.43],
   [1.71,.41,.53,-.42],[2.98,.37,.45,-.28]],m.ivory,m.slate,m.strip,x)
  b.box([.63,.18,4.76],[x,.483,.34],m.ivory,.073)
  b.box([.12,.27,2.77],[x*1.28,.262,.67],m.strip,.039)
  b.box([.095,.158,1.1],[x*1.3,.26,-1.34],m.strip,.018)
  b.box([.44,.69,.36],[x,.45,2.73],m.strip,.08)
  b.box([.33,.16,.28],[x,.82,2.77],m.black,.047)
  b.tube([x,.32,2.77],[x,-.11,2.95],.085,m.slate)
  screws.push(propeller(group,m,x,-.16,3.015,.19))
  b.box([.24,.088,.07],[x,.613,2.941],m.rear)
  for(let j=0;j<5;j++)b.box([.264,.032,.039],[x,.287+j*.049,2.914],m.slate)
  b.box([.36,.052,.059],[x,.727,2.886],m.ivory)
  b.tube([x,.69,2.62],[x,.65,2.2],.062,m.black,7)
  for(const z of [-1.76,1.32]){
   b.box([.18,.124,.498],[x*1.26,.396,z],m.black,.033)
   b.tube([x*1.26,.446,z-.09],[x*1.26,.446,z+.09],.063,m.metal,7)
   b.tube([x,.54,z],[x,.67,z],.043,m.slate)
   b.tube([x,.66,z-.16],[x,.66,z+.16],.027,m.slate,7)
  }
  for(let i=0;i<4;i++)b.box([.261,.026,.033],[x*.674,.622,1.41+i*.218],m.metal)
  b.box([.038,.929,.038],[s*.448,1.48,.758],m.metal)
  b.box([.047,.821,.034],[s*.231,1.53,.768],m.ivory)
  // Stainless rails interrupted at the two boarding ladders.
  for(const [z1,z2] of [[-2.53,-.11],[.73,2.39]]){
   for(const z of [z1,z2])b.tube([x,.493,z],[x,1.07,z],.024,m.metal,7)
   for(const y of [.84,1.07])b.tube([x,y,z1],[x,y,z2],.021,m.metal,7)
  }
  b.tube([x,.99,-2.53],[s*.16,.962,-2.6],.023,m.metal,8)
  b.tube([s*.62,1.38,-1.21],[s*.62,1.54,-1.48],.102,m.metal)
  b.box([.179,.125,.09],[s*.62,1.56,-1.46],m.white,.021)
  b.box([.093,.839,.142],[s*.724,1.5,-.88],m.ivory,0,[-.39,0,0])
  for(const z of [-.04,.71])b.box([.092,.894,.071],[s*.704,1.5,z],m.ivory)
 }
 b.box([2.35,.2,4.89],[0,.476,0],m.ivory,.066)
 b.box([1.98,.028,4.59],[0,.589,.1],m.slate)
 b.hull([[-1.5,.57,1.07,.56],[-.83,.77,1.21,.56],[.99,.75,1.22,.56]],m.ivory,m.ivory,m.strip)
 b.hull([[-1.21,.68,1.23,1.2],[-.65,.76,1.916,1.19],[.746,.74,1.916,1.19]],m.glass,m.glass,m.glass)
 b.box([1.65,.1,1.77],[0,1.97,-.03],m.ivory,.043)
 b.box([1.68,.083,1.71],[0,2.041,-.03],m.strip,.029)
 deckPanel(b,m,0,2.091,.405,.731,.548)
 for(const sign of [-1,1]){
  const x=.614*sign
  b.box([.251,.04,.68],[x,2.091,-.394],m.slate)
  for(let j=0;j<7;j++)b.box([.228,.038,.042],[x,2.128,-.664+j*.087],m.metal)
  b.tube([x,.62,-1.83],[x,.66,-1.83],.136,m.slate,14)
  b.tube([x,.66,-1.83],[x,.68,-1.83],.108,m.black,14)
 }
 b.tube([0,2.04,-.11],[0,2.78,-.11],.059,m.metal)
 b.tube([0,2.22,-.11],[0,2.36,-.11],.177,m.ivory)
 b.box([.93,.085,.075],[0,2.56,-.11],m.slate)
 b.ball([.43,2.56,-.11],.051,m.green)
 b.ball([-.43,2.56,-.11],.051,m.rear)
 b.ball([0,2.81,-.11],.077,m.white)
 antenna(b,m,-.56,2.061,.12)
 b.box([.89,.44,.74],[0,.826,1.83],m.amber,.065)
 b.box([.913,.049,.76],[0,.963,1.83],m.slate)
 b.box([.27,.157,.046],[0,.827,2.214],m.slate)
 b.box([.13,.061,.029],[0,.857,2.244],m.metal)
 for(let j=0;j<4;j++)b.box([.051,.019,.443],[-.151+j*.101,1.044,1.83],m.strip)
 for(const x of [-.32,.32])b.box([.06,.476,.79],[x,.826,1.83],m.black)
 b.rim([0,1.28,1.06],.244,.065,m.strip)
 for(const k of [-1,1]){
  b.box([.14,.097,.14],[k*.246,1.28,1.068],m.ivory,.025)
  b.box([.096,.15,.138],[0,1.28+k*.24,1.068],m.ivory,.02)
 }
 b.finish(group)
 lamp(group,[0,1.45,-1.52],26,240)
 return state=>{screws.forEach((s,i)=>s.rotation.z=(i?-1:1)*state.travel*4)}
}

function submersible(group:T.Group,m:Paint,probe:boolean):Animate{
 const b=new Parts(),screws:T.Group[]=[]
 const hull=probe?m.ivory:m.amber
 const r=probe?.285:.49
 const pressure=new T.SphereGeometry(r,28,15)
 pressure.scale(1,1,.91/r)
 b.record(pressure,hull,[0,.03,.11])
 b.tube([0,.03,-.87],[0,.03,.93],r*.93,hull,24,r*.74)
 b.tube([0,.03,.9],[0,.03,1.17],r*.74,m.slate,24,r*.618)
 b.tube([0,.03,-.87],[0,.03,-1.05],r*.93,m.slate,24,r*.85)
 b.ball([0,.03,-1.03],r*.84,m.glass)
 for(const z of [-.71,.46])b.rim([0,.03,z],r*(z<0?.95:.91),.026,m.strip)
 b.tube([0,.03,1.18],[0,.03,1.29],r*.55,hull,14,r*.47)
 b.rim([0,.03,1.291],r*.32,.017,m.green)
 b.tube([0,.03,1.28],[0,.03,1.307],r*.228,m.black,16)
 connector(b,m,0,.03,1.306,r*.177)
 for(const z of [-.81,.57,.621])b.rim([0,.03,z],r*(z<0?.931:.821),.013,m.metal,undefined,27)
 for(let i=0;i<12;i++){
  const a=i*TAU/12,x=Math.sin(a)*r*.511,y=.03+Math.cos(a)*r*.511
  b.tube([x,y,1.152],[x,y,1.209],.013,m.metal,6)
 }
 for(const side of [-1,1]){
  const x=r*.574*side
  b.tube([x,.03-r*.851,-.716],[x,.03-r*.851,.621],.018,m.metal,7)
  for(const z of [-.713,.249,.621])b.tube([x,.02-r*.85,z],[0,.034-r*.47,z],.021,m.black,7)
  for(let j=0;j<4;j++)b.box([.092,.027,.049],[side*r*.818,.039-r*.44,-.114+j*.071],m.slate)
 }
 b.box([.168,r*.55,1.12],[0,r+.018,.026],m.strip,.047)
 if(!probe)sensor(b,m,0,r+.241,-.32,.49)
 for(const s of [-1,1]){
  const x=s*r*1.416
  if(probe){
   b.wing([[x*.26,.059,-.54],[x*1.5,.053,.44],[x*1.69,.048,.87],[x*.21,.025,.75]],.066,m.strip,m.black,m.ivory)
   b.box([.033,.25,.23],[x*1.58,.131,.706],m.ivory,0,[.48,0,0])
  }else{
   b.box([.24,.121,1.53],[x,-.428,-.03],m.slate,.056)
   for(const z of [-.47,.36]){
    b.tube([x,-.43,z],[x,.267,z],.037,m.metal)
    b.tube([x,.22,z],[0,.44,z],.028,m.metal)
   }
   b.tube([x,.243,-.88],[x,.243,.63],.157,hull,15)
   b.tube([x,.243,-.91],[x,.243,-.83],.136,m.slate,16)
   b.tube([x,.243,-.922],[x,.243,-.91],.123,m.white,16)
   b.tube([x,-.33,.25],[0,-.34,.25],.045,m.slate)
   b.box([.43,.16,.08],[x*.79,.39,.61],m.strip,.024)
   const start:P=[x*.77,-.27,-.94],end:P=[x*.72,-.34,-1.49]
   b.tube([x,-.421,-.54],start,.046,m.metal)
   b.tube(start,end,.041,m.amber)
   b.ball(start,.068,m.slate)
   for(const a of [-1,1])b.tube(end,[end[0]+a*.076,-.26,-1.62],.024,m.slate)
  }
  const span=probe?.155:.24
  const y=probe?.046:.056
  b.tube([x,y,.551],[x,y,1.047],span,m.slate,18,span*1.1,true)
  b.rim([x,y,1.046],span*1.1,.029,hull)
  b.rim([x,y,1.081],span*.44,.008,m.metal,undefined,16)
  for(let j=0;j<5;j++){
   const a=j*TAU/5,x1=x+Math.cos(a)*span,y1=y+Math.sin(a)*span
   b.tube([x,y,1.089],[x1,y1,1.083],.009,m.metal,5)
   b.tube([x1,y1,.664],[x1,y1,.719],.026,m.strip,5)
  }
  screws.push(propeller(group,m,x,y,1.012,span))
  b.tube([x,y,.59],[0,y,.45],.042,m.metal)
  b.ball([x,y+span*1.24,.887],.038,s>0?m.green:m.rear)
  b.box([r*.32,.063,.17],[s*r*.754,.06,-1.01],m.white,.021)
 }
 b.finish(group,false)
 lamp(group,[0,.046,-1.46],44,probe?970:1650)
 return state=>{screws.forEach((s,i)=>s.rotation.z=(i?-1:1)*(state.travel*6+state.elapsed)) }
}

// Seamed fabric gores. The center of each panel bows outwards between
// the load tapes under pressure. No second transparent shell is needed.
function envelope(group:T.Group,m:Paint,b:Parts,r:number,metal:boolean){
 const position:number[]=[],color:number[]=[],index:number[]=[]
 const gold=new T.Color(metal?0xe5c687:0xe65716),silk=new T.Color(metal?0xf9e8cc:0xffefce)
 const dark=new T.Color(metal?0x9b742f:0x9e3013)
 const n=20,sections=28,k=5
 const y0=1.45+r*1.72
 const point=(u:number,w:number):P=>{
  const a=TAU*u,t=(w-.5)*Math.PI
  const dr=r*Math.cos(t)*(1+.19*Math.sin(t))*(.962+.059*Math.sin(Math.PI*((u*n)%1))**2)
  return [Math.sin(a)*dr,y0+r*1.25*Math.sin(t),Math.cos(a)*dr]
 }
 for(let i=0;i<n;i++)for(let row=0;row<sections;row++){
  const stripe=row<3||row>24||row===11||row===12
  const band=stripe?(row===11?dark:gold):i%5<2?silk:gold
  for(let j=0;j<=k;j++){
   const off=position.length/3
   const c=band.clone().multiplyScalar(j===0||j===k?.76:.958+.042*Math.sin(i*37))
   for(let h=0;h<2;h++){
    position.push(...point((i+j/k)/n,(row+h)/sections))
    color.push(c.r,c.g,c.b)
   }
   if(j)index.push(off-2,off,off-1,off-1,off,off+1)
  }
  if(row>0&&row<sections-1&&i%2===0)b.tube(point(i/n,row/sections),point(i/n,(row+1)/sections),.0045*r,m.ivory,5,.0045*r,true)
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
 geometry.setAttribute('color',new T.Float32BufferAttribute(color,3))
 geometry.setIndex(index)
 geometry.computeVertexNormals()
 const fabric=standard(0xffffff,metal?.55:.03,metal?.38:.77,{vertexColors:true})
 const cell=new T.Mesh(geometry,fabric)
 cell.receiveShadow=true;cell.castShadow=true
 group.add(cell)
 for(let i=0;i<n;i+=2){
  const a=i*TAU/n
  b.tube([.56*Math.sin(a),.73,.46*Math.cos(a)],point(i/n,.119),.014,m.black,5)
 }
 const y=y0+r*1.25
 b.tube([0,y-r*.016,0],[0,y+r*.016,0],.139*r,m.slate,16)
 b.tube([0,y+r*.016,0],[0,y+r*.046,0],.088*r,m.ivory,16)
 b.ball([0,y+r*.056,0],.046*r,m.rear)
}
function aerostat(group:T.Group,m:Paint,state:RideMotion):Animate{
 const b=new Parts(),fans:T.Group[]=[]
 envelope(group,m,b,state.radius,state.site.terrain.body==='venus')
 b.box([1.13,.91,.91],[0,.11,0],m.amber,.115)
 b.box([1.28,.14,1.02],[0,.657,0],m.slate,.05)
 b.box([1.18,.16,.98],[0,-.27,0],m.ivory,.05)
 b.rim([0,.804,0],.526,.038,m.ivory,flat)
 b.rim([0,.788,0],.554,.027,m.strip,flat)
 deckPanel(b,m,0,.74,0,.57,.46)
 for(const side of [-1,1]){
  connector(b,m,.277*side,-.053,.445,.11)
  b.box([.037,.424,.267],[.567*side,.167,0],m.slate)
  for(let i=0;i<5;i++)b.box([.027,.023,.226],[.59*side,.053+i*.062,0],m.metal)
 }
 for(const s of [-1,1]){
  b.tube([0,.27,0],[s*1.14,.27,0],.062,m.slate)
  b.rim([s*1.14,.27,0],.389,.046,m.ivory,undefined,24)
  fans.push(propeller(group,m,s*1.14,.27,0,.369))
  for(const z of [-.464,.464])b.tube([s*.544,-.28,z],[s*.544,.72,z],.032,m.metal,8)
 }
 sensor(b,m,0,.256,.32,.72)
 b.ball([0,-.44,0],.176,m.glass)
 b.tube([0,-.43,0],[0,-.52,0],.179,m.ivory,16)
 antenna(b,m,-.33,.75,0)
 b.finish(group)
 return s=>{fans.forEach((f,i)=>f.rotation.z=(i?-1:1)*(s.travel*4+s.elapsed*2))}
}

export class SurveyModel{
 readonly group=new T.Group()
 private animate:Animate
 constructor(state:RideMotion){
  const g=this.group,m=paint()
  this.animate=state.kind==='rover'?rover(g,m):state.kind==='boat'?boat(g,m):
   state.kind==='balloon'?aerostat(g,m,state):submersible(g,m,state.kind==='probe')
  g.name='Surface survey · '+state.kind
  this.update(state)
 }
 update(state:RideMotion){
  this.group.position.copy(state.p)
  this.group.rotation.set(state.pitch,state.heading,state.roll,'YXZ')
  this.animate(state)
 }
}

export function releaseSurvey(root:T.Object3D){
 const materials=new Set<T.Material>(),geometries=new Set<T.BufferGeometry>()
 root.traverse(o=>{
  if(o instanceof T.Mesh||o instanceof T.Points||o instanceof T.Line){
   geometries.add(o.geometry)
   for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)
   if(o instanceof T.InstancedMesh)o.dispose()
  }
  if(o instanceof T.Light)o.dispose()
 })
 for(const g of geometries)g.dispose()
 for(const m of materials)m.dispose()
 root.removeFromParent()
 root.clear()
}
