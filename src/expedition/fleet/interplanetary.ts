import {TAU,v} from '../../sim/math'
import {type P,decalMap} from '../../view/model'
import {dirs} from './yard'
import {Hardware} from './hardware'

function frame(p:Hardware,r:number,z0:number,z1:number,n:number){
 const {m}=p
 const at=(i:number,j:number):P=>[Math.cos(i*TAU/6)*r,Math.sin(i*TAU/6)*r,z0+(z1-z0)*j/n]
 for(let j=0;j<=n;j++)for(let i=0;i<6;i++){
  p.tube(at(i,j),at(i+1,j),.087,m.metal,6)
  if(j===n)continue
  p.tube(at(i,j),at(i,j+1),.115,m.white,6)
  p.tube(at(i,j),at(i+(j%2?1:-1),j+1),.068,m.grey,6)
 }
}
function habitat(p:Hardware,z:number,name:string){
 const {m}=p
 p.adapter(z,1.16)
 p.tube([0,0,z+.62],[0,0,z+2.18],1.19,m.grey,28,2.52)
 p.vessel([0,0,z+2],[0,0,z+12.07],2.96,m.blanket)
 p.vessel([0,0,z+11.95],[0,0,z+16.25],2.39,m.grey,false)
 for(let i=0;i<12;i++){
  const a=i/12*TAU
  const at=(r:number,h:number):P=>[Math.sin(a)*r,Math.cos(a)*r,z+h]
  p.box([.98,.166,.67],at(3.017,3.98),m.carbon,0,[0,0,-a])
  p.box([.78,.107,.52],at(3.093,3.98),m.glass,0,[0,0,-a])
  p.box([.32,.09,.093],at(3.122,4.166),m.warm,0,[0,0,-a])
  if(i%3===0)p.quad(at(3.22,5.63),v(Math.sin(a),Math.cos(a)),.374)
 }
 for(const i of [1,3,5,7]){
  const a=i/8*TAU
  p.tube([Math.sin(a)*2.8,Math.cos(a)*2.8,z+9.22],[Math.sin(a)*3.56,Math.cos(a)*3.56,z+9.47],.42,m.grey,12)
  p.tube([Math.sin(a)*3.56,Math.cos(a)*3.56,z+9.33],[Math.sin(a)*3.56,Math.cos(a)*3.56,z+10.33],.59,m.gold,12)
 }
 p.rim([0,0,z+7.82],2.98,.147,m.orange)
 p.rim([0,0,z+8.13],2.98,.066,m.grey)
 p.plane(2.89,.81,[0,3.075,z+6.78],decalMap(name),[-Math.PI/2,0,0])
 p.dish([0,-3.44,z+13.68],v(0,-1,-.28),1.436)
}
function panels(p:Hardware,z:number,beam:number,width:number){
 const {m}=p
 for(const k of dirs){
  p.tube([0,0,z],[k*5.58,0,z],.41,m.metal)
  p.tube([k*4.29,0,z],[k*5.196,0,z],.66,m.gold)
  p.blanket([k*5.2,.032,z],[k*beam,.032,z],width,m.silicon,k*Math.PI/2)
  p.tube([k*5,0,z],[k*beam,0,z],.086,m.grey,7)
  p.ball([k*beam,.086,z],.102,k>0?m.green:m.red)
  for(const s of dirs){
   p.tube([k*4.596,0,z],[k*5.215,0,z+s*width*.48],.076,m.metal,7)
  }
 }
}
// A conceptual nuclear thermal stack with shield, hydrogen storage,
// deployable radiators and long separation between crew and drive.
export function nuclear(p:Hardware){
 const {m}=p
 habitat(p,-32,'KESTREL')
 panels(p,-18.48,17,5.91)
 frame(p,2.28,-16.13,-10.65,2)
 p.vessel([0,0,-11],[0,0,12.61],4.22,m.white)
 for(let j=0;j<5;j++)p.rim([0,0,-6.54+j*3.67],4.23,.113,j===2?m.orange:m.metal)
 for(const k of dirs){
  for(const h of dirs){
   const x=k*3.09,y=h*3.09
   p.tube([x,y,-9.6],[x,y,11.67],.161,m.brass,8)
   p.tube([x,y,11.67],[x*.45,y*.45,14.01],.16,m.metal,8)
   p.tube([x*.45,y*.45,-13.02],[x,y,-9.6],.14,m.metal,8)
  }
  p.box([.496,.153,12.8],[0,k*4.19,2.31],m.grey)
  p.box([.187,.122,10.66],[.043,k*4.33,1.86],m.metal)
 }
 p.tube([0,0,12.51],[0,0,21.82],1.11,m.grey)
 frame(p,2.95,12.39,22.03,4)
 for(let i=0;i<4;i++){
  const a=(i+.5)*TAU/4
  const at=(r:number,z:number):P=>[r*Math.sin(a),r*Math.cos(a),z]
  const rot:P=[0,0,-a]
  p.box([.18,7.44,8.85],at(6.56,17.29),m.black,0,rot)
  for(let j=0;j<=6;j++)p.box([.246,7.52,.092],at(6.59,12.92+1.46*j),m.grey,0,rot)
  p.tube(at(10.27,12.83),at(10.27,21.77),.154,m.brass,7)
  p.tube(at(2.74,16.91),at(10.23,16.91),.15,m.metal,7)
 }
 p.tube([0,0,21.9],[0,0,23.36],3.44,m.gold,36,4.43)
 p.tube([0,0,23.36],[0,0,24.13],4.48,m.carbon,36)
 p.rim([0,0,24.15],4.41,.138,m.grey)
 for(let i=0;i<3;i++){
  const a=i*TAU/3,x=Math.sin(a)*2.19,y=Math.cos(a)*2.19
  p.vessel([x,y,24.03],[x,y,27.75],1.176,m.grey,false)
  p.tube([x,y,26.13],[x,y,27.11],1.33,m.gold,20)
  p.bell([x,y,32],1.81,4.84,true,18.3)
  p.quad([x*1.77,y*1.77,24.61],v(x,y).normalize(),.42)
 }
}
// A demountable habitat and pallet carrier with side-by-side drop tanks.
export function modular(p:Hardware){
 const {m}=p
 habitat(p,-24,'MERIDIAN')
 panels(p,-10.41,19.5,4.42)
 panels(p,11.48,19.5,5.56)
 frame(p,2.59,-8.01,12.13,6)
 p.tube([0,0,-8.3],[0,0,14.83],1.683,m.blanket,22)
 for(const k of dirs){
  const x=k*3.55
  p.vessel([x,0,-7.12],[x,0,10.41],1.854,m.gold)
  p.tube([x,0,-4.32],[x,0,7.9],1.887,m.white,22)
  for(let i=0;i<3;i++){
   const h=i*5.73-4.611
   p.box([3.68,1.3,1.25],[k*2.88,0,h],m.metal)
   p.rim([x,0,h+.47],1.932,.131,m.grey)
  }
  for(const xSide of dirs){
   for(let j=0;j<4;j++){
    const z=-5.66+j*4.01
    p.box([2.47,1.88,3.64],[xSide*1.36,k*3.13,z],j%3===0?m.blanket:m.grey,.13)
    p.box([2.03,.099,3.21],[xSide*1.36,k*4.099,z],j%3===0?m.gold:m.blanket)
    for(const d of dirs)p.box([2.24,.12,.143],[xSide*1.36,k*4.168,z+d*1.35],m.orange)
    p.box([.29,.129,.45],[xSide*1.36,k*4.19,z],m.grey)
   }
  }
  p.quad([k*3.33,0,11.55],v(k),.37)
 }
 p.tube([0,0,12.04],[0,0,13.71],2.76,m.grey,24,3.93)
 p.vessel([0,0,13.6],[0,0,20],3.882,m.blanket,false)
 p.rim([0,0,16.27],3.904,.219,m.orange)
 p.tube([0,0,19.81],[0,0,20.56],3.61,m.gold,24)
 for(const k of dirs)for(const j of dirs){
  p.bell([k*1.77,j*1.77,24],1.49,3.85,true,14.5)
 }
}
