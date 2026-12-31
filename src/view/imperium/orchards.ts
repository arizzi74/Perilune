import * as T from 'three'
import {riverZ} from '../../imperium/terrain'
import {Forms,polar,randomSequence,tau,type P} from './forms'
import {crag,cypress,forest} from './landscape'
import {plumes} from './weather'
import type {Site} from './site'

const bronze=0xad7c43,umber=0x594637,recess=0x262525,ivory=0xe6d4ad
const sides=[-1,1]

// A pair of stone screens curls around the cloister. Each pleat is a
// separate room. Its outer wall rises past the roof as a sunshade.
function convent(s:Site){
 const {stone,alloy,lamps}=s
 const z=-844
 stone.turn(0xb59067,0,0,z,[[-23,430,.36],[33,414],[44,397],[44,0]],76,.71,false,0,tau,.58)
 stone.turn(0x916345,0,0,z,[[44,379],[63,372],[63,0]],72,.68,false,0,tau,.58)
 alloy.turn(umber,0,0,z,[[63,335],[72,331],[72,0]],66,.65,false,0,tau,.58)
 s.shadow(0,z,602,389,.78)
 for(const d of sides){
  for(let i=0;i<29;i++){
   const k=i/28,a=d*(.37-k*.91),x=d*(100+i*11.83)
   const z0=z+Math.sin(k*2.7+.3)*95
   const h=54+296*(1-k)**2
   const dx=d*(-71*(1-k)**2+15*k),dz=-.19*h
   const tone=s.pick([ivory,0xd7bf99,0xe4ccb0,0xd9bf94])
   // The galleries stop short of the cover, leaving a continuous
   // shadow just inside the ribs. Bronze flashings run up the fold.
   stone.block(tone,x,29,z0,23,h+15,225,12,135,a,dx,dz)
   const point=(u:number,v:number,t:number):P=>[
    x+u*Math.cos(a)+v*Math.sin(a)+t*dx,29+t*(h+15),z0-u*Math.sin(a)+v*Math.cos(a)+t*dz]
   const b=point(0,99,0),c=point(0,59,1)
   stone.block(0x8e613b,b[0],29,b[2],14,h+14,58,8,47,a,c[0]-b[0],c[2]-b[2])
   stone.block(tone,b[0],28,b[2],8,h+26,93,4,91,a,c[0]-b[0],c[2]-b[2])
   alloy.rod(bronze,point(0,146,0),point(0,107,1),2.1,1.3,4)
   if(i%3===0)lamps.rod(s.lamp,point(0,121.1,.68),point(0,112.1,.91),1,1,4)
   if(!i){
    // Narrow galleries look into the cleft. Their frames follow the
    // slope and the changing width of the innermost wall.
    const jamb=(v:number,t:number,lift:number)=>point(-d*(11.5-5.5*t+lift),d*v*(112.5-45*t),t)
    for(let j=-4;j<=4;j++){
     const v=j*.163,t=.93-Math.abs(j)*.048
     alloy.face(0x71472e,jamb(v-.051,.18,.43),jamb(v+.051,.18,.43),jamb(v+.05,t,.43),jamb(v-.05,t,.43))
     alloy.face(recess,jamb(v-.03,.22,.85),jamb(v+.03,.22,.85),jamb(v+.029,t-.02,.85),jamb(v-.029,t-.02,.85))
     for(let k=0;k<7;k++){
      const u=.24+k*.067
      alloy.rod(bronze,jamb(v-.042,u,1),jamb(v+.042,u,1),.85,.85,4)
     }
    }
   }
  }
  // The arcades double as the walls of the kitchen gardens.
  for(let j=0;j<3;j++){
   const u=d*(502+j*93),w=z-112+j*76,y=127-j*24
   stone.block(0xb99c7e,u,-18,w,142,y+18,312,98,228,.18*d)
   alloy.block(umber,u,y+.1,w,88,3,214,78,208,.18*d)
   for(let i=0;i<12;i++){
    const x=u+d*(i-5.5)*7.3
    stone.block(ivory,x,-8,w+126,5,y+18,126,3,49,.18*d,0,-12)
   }
  }
  for(let i=0;i<34;i++){
   const a=d*(.26+i*.039),p=polar(a,397,0,0,z)
   const x=p[0],w=z+(p[2]-z)*.71
   stone.block(0xd0b585,x,-12,w,9,65,57,6,25,a)
   cypress(s,x,50,w,16+s.random()*32)
  }
 }
 // The last court still holds water. A circular inlet is fed through
 // a row of weirs on the processional stair.
 const court=-505
 for(let i=0;i<21;i++){
  const y=2+i*2.08
  stone.block(0xc5ac85,0,y-6,court+131-i*6.2,205-i*4,6,7)
  alloy.block(0x416968,0,y+.19,court+131-i*6.2,16,.21,6.1)
 }
 stone.turn(0xc79c69,0,0,court,[[-11,91],[39,79],[47,73],[47,0]],48,.63)
 alloy.turn(0x467671,0,47.23,court,[[0,62],[0,0]],48,.63)
 stone.turn(ivory,0,33,z,[[0,81],[63,73],[91,49],[95,38],[95,0]],52)
 alloy.turn(bronze,0,128.1,z,[[0,33],[12,21],[14,0]],42)
 for(let i=0;i<16;i++){
  const [x,,w]=polar(tau*i/16,46,0,0,z)
  cypress(s,x,123,w,28+s.random()*15)
 }
 // A covered walk links the dry side of the site to the convent.
 for(let i=-1;i<=1;i++){
  const x=i*112
  stone.block(0xc09365,x,-13,-1117,153,158,92,98,68)
  for(let j=0;j<8;j++)alloy.block(0x77583e,x-46+j*13,145,-1117,9,13,71,7,48)
 }
}

function orchard(s:Site){
 for(const d of sides){
  // Irrigation walls follow the contour. The last rows on the eastern
  // side are bare, with the old espalier stakes still in the ground.
  for(let i=0;i<19;i++){
   const x=d*(189+i*32),first=i<6?-309:i<9?-282:i<13?-179:-93
   const count=i<6?10:i<9?12:i<13?16:21
   const start=-519
   const y=11+.94*i
   s.stone.block(0xb3996b,x,-9,(start+first)/2,31.7,y+9,first-start+21,30,first-start+18)
   s.stone.block(0x697341,x,y+.09,(start+first)/2,24,.36,first-start+15)
   s.alloy.block(0x526962,x+d*13.4,y+.13,(start+first)/2,1.7,.3,first-start+15)
   for(let j=0;j<count;j++){
    const z=start+(first-start)*j/(count-1)
    if(d===1&&i>13&&s.random()<(i-13)*.19){
     s.rock.rod(umber,[x,y,z],[x+s.random(),y+10,z],.81,.36)
    }else cypress(s,x,y,z,16+7*s.random(),true)
   }
  }
  s.shadow(459*d,-334,399,302,.68)
  for(let i=0;i<28;i++){
   const x=d*(145+4*i),z=-533+i*9
   cypress(s,x,s.ground(x,z),z,31+s.random()*18)
  }
 }
 forest(s,-878,-649,233,609,163)
 forest(s,-1179,-1137,340,505,196)
}

// One draw for the whole flock. Its centre banks over the cloister while
// individual birds lag in the turn and open their wings at different rates.
function swifts(s:Site){
 const shape=new Forms()
 for(const d of sides){
  const tip:P=[4.82*d,.61,-1.7]
  shape.face(0x312922,[0,0,1.63],[2.5*d,1.34,.66],tip,[0,0,-.8])
  shape.face(0x635842,[0,.04,-.34],[d*.86,0,-1.74],[0,.04,-1.32])
 }
 const flock=new T.InstancedMesh(shape.geometry(1),s.materials.rock,71)
 flock.name='Orchard swifts'
 flock.frustumCulled=false
 flock.instanceMatrix.setUsage(T.DynamicDrawUsage)
 s.group.add(flock)
 const random=randomSequence(1736)
 const birds=Array.from({length:flock.count},()=>[random()*.72,random()-.5,random()-.5,random()*tau])
 const pose=new T.Object3D()
 let stamp=-1
 s.animate.push((time,eye,low)=>{
  flock.visible=eye.z<1540&&eye.y<1250
  if(!flock.visible)return
  const t=s.reduced?.matches?0:time,count=low?29:birds.length
  if(t===stamp&&flock.count===count)return
  stamp=t;flock.count=count
  for(let j=0;j<count;j++){
   const [delay,h,r,phase]=birds[j],a=t*.108+delay-.96
   const y=160+h*71+49*Math.sin(a*2.14+phase*.11)
   pose.position.set(Math.sin(a)*(486+r*127),y,-397+72*Math.cos(a)+r*39)
   pose.rotation.set(0,Math.atan2(486*Math.cos(a),-72*Math.sin(a)),.52*Math.sin(1.7*a+phase*.2),'YXZ')
   pose.scale.y=.74+.58*Math.sin(7.5*t+phase)
   pose.updateMatrix()
   flock.setMatrixAt(j,pose.matrix)
  }
  flock.instanceMatrix.needsUpdate=true
 })
}

export function chapterhouse(s:Site){
 s.landmark.set(0,177,-752)
 if(!s.prepared){convent(s);orchard(s)}
 swifts(s)
 plumes(s,[[489,22,-369],[598,29,-256],[756,40,-613]],0xdfb07b,146,59,261,.21)
}

const violet=0x594762,purple=0x483a4f,plum=0x6a456c,silver=0xd7ccdc

// Slender trunks break the canopy. Each pinna folds around its midrib
// and rolls over at the tip, flashing a cool silver underside.
function fern(s:Site,x:number,y:number,z:number,h:number){
 const lean=(s.random()-.5)*h*.34
 const neck:P=[x+lean,y+h*.76,z-.09*h]
 const waist:P=[x+.18*lean,y+.37*h,z]
 s.rock.rod(purple,[x,y-h*.09,z],waist,.065*h,.032*h,6)
 s.rock.rod(0x806485,waist,neck,.032*h,.017*h,5)
 const phase=s.random()*tau
 const fronds=h>132?13:9,segments=h>132?5:4
 for(let j=0;j<fronds;j++){
  const a=phase+j*2.39996,spread=.55-.286*j/fronds
  const p=(u:number,side:number):P=>{
   const dx=h*Math.sin(a),dz=h*Math.cos(a),r=u*spread
   const w=.074*side*(.4+.6*Math.sin(Math.PI*u))
   const t=.168*Math.sin(Math.PI*u)+(.377*j/fronds-.156)*u-.04*Math.abs(side)
   return [neck[0]+dx*r+dz*w,neck[1]+h*t,neck[2]+dz*r-dx*w]
  }
  const tone=s.pick([silver,0xb692be,0xc3abc5,0x966493])
  for(let i=0;i<segments;i++){
   const k=i/segments,next=(i+1)/segments
   for(const d of sides)s.rock.face(tone,p(k,0),p(next,0),p(next+.04,d*(1-k)),p(k+.069,d),.64+k,.98+k,.66+k,.5+k)
  }
 }
}

// The terraced chambers hang off a plug of volcanic rock. Bronze braces
// run from the roots of the cliff to the lip of each overhanging garden.
function eyrie(s:Site,x:number,h:number,z:number,r:number):P{
 const {stone,alloy,lamps}=s
 crag(s,x,z,r,r*1.17,h,violet,plum)
 for(let i=0;i<7;i++){
  const [u,,w]=polar(i*tau/7,r*.65,0,x,z)
  crag(s,u,w,r*(.28+s.random()*.21),r*.48,h*(.42+.45*s.random()),purple,plum)
 }
 const w=z+r*.83,y=h*.5
 for(let i=0;i<3;i++){
  const b=y+i*28,a=r*(.41+.082*i),v=w+Math.sin(i*1.22)*r*.15
  const c=i===0?0x684858:0x9a7581
  stone.turn(c,x,b,v,[[-24,a*.52,.31],[-6,a*.96],[-3,a],[0,a],[0,0]],42,1.19)
  alloy.turn(0xb28770,x,b,v,[[-5,a*1.01],[-2,a*1.025],[.46,a*.995]],42,1.19)
  if(i<2){
   stone.turn(0x301f38,x,b,v,[[0,a*.84],[30,a*.76,.44]],36,1.05)
   for(let j=-10;j<=10;j++){
    const t=j*.147,[u,,m]=polar(t,a*.9,b,x,v)
    alloy.block(0x805863,u,b,m,2.2,28,5,1.4,6,t,-Math.sin(t)*8,4)
    if((i+j)%3===0)lamps.block(0xffcc9c,u,b+6,m,1.4,6,6,1.1,7,t)
   }
  }else{
   stone.turn(purple,x,b+.01,v,[[0,a*.84],[12,a*.76],[21,a*.54],[30,a*.12],[30,0]],38,1.07)
   for(let j=-11;j<=11;j++){
    const t=j*.133,[u,,m]=polar(t,a*.9,b,x,v)
    cypress(s,u,b,m,9+14*s.random(),true)
   }
  }
 }
 for(let i=0;i<8;i++){
  const a=tau*i/8
  const foot=polar(a,r*.19,y*.43,x,z+r*.42)
  const tip=polar(a,r*.4,y-4,x,w)
  alloy.rod(0x9d7663,foot,tip,3,1.64,6)
 }
 fern(s,x,h*.67,z,h*.42)
 // A lower shelf of silver foliage outside the hanging cells.
 for(let i=0;i<11;i++){
  const [u,,m]=polar((i-5)*.298,r*(.85+.22*s.random()),0,x,z)
  fern(s,u,s.ground(u,m),m,44+s.random()*87)
 }
 return [x,y,w]
}

function suspension(s:Site,a:P,b:P){
 const point=(t:number,d:number,h:number,sag:number):P=>[
  a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t+h-sag*4*t*(1-t),a[2]+(b[2]-a[2])*t+d]
 const steps=27
 for(let j=0;j<steps;j++){
  const t=j/steps,v=(j+1)/steps
  s.rock.face(0x766162,point(t,-5,-2,14),point(v,-5,-2,14),point(v,5,-2,14),point(t,5,-2,14))
  for(const d of sides){
   const deck=point(t,5*d,-2,14),cable=point(t,6*d,39,48)
   s.alloy.rod(0x998276,deck,point(v,5*d,-2,14),1.2,1.2,4)
   s.alloy.rod(0x926d5c,cable,point(v,6*d,39,48),.82,.82,4)
   s.alloy.rod(0xd0a48a,deck,cable,.46,.46,4)
   if(j%4===0)s.lamps.rod(0xffc089,deck,point(t+.017,5*d,-2,14),1.26,1.26,4)
  }
 }
}

function seedPods(s:Site){
 // The violet seed pods catch the updraft in the space between the
 // cliffs. They trail fine stalks under their pale, umbrella-like tufts.
 const spore=new Forms()
 spore.turn(0xf6d8d1,0,0,0,[[-.38,.05],[-.2,2.5],[1.16,.85],[1.5,0]],7)
 spore.rod(0xd5a47f,[0,0,0],[.5,-4,0],.21,.38,4)
 spore.rod(0x945876,[.5,-4,0],[.56,-6.8,0],.87,.19,4)
 const n=164,mesh=new T.InstancedMesh(spore.geometry(1),s.materials.rock,n)
 mesh.name='Drifting seed pods'
 mesh.frustumCulled=false
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 s.group.add(mesh)
 const random=randomSequence(6367),pods=Float32Array.from({length:n*5},random)
 const pose=new T.Object3D()
 let stamp=-1
 s.animate.push((time,eye,low)=>{
  mesh.visible=eye.z<1090&&eye.y<930
  if(!mesh.visible)return
  const t=s.reduced?.matches?0:time,count=low?42:n
  if(t===stamp&&mesh.count===count)return
  stamp=t;mesh.count=count
  for(let i=0;i<count;i++){
   const k=i*5,a=pods[k]*tau+t*.29
   const rise=(pods[k+1]+(.011+pods[k+2]*.013)*t)%1
   const x=(pods[k+3]-.56)*1391+rise*127+11*Math.sin(a)
   const z=-309-pods[k+4]*186+15*Math.cos(a)
   pose.position.set(x,18+rise*352,z)
   pose.rotation.set(.37*Math.sin(a),a,-.4+.26*Math.cos(a))
   pose.scale.setScalar((.58+pods[k]*.97)*Math.min(1,rise*9,(1-rise)*9))
   pose.updateMatrix()
   mesh.setMatrixAt(i,pose.matrix)
  }
  mesh.instanceMatrix.needsUpdate=true
 })
}

export function rossak(s:Site){
 s.landmark.set(-95,226,-763)
 if(!s.prepared){
  let last:P|undefined
  for(const [x,h,z,r] of [[-982,458,-1189,179],[-643,332,-788,132],[-348,493,-944,141],[-78,577,-856,152],[253,376,-1061,146],[622,452,-804,167],[917,259,-691,133]]){
   const here=eyrie(s,x,h,z,r)
   if(last)suspension(s,last,here)
   last=here
  }
  for(const d of sides){
   forest(s,d*589,-588,345,469,342)
   forest(s,d*807,-1037,570,519,252)
   forest(s,d*590,-6,166,539,229)
   for(let i=0;i<23;i++){
    const x=d*(354+s.random()*457),z=-598+s.random()*631
    fern(s,x,s.ground(x,z),z,81+99*s.random())
   }
  }
  forest(s,0,-665,602,369,305)
 }
 seedPods(s)
 plumes(s,[[-729,114,-578],[-340,60,-610],[96,53,-510],[332,141,-715],[671,37,-553]],0xc9a9c5,168,96,226,.32)
}

const limestone=0xe0ca9f,copper=0x5e9488,quay=0x947352
const spanX=-368

function starda(s:Site){
 const {stone,alloy,lamps}=s
 const x=89,z=-938
 s.shadow(x,z,605,433,.8)
 // The workshop hill follows an exposed sandstone bluff. Separate
 // retaining walls step back from the quay to the high instrument halls.
 crag(s,x,z-49,392,223,186,0x92745e)
 for(let j=0;j<5;j++){
  const y=29+j*29,r=426-j*49,u=x+j*13,w=z+j*8
  stone.turn(0xb39472,u,0,w,[[-18,r],[y-5,r*.95],[y,r*.94],[y,0]],68,.68,false,0,tau,.62)
  alloy.turn(0x86593a,u,y,w,[[-6,r*.955],[-4,r*.96],[-3,r*.95]],68,.68,false,0,tau,.62)
  for(let i=0;i<32;i++){
   const a=(i-15.5)*.084,sq=(t:number)=>Math.sign(t)*Math.pow(Math.abs(t),.62)
   const px=u+sq(Math.sin(a))*r*.867,pz=w+sq(Math.cos(a))*r*.596
   if((i+j)%3===0)cypress(s,px,y-.5,pz,23+s.random()*18)
   else{
    const h=12+s.random()*11
    stone.block(limestone,px,y+.1,pz,23,h,26,19,23,a)
    alloy.block(copper,px,y+h+.13,pz,24,7,26,18,8,a)
   }
  }
 }
 // The instrument roofs overlap like metal scales. A dark gap below
 // each eave is interrupted only by the supporting brackets.
 const dome=(x:number,y:number,z:number,r:number)=>{
  stone.turn(limestone,x,y,z,[[-49,r*1.04],[0,r*.93],[0,0]],45)
  alloy.turn(recess,x,y,z,[[0,r*.87],[.11*r,r*.87]],38)
  for(let i=0;i<24;i++){
   const a=i*tau/24,[u,,w]=polar(a,.91*r,0,x,z)
   stone.block(limestone,u,y-.13*r,w,.13*r,.24*r,.11*r,.18*r,.16*r,a)
  }
  alloy.turn(copper,x,y,z,[[.09*r,0],[.09*r,r*1.14],[.13*r,r*1.13],[.28*r,.94*r],[.37*r,.91*r],
   [.49*r,.81*r],[.62*r,.62*r],[.7*r,.41*r],[.73*r,.22*r],[.82*r,.09*r],[.84*r,0]],52)
  alloy.turn(0xd0a25c,x,y,z,[[.12*r,1.14*r],[.15*r,1.138*r],[.166*r,1.12*r]],50)
  alloy.rod(bronze,[x,y+r*.78,z],[x,y+r*1.17,z],r*.026,.41,7)
 }
 for(const [u,w,h,r] of [[-185,-55,258,79],[221,-45,227,77],[-74,-82,289,63],[41,-48,341,105],[142,58,250,51],[-92,86,213,62]]){
  stone.turn(0xc8ad85,x+u,0,z+w,[[87,r*1.22],[h-37,r*.92],[h-35,0]],46)
  dome(x+u,h,z+w,r)
  // Open loggias sit under the overhanging stone collar. Each bay
  // tapers with its own tower so it reads from the river as well.
  const radius=(y:number)=>r*(1.22-.30*(y-87)/(h-124))
  const lo=h-81,hi=h-49
  alloy.turn(0x323331,x+u,0,z+w,[[lo,radius(lo)+1],[hi,radius(hi)+1]],41)
  alloy.turn(0x946139,x+u,0,z+w,[[lo-1,radius(lo)+.42],[lo,radius(lo)+4],[lo+2,radius(lo)+4],[lo+3,radius(lo)]],41)
  for(let i=-11;i<=11;i++){
   const a=i*.178,tip=polar(a,radius(hi)+1,hi+.3,x+u,z+w)
   const foot=polar(a,radius(lo)+1,lo,x+u,z+w)
   stone.rod(limestone,foot,tip,3,2.4,6)
  }
 }
 // Tall, paired bronze field poles rise out of the largest hall.
 for(const d of sides){
  const u=x+41+68*d,v=z-48
  alloy.rod(0x795b3b,[u,341,v],[u,495,v],5.3,1.7,8)
  for(let j=0;j<14;j++){
   const y=431+j*4.6,r=4+9*Math.sin(j/13*3.14)
   alloy.turn(bronze,u,y,v,[[0,2],[0,r],[2,r],[2,2]],15)
  }
  lamps.rod(0xffe6b7,[u,493,v],[u,500,v],2.1,1.1)
 }
 for(const d of sides){
  for(let i=0;i<64;i++){
   const u=x+d*(391+s.random()*579),w=riverZ(u)-176-s.random()*477
   const h=31+s.random()**2*147,r=21+s.random()*37
   stone.block(s.pick([limestone,0xb4977a,0xd1ad85]),u,-14,w,r*2,h+14,r*2.1,r*1.61,r*1.61)
   const facade=(a:number,y:number):P=>[u+a*r,y,w+r*(1.05-.245*(y+14)/(h+14))+.76]
   for(let j=0;j<3&&h>j*28+24;j++){
    const y=h-20-j*26
    for(let k=-3;k<=3;k++){
     const v=k*.21
     alloy.face(0x46392f,facade(v-.054,y),facade(v+.054,y),facade(v+.054,y+12),facade(v-.054,y+12))
    }
   }
   if(i%5===0)dome(u,h+23,w,r*.76)
   else{
    alloy.block(0x566458,u,h+.15,w,r*1.65,7,r*1.61,r,1.03*r)
    stone.block(0xbba182,u,h+7.26,w,r*.91,8,r*.74)
   }
  }
  forest(s,d*832,-862,276,184,147)
  forest(s,d*618,-89,231,141,163)
 }
}

function levee(s:Site){
 // The span crosses the current diagonally. Its underside is a high
 // parabola, leaving clear water for a loaded barge in either direction.
 const point=(t:number,d:number,h:number):P=>[spanX+157*t+d,h,riverZ(spanX+157*t)+159*t]
 const deck=(t:number)=>83-44*t*t
 const soffit=(t:number)=>71-116*t*t
 const n=48
 for(let j=0;j<n;j++){
  const a=2*j/n-1,b=2*(j+1)/n-1
  const p=(u:number,d:number)=>point(u,d,deck(u))
  const q=(u:number,d:number)=>point(u,d,soffit(u))
  s.rock.face(0x4f4d43,p(a,-20),p(b,-20),p(b,20),p(a,20))
  s.rock.face(quay,q(a,20),q(b,20),q(b,-20),q(a,-20))
  for(const d of sides){
   const f=d*20
   s.rock.face(0xc59f76,p(a,f),p(b,f),q(b,f),q(a,f),1,1,.6,.6)
   s.stone.rod(limestone,q(a,f),q(b,f),3,3,7)
   s.alloy.rod(bronze,p(a,f),p(b,f),2.7,2.7,6)
   if(j%3===0){
    s.alloy.rod(0x6a5942,p(a,f),point(a,f,deck(a)+9),.77,.57,5)
    s.lamps.rod(s.lamp,point(a,f,deck(a)+8),point(a,f,deck(a)+11),1,1,4)
   }
  }
 }
 for(const d of sides){
  const [x,,z]=point(d,0,0)
  s.stone.block(quay,x,-17,z,93,56,86,65,56)
  for(const sign of sides){
   const u=x+sign*25
   s.stone.block(limestone,u,37,z,14,39,14,11,11)
   s.alloy.block(copper,u,76,z,18,12,17,5,5)
  }
  for(let j=0;j<16;j++)s.stone.block(limestone,x,-11,z+d*(30+j*5),44,49-j*2,5.1)
 }
 for(let i=0;i<58;i++){
  const u=-1205+42*i,w=riverZ(u)-115
  s.stone.block(0x987552,u,-13,w,44,25,66,42,50,.03*Math.cos(i))
  s.stone.block(0xc1ac83,u,12.12,w,40,1.2,46)
  if(i%5===0){
   const top:P=[u,43,w],end:P=[u-8,37,w+34]
   s.alloy.rod(umber,[u,13,w],top,2.4,1.5)
   s.alloy.rod(bronze,[u,21,w],end,2,1.36)
   s.alloy.rod(umber,top,end,.49,.49)
   s.alloy.rod(recess,end,[u-8,19,w+34],.38,.38)
  }else if(i%2===0)cypress(s,u,13,w,23+s.random()*13)
 }
}

function barges(s:Site){
 const hull=new Forms()
 hull.turn(0x513b2c,0,0,0,[[-3,5],[2,8],[4,8.5],[4,0]],28,3,false,0,tau,.69)
 hull.turn(0xd0a466,0,0,0,[[2.9,8.36],[3.6,8.54]],28,3,false,0,tau,.69)
 hull.block(0x795048,0,4,-11,11,5,14)
 hull.block(copper,0,9,-11,13,1.42,16,10,14)
 hull.rod(umber,[0,3,2],[0,38,-5],.83,.41,6)
 hull.rod(umber,[0,16,22],[0,38,-5],.51,.45,5)
 // A filled, battened lateen sail. Wind bulges the cloth on each tack
 // while the mast and boom stay straight.
 const point=(u:number,v:number):P=>[
  6*Math.sin(Math.PI*u)*(1-v),7+9*u+v*(30.7-9*u),-3+25*u-v*(2+25*u)]
 for(let i=0;i<9;i++){
  const a=i/9,b=(i+1)/9
  hull.face(i===2||i===7?0xae5934:0xf9dfaa,point(a,0),point(b,0),point(a,1),undefined,.72,.72,1.61)
  hull.rod(0x735445,point(a,0),point(a,1),.13,.07,4)
 }
 const lead=s.mount(hull,s.materials.rock,'Starda river barge',s.group,38)
 for(const [i,start] of [-91,264,509,-764,-1512,1090,1826].entries()){
  const boat=i===0?lead:lead.clone()
  if(i)s.group.add(boat)
  const d=i%2===0?1:-1
  boat.scale.setScalar(i%3===0?.81:1)
  s.animate.push((time,eye,low)=>{
   const t=s.reduced?.matches?0:time
   const x=(start+2600+((d*t*7.9)%5200)+5200)%5200-2600
   boat.visible=!low||Math.abs(x-eye.x)<1220
   if(!boat.visible)return
   const z=riverZ(x),dz=riverZ(x+1)-riverZ(x-1)
   boat.position.set(x,-1.28+.17*Math.sin(.94*t+i),z+24*d)
   boat.rotation.set(0,Math.atan2(2*d,dz*d),.026*Math.cos(t+i),'YXZ')
  })
 }
}

export function poritrin(s:Site){
 s.landmark.set(130,236,-977)
 if(!s.prepared){starda(s);levee(s)}
 barges(s)
 plumes(s,[[-911,25,-722],[-532,93,-911],[334,51,-808],[759,84,-610]],0xbcd8d0,132,64,178,.19)
}
