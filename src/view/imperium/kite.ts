import * as T from 'three'
import {v} from '../../sim/math'
import type {KiteMotion} from '../../sim/kite-flight'
import {KiteExposure,KiteFoil,sections} from './kite-foil'
import type {P} from '../model'
import {Yard,type Finish} from './metal'

// Each blade has a thick forward spar and a faceted, hollow trailing edge.
// Stations run outwards from the shoulder. The entire feather rotates about
// its own spar, independently of the sweep and stroke at the shoulder.
function blade(m:Finish,side:number){
 const p=new Yard(7.1),s=side
 const ribs=sections.map(([x,fore,aft,h])=>[
  [s*x,0,fore],[s*x,h,fore+.097],[s*x,h*.92,fore+(aft-fore)*.39],[s*x,h*.14,aft],
  [s*x,-h*.5,fore+(aft-fore)*.42],[s*x,-h*.7,fore+.092]
 ] as P[])
 for(let k=1;k<ribs.length;k++){
  const a=ribs[k-1],b=ribs[k]
  for(let i=0;i<6;i++){
   const j=(i+1)%6
   const skin=k===6||k===1?m.brass:k===8?m.edge:k===2?m.iron:i===1?m.pale:i===2?m.shell:m.flank
   const paint=i===0||i===5?m.dark:skin
   p.face([a[i],a[j],b[j],b[i]],paint,v(0,i<3?1:-1,i===0||i===5?-1:.05))
  }
  if(k===1||k===8)p.face(k===1?a:b,m.dark,v(k===1?-s:s))
  if(k>1&&k<8){
   p.tube(a[1],a[3],.019,m.dark,6)
   p.tube(a[2],b[2],.018,m.edge,6,.013)
  }
 }
 const group=new T.Group()
 p.finish(group)
 return group
}
function shoulder(m:Finish,s:number){
 const p=new Yard(7.1)
 p.tube([0,0,0],[s*1.53,0,0],.171,m.iron,12,.094)
 p.tube([s*.246,0,0],[s*.61,0,0],.187,m.edge,12,.163)
 p.tube([s*.644,0,0],[s*.724,0,0],.157,m.brass,12)
 const group=new T.Group()
 p.finish(group)
 return group
}

// Riveted shoulder covers stop short of the pressure collar. The two
// grilles behind the collar follow the broken slope of the tail fairing.
function engineDeck(p:Yard,m:Finish){
 const fastener=(x:number,y:number,z:number)=>{
  p.tube([x,y-.024,z],[x,y+.018,z],.044,m.iron,8,.032)
 }
 for(const side of [-1,1]){
  for(let i=0;i<5;i++){
   const z=-3.62+i*1.092,x=1.01*side,h=1.604+.007*(i%2)
   p.loft([[z,.15,1.548,1.468,.59,x],[z+.082,.186,h,1.476,.72,x],
    [z+.958,.186,h,1.477,.72,x],[z+1.052,.15,1.549,1.49,.63,x]],
    i%2?m.shell:m.flank,m.ash,m.dark,m.iron)
   fastener(x,h,z+.152);fastener(x,h,z+.876)
  }
  const rail=(x:number,y:number,z:number):P=>[x*side,y,z]
  p.tube(rail(.74,1.525,1.84),rail(.64,1.228,3.54),.067,m.iron,8,.076)
  p.tube(rail(.64,1.228,3.54),rail(.46,.79,4.78),.081,m.flank,8,.047)
 }
 p.loft([[-3.65,.41,1.527,1.444],[-3.51,.448,1.622,1.442],[-1.88,.41,1.629,1.446],[-1.751,.36,1.539,1.458]],
  m.flank,m.iron,m.dark,m.ash)
 for(let i=0;i<6;i++)p.box([.476,.051,.092],[0,1.626,-3.304+i*.19],i===0?m.brass:m.dark,0,[.18,0,0])
 p.loft([[.485,.345,1.539,1.36],[.66,.443,1.623,1.34],[1.84,.546,1.67,1.353],
  [2.26,.562,1.592,1.32],[3.58,.512,1.315,.979],[4.51,.38,.959,.713],[4.79,.335,.713,.626]],
  m.dark,m.ash,m.black,m.flank)
 for(let i=0;i<11;i++){
  const z=1.004+i*.309,a=z<1.84?-.039:z<3.58?.205:.366
  const y=z<1.84?1.637+.04*(z-1):z<3.58?1.67-(z-1.84)*.203:1.315-(z-3.58)*.383
  const width=z<1.84?.65+(z-1)*.132:z<3.58?.836:.79-(z-3.58)*.156
  p.box([width,.085,.19],[0,y+.024,z],i%4?m.flank:m.iron,0,[a+.19,0,0])
  p.tube([-width*.473,y+.049,z+.072],[width*.473,y+.049,z+.072],.024,i===3||i===9?m.brass:m.iron,6)
 }
}

export class Kite{
 private vanes:KiteFoil[]=[]
 private shutter:KiteExposure
 private previous?:{phase:number,exposure:number,motion:KiteMotion}
 constructor(root:T.Group,p:Yard,m:Finish){
  this.shutter=new KiteExposure(root)
  // The nose cap and the top of the aft service deck are kept free for
  // docking and the rescue adapter. The canopy is part of the actual skin.
  const windscreen=p.loft([[-8.75,.65,.13,-.94,.56],[-7.74,1.16,.65,-1.23,.57],
   [-6.23,1.49,1.38,-1.32,.62],[-4.34,1.64,1.58,-1.26,.66]],m.glass,m.glass,m.ash,m.glass,m.iron)
  for(const [k,ring] of windscreen.entries()){
   for(const i of [0,1,2,6,7]){
    const a=ring[i],b=ring[(i+1)%8]
    p.tube(a,b,k===1?.034:.061,k===1?m.iron:m.flank,8)
   }
   if(k===0)continue
   const last=windscreen[k-1]
   for(const j of [0,1,2,3,6,7]){
    p.tube(last[j],ring[j],j===3||j===6?.093:.055,m.ash,8)
   }
   p.tube([0,last[0][1],last[0][2]],[0,ring[0][1],ring[0][2]],.036,m.edge,8)
  }
  p.loft([[-8.99,.51,-.06,-.72],[-8.67,.71,.12,-.984],[-7.21,1.13,-.38,-1.31],
   [-6.54,1.1,-.77,-1.28]],m.flank,m.pale,m.ash,m.shell)
  p.loft([[-4.34,1.64,1.58,-1.26,.66],[-3.72,1.86,1.55,-1.18,.66],
   [1.93,1.87,1.55,-1.19,.66],[3.58,1.65,1.18,-.97,.59],[4.74,1.3,.75,-.74],
   [6.9,.714,.542,-.38],[8.98,.33,.41,-.09]],m.flank,m.flank,m.ash,m.shell)
  engineDeck(p,m)
  p.tube([0,-.27,-8.91],[0,-.27,-8.991],.24,m.dark,16)
  p.tube([0,-.27,-8.98],[0,-.27,-9],.173,m.glass,14)
  p.box([.174,.064,.036],[0,-.28,-8.995],m.ivory)
  for(const s of [-1,1]){
   const foil=blade(m,s),shaft=shoulder(m,s)
   const sign=(x:number,y:number,z:number):P=>[s*x,y,z]
   p.loft([[-3.73,.19,.32,-.78,.6,1.85*s],[-2.63,.65,.47,-.89,.51,1.98*s],
    [1.81,.782,.57,-.93,.7,1.98*s],[3.5,.61,.64,-.83,.56,1.92*s],
    [5.87,.67,.47,-.68,.74,1.54*s]],m.shell,m.flank,m.dark,m.pale,m.ash)
   // Heat exchanger grilles and a worn bronze rail along the cockpit sill.
   p.tube(sign(1.195,-.616,-7.65),sign(1.66,-.591,-4.3),.045,m.brass,9)
   p.tube(sign(1.27,-.67,-7.52),sign(1.72,-.657,-4.31),.029,m.dark,8)
   p.box([.109,.573,1.94],sign(2.69,-.143,.36),m.black,.041,[0,.029*s,0])
   for(let j=0;j<13;j++)p.box([.147,.469,.036],sign(2.745,-.151,-.473+j*.139),m.iron,0,[.226,.31*s,0])
   p.tube(sign(1.19,-.45,-6.84),sign(1.87,-.279,-4.97),.095,m.iron,9,.145)
   p.tube(sign(1.234,-.433,-6.791),sign(1.171,-.453,-6.973),.089,m.ivory,8,.073)
   p.box([.055,.084,.269],sign(2.619,-.26,-2.16),s<0?m.red:m.green)
   p.tube(sign(1.07,1.23,-3.38),sign(1.214,1.12,2.77),.112,m.iron,12)
   for(let i=0;i<4;i++){
    const z=-2.895+i*1.457,y=1.462-i*.178
    p.tube(sign(1.06,1.11,z),sign(2.213,y,z),.232,m.ash,14,.264)
    p.tube(sign(1.11,.493,z+.282),sign(2.232,y-.063,z+.079),.117,m.edge,10,.097)
    p.tube(sign(2.19,y-.33,z),sign(2.19,y+.277,z),.319,m.iron,16,.255)
    p.tube(sign(2.19,y+.21,z),sign(2.19,y+.319,z),.221,m.brass,16)
    p.tube(sign(2.19,y+.313,z),sign(2.19,y+.354,z),.157,m.dark,10)
    p.rim(sign(2.19,y+.03,z),.311,.038,m.edge,[Math.PI*.5,0,0],22)
    const frame=new T.Group()
    frame.name='Kite · wing '+(s<0?'port ':'starboard ')+(i+1)
    frame.position.set(2.19*s,y,z)
    frame.add(foil.clone(),shaft.clone())
    root.add(frame)
    this.vanes.push(new KiteFoil(frame,s,i))
   }
   // Steeply canted tail rudders keep clear of the stowed blades.
   const fin=[sign(.43,.36,5.494),sign(1.456,1.99,7.83),sign(1.45,1.97,8.64),sign(.29,.371,8.166)]
   p.wing(fin,.115,m.flank,m.ash,m.iron)
   p.tube(fin[0],fin[1],.078,m.edge,8,.042)
   p.tube(fin[1],fin[2],.051,m.brass,8)
   p.tube(sign(.41,.44,6.555),sign(.31,.41,8.614),.042,m.dark,8)
   for(let i=0;i<10;i++){
    const z=4.83+i*.147
    p.tube(sign(1.48,.438,z),sign(1.984,.31,z),.023,m.dark,6)
   }
  }
  p.tube([0,.164,8.74],[0,.164,9],.135,m.iron,12)
  p.tube([0,.164,8.98],[0,.164,9.015],.077,m.red,12)
 }
 update(motion:KiteMotion,phase:number,exposure:number){
  const prev=this.previous
  if(prev&&prev.phase===phase&&prev.exposure===exposure&&prev.motion.fold===motion.fold&&
   prev.motion.amplitude===motion.amplitude&&prev.motion.bank===motion.bank&&prev.motion.flare===motion.flare)return
  this.previous={phase,exposure,motion}
  for(const vane of this.vanes)vane.update(motion,phase,exposure,this.shutter)
  this.shutter.finish()
 }
}
