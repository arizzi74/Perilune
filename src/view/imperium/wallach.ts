import * as T from 'three'
import {Forms,polar,tau,type P,type Section} from './forms'
import {crag} from './landscape'
import type {Site} from './site'
import {plumes} from './weather'

const basalt=0x686c71, ash=0x90979d, slate=0x42484e, night=0x171e26
const pewter=0x767d82, brass=0xb19c79, frost=0xd1dde1, glass=0xc4edff
const daisZ=-475

// The quarry halls are hollow at the front. Each meridian starts at a
// different height over the arch, then runs up to the circular skylight.
function hall(s:Site,x:number,z:number,r:number,h:number,heading:number){
 const large=r>220,n=large?96:64,rows=large?27:18,span=large?7:r>170?5:3
 const base=s.ground(x,z)+r*.049
 const stone=s.stone,rock=s.rock,metal=s.alloy
 const at=(a:number,radius:number,height:number)=>polar(heading+a,r*radius,base+h*height,x,z)
 const points:P[]=[],tones:number[]=[],shades:number[]=[]
 const end=1.465
 const opening=r>300?.58:r>170?.675:.54
 const spring=(j:number)=>Math.abs(j)>=span?0:opening*Math.sqrt(1-(j/span)**2)
 for(let row=0;row<=rows;row++){
  const t=row/rows
  const joint=(row%3===0?.993:1)+s.random()*.004
  for(let i=0;i<n;i++){
   const j=i-n/2,a=tau*j/n
   const angle=t*end+spring(j)*(1-t)**1.43
   const u=Math.sin(angle)
   const weather=.5+.3*Math.sin(a*7+u*5)+.2*Math.sin(13*a-u*34)
   const ledge=row&&row<rows?joint+.002*(s.random()-.5)+.004*weather:1
   const ridge=1+.001*Math.cos(21*a+.3*u)+.001*Math.sin(49*a)
   const radius=Math.cos(angle)*ledge*(row&&row<rows?ridge:1)
   points.push(at(a,radius,u))
   const snow=u+.095*weather+.08*s.random()
   tones.push(snow>1.143?frost:snow>1.09?ash:basalt)
   shades.push((.61+.42*u+.13*weather)*(.93+.14*s.random())*(row%3===0?.89:1))
  }
  points.push(points[points.length-n]);tones.push(tones[tones.length-n]);shades.push(shades[shades.length-n])
 }
 rock.surface(points,tones,shades,n+1)
 stone.turn(slate,x,base,z,[[-base-24,r*1.07,.3],[-r*.024,r*1.062],[0,r*1.036],[0,0]],n)
 stone.turn(ash,x,base,z,[[-.024*r,1.064*r],[-.021*r,1.066*r],[-.018*r,1.062*r]],n)
 const high=base+h*Math.sin(end),lip=r*Math.cos(end)
 stone.turn(ash,x,high,z,[[0,lip*1.02],[2,lip],[3,.87*lip],[1,.74*lip],[-.04*r,.67*lip,.24]],36)
 metal.turn(night,x,high-.04*r,z,[[0,.69*lip],[0,0]],24)
 metal.turn(brass,x,high,z,[[2.6,.956*lip],[3.3,.921*lip],[3.3,.89*lip]],36)

 // Deep, splayed stone soffit. The return is darker at the back, where a
 // row of narrow doors cuts into a second curved surface.
 const portal=(i:number,depth:number,scale=1)=>{
  const t=spring(i)
  return at(i*tau/n,Math.cos(t)*(1-depth)+.48*depth,Math.sin(t)*scale)
 }
 for(let j=-span;j<span;j++){
  const edge=(depth:number,light:number,next:number,dye:number,color:number)=>{
   rock.face(color,portal(j,depth),portal(j+1,depth),portal(j+1,next),portal(j,next),light,light,dye,dye)
  }
  edge(0,1.05,.08,.64,ash)
  edge(.08,.64,.18,.4,basalt)
  edge(.18,.22,.21,.23,night)
  edge(.21,.56,.91,.14,slate)
  edge(.91,.18,1,.09,night)
  const a=portal(j,1),b=portal(j+1,1)
  stone.face(night,portal(j,1,0),portal(j+1,1,0),b,a,.42,.42,.34,.34)
 }
 const doors=r>300?3:r>170?1:0
 for(let i=-doors;i<=doors;i++){
  const a=i*.12,ht=h*(.35-.024*i*i),angle=heading+a
  const [u,,v]=at(a,.488,0)
  const w=r*(i?.039:.078)
  metal.block(slate,u,base,v,w,ht,w*.34,w*.6,w*.34,angle)
  const [p,,q]=at(a,.508,0)
  metal.block(night,p,base,q,w*.44,ht*.92,w*.19,w*.14,w*.19,angle)
  s.lamps.block(i?brass:glass,p,base+ht*.06,q,w*.047,ht*.76,w*.24,w*.033,w*.24,angle,0,0,1.7)
 }
 for(let j=0;j<6;j++){
  const height=base/6,outer=r*(1.047+.027*j)
  stone.turn(j%2?ash:basalt,x,base-(j+1)*height,z,[[0,outer,.49],[height,outer],[height,outer-.033*r]],18,1,false,heading-.38,.76)
 }
 s.shadow(x,z,1.24*r,1.22*r,.77)
}

// A long stair meets a tiered stone podium. Only the narrow capillary
// grooves carry light so the working landing circle stays unambiguous.
function court(s:Site){
 const z=daisZ,a=s.stone
 s.shadow(0,z,282,285,.83)
 a.turn(slate,0,0,z,[[-17,212],[5,212],[10,207],[12,202]],96)
 a.turn(ash,0,0,z,[[12,202,.64],[15,203],[49,168],[51,165],[51,0]],96)
 s.alloy.turn(night,0,0,z,[[51.1,156],[51.1,0]],96)
 for(const r of [48,64,76,108,136,149]){
  s.alloy.turn(r===108?brass:pewter,0,51.25,z,[[0,r],[0,r-1.25]],96)
 }
 for(let i=0;i<48;i++){
  const t=i*tau/48
  s.alloy.turn(slate,0,51.3,z,[[0,154],[0,i%3?128:68]],1,1,false,t,.0031)
  if(i%3===0)s.lamps.turn(glass,0,51.42,z,[[0,152],[0,151]],2,1,false,t,.023)
 }
 s.shadow(0,z,80,77,.76,51.65)
 for(let i=0;i<44;i++){
  const f=(i+1)/44,h=51.36*f,w=48-f*13
  a.block(i%4?basalt:ash,0,-6,-171-i*3.59,w,6+h,5)
 }
 for(const sign of [-1,1]){
  const x=sign*25.6
  a.block(slate,x,-6,-247,6,60,158,4,14,0,-sign*6.7,-74)
  s.alloy.rod(pewter,[x,1,-166],[sign*19,54,-314],1.3,1.07,6)
  s.lamps.rod(glass,[x-sign*1.8,1.1,-166],[sign*17.6,54,-314],.23,.23)
 }
}

// Dark overlapping plates wrap a vertical lifting body. The narrow gaps
// between adjacent shells show the inner pressure vessel as it turns.
function courier(s:Site){
 const body=new Forms(),light=new Forms()
 const section:Section[]=[[-77,0],[-75,10],[-71,18],[-64,25],[-54,32],[-42,37],[-28,41],[-10,43],[7,42.4],[24,40],[43,34.4],[57,28.3],[72,20.2],[82,12.4],[86,7],[87,0]]
 body.turn(night,0,0,0,section,56)
 const plates=section.slice(2,-1).map<Section>(([y,r])=>[y,r+1.6,.84+y*.002])
 for(let i=0;i<9;i++){
  const a=i*tau/9
  body.turn(i%3?slate:0x505458,0,0,0,plates,7,1,false,a+.009,tau/9-.018)
  body.turn(pewter,0,0,0,[[-70,21],[-61,31],[-49,37.6],[-37,41.5],[-29,42.9]],3,1,false,a-.062,.124)
  body.turn(night,0,0,0,[[-68,24.3],[-60,31.8],[-46,39.2]],3,1,false,a-.045,.09)
  light.rod(glass,polar(a,26.8,-65.8),polar(a,32.7,-59),1.46,1.21,7)
 }
 body.turn(pewter,0,0,0,[[-76,10],[-73.7,16],[-69,20],[-68,16]],40)
 light.turn(glass,0,0,0,[[-76.3,8],[-75.2,12.6]],32)
 body.turn(slate,0,0,0,[[82,14.4],[86.6,8.7],[87.32,0]],40)
 const pod=s.mount(body,s.materials.alloy,'Quarry courier',s.group,32)
 s.mount(light,s.materials.lamps,'Suspensor ports',pod)
 pod.position.set(0,156,daisZ)
 s.animate.push(time=>{
  const t=s.reduced?.matches?0:time
  pod.rotation.set(.013*Math.sin(t*.23),t*.057,.019*Math.cos(t*.17))
  pod.position.y=156+6*Math.sin(t*.31)
 })
}

// Hot water fills small irregular basins cut into the frost. The surface
// stays level, while the outside lip follows the actual collision terrain.
function spring(s:Site,water:Forms,x:number,z:number,rx:number,rz:number){
 const n=48,phase=tau*s.random()
 const shore=Array.from({length:n},(_,i)=>{
  const a=tau*i/n
  const f=1+.134*Math.sin(a*3+phase)+.093*Math.cos(a*7-phase)+.063*s.random()
  return [rx*f*Math.sin(a),rz*f*Math.cos(a)]
 })
 const level=Math.max(...shore.map(([u,v])=>s.ground(x+u,z+v)))+.69
 const centre:P=[x,level,z]
 const at=(i:number,r:number,h:number):P=>{
  const [u,v]=shore[i%n]
  return [x+r*u,h,z+r*v]
 }
 const edge=(i:number):P=>{
  const [u,,v]=at(i,1.15,0)
  return [u,s.ground(u,v)-1,v]
 }
 const wave=(i:number)=>.5+.5*Math.sin(i*tau*5/n+phase)
 for(let i=0;i<n;i++){
  const j=i+1
  const mid=(k:number)=>at(k,.67+.16*wave(k),level)
  const lip=(k:number)=>at(k,1.035,level+.7+1.4*wave(k))
  water.face(0x639ec1,centre,mid(i),mid(j),undefined,.49,.87,.87)
  water.face(0x72b5cf,mid(i),at(i,1,level),at(j,1,level),mid(j),.67,1.23,1.23,.67)
  s.rock.face(frost,at(i,1,level),lip(i),lip(j),at(j,1,level),.74,1.3,1.3,.74)
  s.rock.face(frost,lip(i),edge(i),edge(j),lip(j),1.3,.61,.61,1.3)
 }
}

export function wallach(s:Site){
 s.landmark.set(0,156,daisZ)
 // Leave a clear notch behind the central craft from the approach and pad.
 hall(s,557,-992,378,392,-.92)
 hall(s,-592,-957,322,331,.92)
 hall(s,-419,-523,193,194,.57)
 hall(s,735,-533,230,221,-.67)
 hall(s,-893,-508,211,167,.73)
 hall(s,383,-471,136,137,-.4)
 hall(s,980,-901,247,279,-.59)
 hall(s,-971,-930,272,237,.74)
 for(const sign of [-1,1]){
  for(let i=0;i<7;i++){
   crag(s,sign*(829+i*133),-1376-s.random()*277,163,126,118+164*s.random(),ash,frost)
  }
 }
 court(s)
 courier(s)
 const water=new Forms()
 spring(s,water,-504,-108,182,155)
 spring(s,water,448,-104,148,174)
 spring(s,water,-323,133,64,64)
 spring(s,water,-614,294,188,119)
 spring(s,water,663,221,243,156)
 spring(s,water,812,-146,130,103)
 s.mount(water,new T.MeshStandardMaterial({roughness:.18,metalness:.09,vertexColors:true}),'Thermal pools')
 plumes(s,[[-399,4,-185],[375,4,-177],[-725,9,228],[621,6,181]],0xd0e6f4,128,45,144,.29)
}
