import * as T from 'three'
import {v} from '../../sim/math'
import {type P,decalMap} from '../../view/model'
import {Hardware} from './hardware'
import {eagleOffset,descentExit,ascentExit} from './eagle-dimensions'
import {Yard,dirs} from './yard'

// Four folding landing gear units built about their root pivots.
// The deployed pads terminate exactly at the gear datum z = 3.50 m.
function leg(p:Hardware,index:number){
 const group=new T.Group(),swing=new T.Group(),pad=new T.Group()
 const a=index*Math.PI/2
 group.rotation.z=a
 swing.position.set(0,1.976,1.181)
 group.add(swing);swing.add(pad)
 const arm=new Yard(),m=arm.m
 const knee:P=[0,1.82,1.72],foot:P=[0,2.38,2.235]
 arm.tube([0,0,0],knee,.162,m.gold,12,.132)
 arm.tube(knee,foot,.092,m.metal,12,.077)
 arm.tube([0,1.65,1.538],[0,1.88,1.784],.169,m.carbon,12)
 for(const sign of dirs){
  arm.tube([0,0,0],[sign*.54,.76,.53],.058,m.grey,8)
  arm.tube([sign*.54,.76,.53],knee,.042,m.metal,8)
  arm.tube([sign*.54,.76,.53],[0,.65,.76],.036,m.brass,8)
  arm.tube([sign*.59,.06,-.21],[sign*.48,1.05,1.14],.067,m.gold,8)
  arm.tube([sign*.48,1.05,1.14],foot,.044,m.metal,8)
  arm.tube([sign*.57,0,-.17],[0,0,0],.066,m.grey,8)
 }
 if(!index){
  for(const sign of dirs)arm.tube([sign*.22,-.13,-.65],[sign*.22,1.876,1.394],.028,m.metal,8)
  for(let i=0;i<10;i++){
   const y=-.13+i*.222,z=-.65+i*.226
   arm.tube([-.224,y,z],[.224,y,z],.024,m.white,6)
  }
  arm.box([.76,.66,.05],[0,-.1,-.595],m.grey)
  for(const k of dirs)arm.tube([k*.31,-.34,-.99],[k*.31,.07,-.63],.024,m.metal,6)
 }
 arm.finish(swing)
 arm.tube([0,0,-.088],[0,0,.084],.312,m.gold,16,.363)
 arm.rim([0,0,.056],.357,.026,m.grey,undefined,24)
 arm.finish(pad)
 pad.position.set(...foot)
 p.group.add(group)
 p.motions.push(f=>{
  const angle=(1-f.s.gear)*.635
  swing.rotation.x=angle;pad.rotation.x=-angle
 })
}
export function descentHardware(p:Hardware){
 const {m}=p
 // Eight foil-covered descent-stage bays around the single engine.
 p.tube([0,0,.22],[0,0,2.02],2.055,m.gold,8)
 p.tube([0,0,.1],[0,0,.345],2.04,m.grey,8)
 p.tube([0,0,1.905],[0,0,2.077],2.06,m.shadow,8)
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4+Math.PI/8
  const side=(x:number,y:number,z:number):P=>v(x,y,z).applyAxisAngle(v(0,0,1),a).toArray()
  p.box([1.51,.236,1.493],side(0,1.955,1.12),i===3||i===6?m.black:m.gold,0,[0,0,a])
  p.box([1.12,.093,.88],side(.021,2.091,1.14),i%3===0?m.gold:m.black,0,[0,0,a])
  for(const k of dirs){
   p.tube(side(k*.718,2.12,.374),side(k*.718,2.12,1.95),.038,m.brass,6)
   p.tube(side(-.72,2.08,1.07+k*.67),side(.72,2.08,1.07+k*.67),.038,m.gold,6)
  }
  if(i===7)p.plane(.93,.26,side(0,2.149,1.13),decalMap('EAGLE',true),[-Math.PI/2,0,a])
 }
 p.tube([0,0,1.8],[0,0,2.29],.582,m.grey,20,.331)
 p.bell([0,0,descentExit],.75,1.16,true,4.52)
 for(let i=0;i<4;i++)leg(p,i)
}
function ascentHardware(p:Hardware){
 const {m}=p
 // Pressurized forward cabin. Sloped trapezoidal windscreens look down
 // toward the pads, with a square hatch and handrails between them.
 p.tube([0,-1.47,-1.29],[0,.986,-1.29],1.272,m.metal,12,1.31)
 p.tube([0,.816,-1.35],[0,1.684,-1.35],1.31,m.white,10,1.04)
 p.box([1.935,1.21,1.74],[0,.785,-1.485],m.white,.081)
 p.box([2.15,.84,2.19],[0,-1.352,-1.356],m.blanket,.061)
 p.box([1.21,.19,1.06],[0,-1.826,-1.271],m.gold)
 p.tube([0,0,-2.36],[0,0,-3.22],.663,m.grey,24,.651)
 p.adapter(-3.50,.636)
 for(const k of dirs){
  p.tube([k*.86,.64,-.63],[k*1.639,.32,-1.16],.744,m.grey,8,.514)
  p.box([.85,1.33,1.63],[k*1.32,-.183,-1.232],k<0?m.metal:m.blanket,.095,[0,k*.126,0])
  p.box([.613,1.38,.67],[k*1.464,-.347,-.399],m.black,0,[0,k*.161,0])
  p.record(new T.SphereGeometry(.596,16,10),k<0?m.grey:m.gold,[k*1.361,-1.028,-1.446])
  const a:P=[.17*k,1.687,-2.44],b:P=[1.143*k,1.432,-1.67],c:P=[.22*k,1.828,-1.29]
  const n=v(k*.31,1,-.23)
  p.face([a,b,c],m.glass,n)
  for(const [x,y] of [[a,b],[b,c],[c,a]])p.tube(x,y,.04,m.carbon,6)
  p.face([[0,1.25,-2.61],a,b,[k*1.26,.362,-2.32]],m.metal,v(k*.28,.14,-1))
  p.face([[k*1.26,.362,-2.32],b,[k*1.64,.81,-1.06],[k*1.6,.47,-.6]],m.blanket,v(k,.43,0))
  p.tube([k*.55,1.68,-1.2],[k*.55,1.83,-.18],.024,m.metal,6)
  p.tube([k*.48,1.72,-.16],[k*.41,2.09,.4],.028,m.grey,6)
  for(const j of dirs){
   p.tube([k*1.34,.922*j,-1.1],[k*1.94,j*1.24,-1.1],.141,m.grey,10)
   p.quad([k*1.94,j*1.24,-1.1],v(k,j).normalize(),.174)
  }
  p.tube([k*1.46,-1.18,-2],[k*1.88,-1.5,-2.77],.034,m.grey,7)
  p.tube([k*1.88,-1.5,-2.77],[k*2.06,-1.724,-3.34],.012,m.white,6)
 }
 p.box([.967,.219,.989],[0,1.65,-.673],m.grey,.051)
 p.box([.837,.077,.83],[0,1.784,-.671],m.blanket,.037)
 p.box([.207,.065,.044],[.151,1.845,-.585],m.carbon)
 p.dish([1.25,.236,-2.71],v(.47,.67,-.73),.52)
 p.dish([-1.01,-.33,-2.75],v(-.47,.5,-.88),.34)
 p.ball([-.1,1.09,-2.52],.078,m.lamp)
}
export function eagle(p:Hardware){
 const lower=new Hardware(),upper=new Hardware(),motor=new Hardware()
 descentHardware(lower);lower.commission()
 ascentHardware(upper);upper.commission()
 motor.bell([0,0,ascentExit-eagleOffset],.409,.69,true,3.54)
 motor.commission()
 upper.group.add(motor.group)
 p.group.add(lower.group,upper.group)
 p.motions.push(f=>{
  const staged=!!f.s.descent
  lower.group.visible=!staged;motor.group.visible=staged
  upper.group.position.z=staged?eagleOffset:0
  for(const move of upper.motions)move(f)
  for(const move of (staged?motor:lower).motions)move(f)
 })
}
