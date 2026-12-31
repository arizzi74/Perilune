import * as T from 'three'
import {TAU} from '../../sim/math'

export type ConvoyStyle='ore'|'escort'|'works'|'transport'
type Point=[number,number,number]
type Section=[z:number,width:number,top:number,bottom:number]
const iron=0x423e38,alloy=0x978573,carbon=0x1e2021,brass=0xc28651,lit=0xffd099
const colours=new Map<number,T.Color>()

// One static vertex-coloured hull, one light array and, on Ix, one
// independently turning assembly. All dimensions below are metres.
class Plates {
 private xyz:number[]=[]
 private colour:number[]=[]
 constructor(private small=false){}
 private face(points:Point[],paint:number,shade=1){
  let rgb=colours.get(paint)
  if(!rgb){rgb=new T.Color(paint);colours.set(paint,rgb)}
  for(let i=2;i<points.length;i++){
   for(const p of [points[0],points[i-1],points[i]]){
    this.xyz.push(...p)
    this.colour.push(rgb.r*shade,rgb.g*shade,rgb.b*shade)
   }
  }
 }
 // The taper is continuous between decks. An individual course can have
 // a different finish without laying a second skin on top of a bulkhead.
 hull(x:number,scheme:number[],sections:Section[],end=scheme[0]){
  let before:Point[]=[]
  for(const [i,[z,w,top,bottom]] of sections.entries()){
   const a=top-(top-bottom)*.28,b=bottom+(top-bottom)*.24
   const section=this.small?[[-w,top],[w,top],[w,bottom],[-w,bottom]]:
    [[-.69*w,top],[.69*w,top],[w,a],[w,b],[.76*w,bottom],[-.76*w,bottom],[-w,b],[-w,a]]
   const ring:Point[]=section.map(([u,y])=>[x+u,y,z])
   if(!i)this.face(ring,end,.88)
   else for(let j=0;j<ring.length;j++){
    const k=(j+1)%ring.length
    this.face([before[j],ring[j],ring[k],before[k]],scheme[(i-1)%scheme.length],[1,.9,.82,.62,.56,.63,.79,.91][this.small?j*2:j])
   }
   before=ring
  }
  this.face(before.reverse(),end,.75)
 }
 box(x:number,y:number,z:number,w:number,h:number,l:number,paint:number,roll=0){
  const c=Math.cos(roll),s=Math.sin(roll)
  const side=(d:number):Point[]=>[[-w,h],[w,h],[w,-h],[-w,-h]].map(([a,b])=>[x+(a*c-b*s)*.5,y+(a*s+b*c)*.5,z+d*l*.5])
  const a=side(-1),b=side(1)
  this.face(a,paint)
  for(let i=0;i<4;i++){const j=(i+1)%4;this.face([a[i],b[i],b[j],a[j]],paint,i===2?.62:1)}
  this.face(b.reverse(),paint)
 }
 // Recessed gallery between two decks. Small breaks suggest partitions
 // without a separate material or a draw for every window.
 windows(x:number,y:number,z:number,step:number,count:number,paint=lit){
  for(let i=0;i<count;i++){
   const w=step*(i%3===0?.37:.72)
   this.box(x+(i-(count-1)*.5)*step,y,z,w,8,6,i%4===1?0x9d6943:paint)
  }
 }
 ring(x:number,y:number,z:number,r:number,t:number,w:number,paint:number,count=22){
  const row=(i:number):Point[]=>{
   const a=i/count*TAU,c=Math.cos(a),s=Math.sin(a)
   return [[r,-w],[r,w],[r-t,w],[r-t,-w]].map(([radius,d])=>[x+c*radius,y+s*radius,z+d*.5])
  }
  let prev=row(0)
  for(let i=1;i<=count;i++){
   const next=row(i)
   for(let j=this.small?1:0;j<4;j+=this.small?2:1){
    const k=(j+1)%4
    this.face([prev[j],next[j],next[k],prev[k]],paint,j===2?.42:i%4?.96:.66)
   }
   prev=next
  }
 }
 sphere(x:number,y:number,z:number,w:number,h:number,l:number,paint:number){
  const arc=(a:number,b:number):Point=>[x+w*Math.sin(a)*Math.sin(b),y+h*Math.cos(a),z+l*Math.cos(b)*Math.sin(a)]
  for(let i=0;i<10;i++)for(let j=0;j<18;j++){
   const a=i*Math.PI/10,b=j*TAU/18,c=(i+1)*Math.PI/10,d=(j+1)*TAU/18
   const quad=[arc(a,b),arc(c,b),arc(c,d),arc(a,d)]
   if(i===0)quad.pop()
   if(i===9)quad.splice(1,1)
   this.face(quad,paint,i===5?.49:j%5?.91:.74)
  }
 }
 finish(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.colour,3))
  g.computeVertexNormals();g.computeBoundingSphere()
  return g
 }
}

// Paired ore bins clamped to a dark, longitudinal keel. Projecting
// trusses and the raised wheelhouse leave a fork in the bow silhouette.
function ore(p:Plates,l:Plates){
 const ochre=0xb58456,silt=0xdebe8f,oxide=0x855234
 p.hull(0,[iron,alloy,iron,oxide],[[-1025,110,101,-177],[-842,203,181,-251],[490,245,223,-213],[797,195,186,-146],[938,126,126,-106]])
 p.hull(0,[oxide,ochre,iron],[[-518,124,142,54],[-285,168,354,96],[75,194,336,75],[315,94,149,102]])
 p.box(0,296,-253,358,37,106,carbon)
 l.box(0,294,-307,259,13,9,lit)
 p.box(0,57,-1025,135,28,21,carbon)
 l.windows(0,59,-1038,21,6)
 p.box(0,41,941,179,66,23,carbon)
 l.windows(0,49,954,19,9)
 l.windows(0,25,954,27,6)
 for(const s of [-1,1]){
  const x=s*568
  p.hull(x,[iron,oxide,ochre,oxide],[[-934,183,116,-212],[-764,310,191,-238],[580,329,176,-243],[756,278,136,-201],[802,181,99,-142]],oxide)
  for(let i=0;i<4;i++){
   const z=-719+i*321,t=199+i%2*34
   p.hull(x,[iron,i%2?silt:ochre,oxide],[[z,281,148,-201],[z+37,356,t,-277],[z+268,351,t-8,-279],[z+304,312,124,-201]],iron)
   p.box(x,t-9,z+117,449,35,135,i%2?ochre:oxide)
   p.box(s*914,-44,z+152,41,97,212,iron)
   p.box(s*939,-45,z+141,22,32,144,alloy)
   l.box(s*952,-44,z+114,8,8,46,lit)
   p.box(s*272,-30,z+285,233,138,85,carbon)
  }
  p.hull(s*426,[iron,alloy],[[-911,87,20,-219],[-870,96,44,-205],[-638,91,16,-168]])
  l.box(x,-69,-938,185,20,19,lit)
  p.box(x,20,-941,218,46,20,iron)
  l.windows(x,22,-954,31,7)
  p.ring(x,-46,819,142,46,183,carbon,12)
  p.ring(x,-46,894,128,26,63,alloy,12)
  l.ring(x,-46,876,99,26,22,0xffa957,12)
 }
}

// A long obsidian carapace with suspended side pods and a pair of white
// docking slits. Light catches the raised armor around the waist.
function escort(p:Plates,l:Plates){
 const black=0x2b2c2d,grey=0x535655
 p.sphere(0,0,0,571,383,1114,black)
 p.sphere(0,24,237,626,306,538,grey)
 p.ring(0,0,1036,242,48,184,black)
 l.ring(0,0,1095,190,49,20,0xe6e1d3)
 p.box(0,36,-1061,486,70,113,carbon)
 l.box(0,36,-1119,377,37,29,0xf5ebda)
 l.windows(0,9,-1123,29,15,0x93acc2)
 l.windows(0,-29,-1118,19,11,0xdfd5c7)
 for(const s of [-1,1]){
  p.box(573*s,-42,2,621,86,224,black,-s*.29)
  p.sphere(794*s,-157,-96,158,179,746,grey)
  p.sphere(794*s,-138,-178,172,184,484,0x353838)
  p.box(794*s,-118,-787,235,32,115,carbon)
  l.box(794*s,-118,-846,184,29,23,0xf4eee2)
  l.box(794*s,-147,642,113,43,35,0xb7bdce)
  for(let k=0;k<6;k++){
   const z=-398+k*130
   p.box(918*s,-120,z,47,83,42,black)
   l.box(945*s,-120,z,9,8,20,0xaed3ea)
  }
  for(let i=0;i<5;i++){
   const z=-533+174*i,h=338+42*Math.sin((i+1)*.52)
   p.box(141*s,h-64,z,213,133,81,black,-.31*s)
  }
 }
}

// Twin annular freight motors. Both flywheels use the same mesh and
// opposite angular velocities, independent of the ship's own bank.
function works(p:Plates,l:Plates,w:Plates){
 const green=0x47736e,pearl=0xb9c4af
 p.hull(0,[brass,green,iron,green],[[-977,86,82,-93],[-793,136,157,-168],[-273,186,202,-183],[429,184,231,-191],[990,78,87,-83]],green)
 p.box(0,18,0,1706,131,197,carbon)
 p.box(0,22,-978,113,35,12,iron)
 l.windows(0,25,-987,18,6,0xcafefb)
 p.box(0,3,985,99,112,22,iron)
 for(let i=0;i<3;i++)l.windows(0,28-i*27,999,14,6,0xcafefb)
 for(const s of [-1,1]){
  const x=s*592
  p.ring(x,0,0,449,55,194,green,24)
  p.ring(x,0,-103,432,26,57,brass,24)
  l.ring(x,0,-123,405,17,18,0xb1f7e7,24)
  l.ring(x,0,91,396,28,21,0x71deda,24)
  p.hull(x,[green,pearl,iron],[[-678,53,47,-52],[-582,99,118,-116],[243,112,144,-113],[633,93,76,-87]],green)
  p.ring(x,0,638,78,28,117,iron,10)
  l.box(x,0,677,73,53,42,0x8fe6dc)
  l.box(x,5,-681,72,17,9,0xc8f3ed)
  for(let i=0;i<3;i++){
   p.box(x,82,-517+i*131,96,44,37,alloy)
   l.box(x,105,-517+i*131,68,6,21,0xc8f3ed)
  }
 }
 w.ring(0,0,0,341,56,89,pearl,24)
 for(let i=0;i<6;i++){
  const a=i*TAU/6,c=Math.cos(a),s=Math.sin(a)
  w.box(201*c,201*s,0,229,38,44,green,a)
  w.box(316*c,316*s,0,95,134,116,i%2?green:brass,a)
 }
}

// Caladan sea transports carry broad suspended weather decks. A bronze
// strip separates the bays from a high, stepped navigation bridge.
function transport(p:Plates,l:Plates){
 const blue=0x465b63,putty=0xc2b89d,pale=0xe0d5b9
 p.hull(0,[blue,putty,blue],[[-850,446,34,-93],[-657,830,153,-128],[262,968,157,-117],[760,632,41,-96]],putty)
 p.hull(0,[iron,blue,alloy],[[-973,143,83,-178],[-741,326,185,-244],[587,343,186,-208],[968,177,71,-105]],blue)
 p.hull(0,[putty,blue,putty],[[-308,212,134,55],[-164,272,298,94],[247,246,287,92],[489,213,121,73]])
 p.box(0,299,37,318,76,275,pale)
 l.box(0,298,-107,245,19,22,lit)
 p.box(0,38,-977,197,42,17,carbon)
 l.windows(0,39,-987,19,10)
 p.box(0,-12,973,217,88,22,carbon)
 l.windows(0,4,987,23,9)
 l.windows(0,-28,987,16,12)
 l.windows(0,302,179,27,11)
 for(const s of [-1,1]){
  const x=667*s
  p.hull(x,[putty,blue,putty],[[-632,116,95,-326],[-433,216,105,-294],[528,196,144,-279],[862,154,65,-209]],iron)
  p.ring(x,-91,859,126,31,104,blue,14)
  l.ring(x,-91,874,111,19,30,0xffd2a4,14)
  p.box(915*s,6,117,118,62,589,blue)
  p.box(x,-36,860,212,30,25,carbon)
  l.windows(x,-37,876,27,7)
  for(let i=0;i<6;i++){
   const z=-145+94*i
   p.box(971*s,7,z,32,39,56,iron)
   l.box(989*s,6,z,6,8,34,lit)
   p.box(x,108,-275+134*i,189,25,109,i%2?putty:blue)
  }
  p.box(x,-292,-9,209,59,825,iron)
  for(let i=0;i<5;i++)p.box(524*s,137,-487+i*152,288,69,92,i===1?brass:putty)
  p.box(562*s,-41,-771,211,91,119,blue)
  l.box(562*s,-41,-831,154,38,21,lit)
 }
}

// Preserve the span, colour, engine positions and open flywheel centres
// when the ship is too small to resolve the individual armour courses.
function distant(style:ConvoyStyle,p:Plates,l:Plates){
 if(style==='ore'){
  p.hull(0,[iron,alloy],[[-1025,110,101,-177],[-266,217,310,-239],[938,126,126,-106]])
  l.box(0,294,-307,259,28,18,lit)
  for(const s of [-1,1]){
   p.hull(568*s,[0xb58456,0xcc984d,0x855234],[[-934,183,116,-212],[-764,356,191,-245],[580,329,176,-243],[875,155,99,-142]])
   l.box(568*s,-69,-938,185,29,19,lit)
  }
 }else if(style==='escort'){
  p.hull(0,[0x2b2c2d,0x535655,0x2b2c2d],[[-1114,140,109,-87],[-420,538,335,-320],[273,626,383,-373],[1128,223,174,-153]])
  l.box(0,36,-1119,377,37,29,0xf5ebda)
  for(const s of [-1,1]){
   p.hull(794*s,[0x353838],[[-842,102,-71,-281],[-86,158,22,-302],[650,117,-28,-294]])
   p.box(573*s,-42,2,621,86,224,carbon,-s*.29)
   l.box(794*s,-118,-846,184,29,23,0xf4eee2)
  }
 }else if(style==='works'){
  p.hull(0,[brass,0x47736e],[[-977,86,82,-93],[-264,186,202,-183],[990,78,87,-83]])
  p.box(0,18,0,1706,131,197,carbon)
  for(const s of [-1,1]){
   const x=592*s
   p.ring(x,0,0,449,91,201,0x47736e,10)
   l.ring(x,0,-109,416,42,19,0xb1f7e7,10)
   p.box(x,0,7,187,209,1356,0xb9c4af)
  }
 }else{
  p.hull(0,[0x465b63,0xc2b89d],[[-850,446,34,-93],[-177,945,156,-122],[760,632,41,-96]])
  p.hull(0,[0x465b63,alloy],[[-973,143,83,-178],[-175,255,314,-206],[968,177,71,-105]])
  for(const s of [-1,1]){
   p.hull(667*s,[0xc2b89d,iron],[[-632,116,95,-326],[-323,216,105,-294],[862,154,65,-209]])
   l.box(562*s,-41,-831,154,38,21,lit)
  }
 }
}

export function convoyHull(style:ConvoyStyle,small=false){
 const p=new Plates(small),l=new Plates(small),w=new Plates()
 if(small)distant(style,p,l)
 else if(style==='ore')ore(p,l)
 else if(style==='escort')escort(p,l)
 else if(style==='works')works(p,l,w)
 else transport(p,l)
 return {hull:p.finish(),lights:l.finish(),wheel:!small&&style==='works'?w.finish():undefined}
}
