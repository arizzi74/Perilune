import {TAU,v} from '../../sim/math'
import type {P} from '../model'
import {Yard,type Finish} from './metal'

// Two accessible cargo galleries run between the outer lifting bodies and
// the central keep. Their diagonal braces and rows of small windows give a
// sense of the sheer size of a single lighter from close to the ground.
export function lighter(p:Yard,m:Finish){
 p.loft([[-56,8.35,5.4,-5.7,.76],[-44,16.3,9.15,-7.2,.73],[-31,18,11.67,-9,.81],
  [27,18.3,11.82,-9.6,.79],[41,19.5,8.2,-8.7,.77],[54,21.8,5.84,-7.6,.83]],m.shell,m.flank,m.ash,m.pale)
 p.loft([[-43.35,8.6,10.06,5.6,.87],[-38,11.2,13.58,7.11,.79],
  [-31,12.11,13.6,7.2,.77],[24,12.49,13.6,7.3,.81],[32,9.4,11.81,6.12]],m.pale,m.flank,m.flank,m.shell)
 // Recessed navigation bridge under a projecting stone-coloured brow.
 p.box([15.73,2.38,4.7],[0,10.7,-41.41],m.ash,.32)
 p.box([14.81,1.58,.39],[0,10.572,-43.83],m.glass)
 p.box([17.64,.747,5.14],[0,11.987,-41.77],m.shell,.16)
 p.box([13.97,.167,.161],[0,10.386,-44.04],m.amber)
 for(let j=-9;j<=9;j++){
  const x=j*.777
  p.box([.118,1.813,.26],[x,10.613,-44.152],m.dark,0,[.084,0,0])
  if(j%3)p.box([.482,.11,.21],[x+.26,10.96,-44.033],m.ivory)
 }
 // Large recessed front loading ramp with interlocking threshold teeth.
 p.box([10.67,7.58,.19],[0,-.416,-56.02],m.dark,.081)
 p.box([9.34,6.66,.25],[0,-.531,-56.075],m.flank)
 for(let j=0;j<7;j++){
  const y=-3.342+j*.897
  p.box([9.61,.14,.32],[0,y,-56.111],m.ash)
  p.box([8.87,.082,.071],[0,y+.024,-56.281],m.edge)
 }
 for(const s of [-1,1]){
  const pt=(x:number,y:number,z:number):P=>[s*x,y,z]
  const wedge=.087*s
  p.box([.44,6.73,.49],pt(5.42,-.408,-55.97),m.iron)
  p.box([.123,3.8,.29],pt(5.458,-.39,-56.117),m.amber)
  p.box([.717,.32,.182],pt(6.833,1.148,-56.031),m.ivory)
  // Wing spars, including pressure-tight conduits visible in the shadow
  // gaps between the mass of the vessel and each removable hold.
  p.loft([[-41.5,5.1,2.83,-5.25,.78,s*19.68],[-29,11.41,6.8,-9.04,.51,s*22.87],
   [33.7,11.5,6.45,-8.83,.56,s*22.64],[48.17,7.1,3.15,-6.07,.71,s*21.48]],m.ash,m.dark,m.ash,m.iron)
  for(let i=0;i<8;i++){
   const z=-32+i*9.14
   p.tube(pt(15.7,9.02,z),pt(25.44,7.11,z+2.55),.775,m.flank,10,.63)
   p.tube(pt(15.4,7.92,z+1.35),pt(25.16,7.33,z+4.04),.448,m.iron,12)
   p.tube(pt(15.65,7.744,z-1.6),pt(25.16,6.87,z-1.17),.36,m.brass,10)
   p.box([1.37,.174,.26],pt(20.64,6.978,z-.08),m.ivory)
  }
  p.tube(pt(19.862,6.89,-30.83),pt(19.862,6.99,34.83),.54,m.iron,12)
  // Continuous dark understructure remains visible through the gaps in
  // the upper armour. Three unequal hold modules per side.
  p.loft([[-49,2.29,1.6,-4.7,.72,s*30.4],[-37,9.61,8.17,-10.33,.68,s*31.12],
   [29,10.26,9.18,-10.88,.75,s*31.4],[45,5.91,4.58,-6.46,.75,s*29.86]],m.ash,m.dark,m.ash,m.flank)
  p.loft([[-51.36,3.98,3.7,-2.36,.63,s*30.78],[-42.25,8.44,10.27,-5.88,.79,s*31.28],
   [-24.3,10.52,12.76,-7.67,.75,s*31.63]],m.shell,m.flank,m.iron,m.pale)
  p.loft([[-23.74,10.71,12.68,-7.87,.74,s*31.61],[-13.24,10.93,13.14,-8.14,.73,s*31.95],
   [13.61,10.923,13.03,-8.52,.76,s*32.077]],m.pale,m.flank,m.ash,m.shell)
  p.loft([[14.29,10.74,13.01,-8.59,.78,s*32.04],[29.96,10.25,10.94,-8.1,.71,s*31.87],
   [46.86,7.95,6,-5.17,.77,s*30.005]],m.shell,m.flank,m.ash,m.pale)
  for(let j=0;j<4;j++){
   const z=-19.21+j*8.6
   p.box([.46,6.64,7.47],pt(42.89,.623,z),m.ash,.192)
   p.box([.33,6.72,.35],pt(42.936,.678,z+3.99),m.edge)
   for(let i=0;i<9;i++){
    p.box([.624,.237,6.94],pt(42.885,-2.008+i*.675,z),i===8?m.brass:m.flank,0,[0,0,wedge])
    if(i%3===0)p.box([.18,.182,.58],pt(43.103,-1.7+i*.675,z+1.8),i===6?m.ivory:m.amber)
   }
  }
  p.box([8.71,.454,25.6],pt(32.4,13.06,-.07),m.flank,.167)
  for(let i=0;i<8;i++){
   const z=-11.38+i*3.22
   p.box([8.55,.37,2.93],pt(32.43,13.41,z),m.shell,.098)
   p.box([.83,.18,.84],pt(29.3,13.62,z+.742),i===2?m.brass:m.iron)
  }
  // Slim access galleries and light strips on the stern, alongside the
  // hot thrusters. Keep the centre line clear for the service hatch.
  p.box([2.31,.683,48.1],pt(7.5,13.54,-1.49),m.ash,.167)
  for(let j=0;j<39;j++){
   p.box([1.38,.35,.163],pt(7.563,13.93,-24.83+j*1.231),j%7?m.flank:m.brass,0,[.33,0,0])
  }
  p.box([3.93,1.34,1.15],pt(30.8,1.04,46.894),m.iron,.138)
  p.box([2.88,.31,1.19],pt(30.91,1.22,46.989),s<0?m.red:m.green)
  for(let i=0;i<31;i++){
   const z=-29+i*2.176
   p.box([.49,.17,.89],pt(11.62,10.894,z),i%4?m.ivory:m.amber)
  }
  // Forward scoops with a grille behind the glacis.
  p.box([5.75,2.66,.376],pt(30.78,.6,-51.347),m.dark)
  for(let i=0;i<12;i++){
   p.box([.165,2.51,.445],pt(28.28+.452*i,.632,-51.39),i===2?m.brass:m.iron)
  }
  p.box([5.35,.098,.199],pt(30.728,2.411,-51.424),m.ivory)
 }
 // Circular cargo elevator and concentric rotary locks aft of the bridge.
 p.tube([0,13.29,14.23],[0,14.132,14.23],5.53,m.ash,40,5.29)
 p.tube([0,14.063,14.23],[0,14.437,14.23],4.79,m.flank,40,4.58)
 for(const r of [2.83,4.053,5.02])p.rim([0,14.467-(r>4.7?.334:0),14.23],r,.089,m.brass,[Math.PI*.5,0,0],48)
 for(let i=0;i<28;i++){
  const a=TAU*i/28
  p.box([.493,.19,.81],[3.467*Math.sin(a),14.499,14.23+3.467*Math.cos(a)],i%7?m.iron:m.ivory,0,[0,a,0])
 }
 for(let i=0;i<5;i++){
  const z=34.55+i*2.18
  p.box([25.73,.56,1.03],[0,10.155-i*.499,z],m.ash,.139,[.195,0,0])
 }
 // Intermittent diagonal hazard marks on the cargo hatch.
 for(const s of [-1,1])for(let i=0;i<6;i++){
  const x=s*(.38+i*.71)
  p.face([[x,-2.26,-56.216],[x+s*.42,-2.26,-56.216],[x+s*.14,-1.835,-56.216],[x-s*.28,-1.835,-56.216]],m.brass,v(0,0,-1))
 }
}
