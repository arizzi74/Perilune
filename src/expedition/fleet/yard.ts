import * as T from 'three'
import {Parts,type P,standard} from '../../view/model'
import {v,V,Q,seeded,TAU} from '../../sim/math'

const y=v(0,1),z=v(0,0,1)
// A small, generated material library shared by all visiting vehicles.
// Textures encode the underlying cell, foil, blanket and seam layout.
function sheet(kind:'gold'|'blanket'|'silicon'|'amber'|'liner'){
 const solar=kind==='silicon'||kind==='amber'
 const c=document.createElement('canvas')
 const w=c.width=512,h=c.height=solar?1024:512
 const g=c.getContext('2d')!,rng=seeded(5721)
 if(solar){
  const copper=kind==='amber'
  const grad=g.createLinearGradient(0,0,w,h)
  grad.addColorStop(0,copper?'#c16b2e':'#222564')
  grad.addColorStop(.4,copper?'#512f45':'#304785')
  grad.addColorStop(.73,copper?'#a46436':'#25326d')
  grad.addColorStop(1,copper?'#683436':'#37558a')
  g.fillStyle=grad;g.fillRect(0,0,w,h)
  for(let i=0;i<32;i++)for(let j=0;j<64;j++){
   const x=i*16,b=j*16
   g.fillStyle='rgba(6,7,30,'+rng()*.48+')';g.fillRect(x,b,15,15)
   g.fillStyle='rgba(216,207,181,.24)';g.fillRect(x,b,1,16);g.fillRect(x,b,16,1)
  }
  g.fillStyle=copper?'#d99749':'#7d8aa4'
  for(let i=0;i<=h;i+=64)g.fillRect(0,i,w,2)
  for(let i=0;i<=w;i+=128)g.fillRect(i,0,2,h)
  g.fillStyle='#121526'
  for(let i=0;i<=h;i+=256)g.fillRect(0,i-2,w,5)
  for(let i=0;i<=w;i+=256)g.fillRect(i-2,0,4,h)
  g.strokeStyle=copper?'#ffc478':'#b99f6b';g.lineWidth=7;g.strokeRect(0,0,w,h)
 }else if(kind==='gold'){
  g.fillStyle='#eca743';g.fillRect(0,0,w,h)
  for(let i=0;i<8600;i++){
   const x=rng()*w,b=rng()*h
   g.fillStyle=rng()>.48?'#70401338':'#ffeb9188'
   g.beginPath();g.moveTo(x,b);g.lineTo(x+(rng()-.5)*60,b+(rng()-.5)*60)
   g.lineTo(x+rng()*14,b+rng()*15);g.closePath();g.fill()
  }
  for(let i=0;i<4;i++){g.fillStyle='#76481299';g.fillRect(i*128,0,3,h);g.fillRect(0,i*128,w,3)}
 }else if(kind==='liner'){
  const grad=g.createLinearGradient(0,0,0,h)
  grad.addColorStop(0,'#2b2e34');grad.addColorStop(.15,'#443933');grad.addColorStop(.32,'#c29b74')
  grad.addColorStop(.49,'#777372');grad.addColorStop(.69,'#4e5864');grad.addColorStop(.88,'#403838')
  grad.addColorStop(1,'#191a1e');g.fillStyle=grad;g.fillRect(0,0,w,h)
  for(let i=0;i<96;i++){
   g.fillStyle='#ded9cc33';g.fillRect(i*w/96,0,2,h);g.fillStyle='#110d1088';g.fillRect(i*w/96+2,0,1,h)
  }
 }else{
  g.fillStyle='#55585a';g.fillRect(0,0,w,h)
  for(let i=0;i<8;i++)for(let j=0;j<4;j++){
   const x=i*64,b=j*128,k=Math.floor(212+rng()*36)
   g.fillStyle='rgb('+k+','+k+','+(k-4)+')';g.fillRect(x+1,b+1,63,127)
   const bevel=g.createLinearGradient(x,0,x+64,0)
   bevel.addColorStop(0,'#18272966');bevel.addColorStop(.044,'#ffffff00')
   bevel.addColorStop(.94,'#ffffff00');bevel.addColorStop(1,'#282c3133')
   g.fillStyle=bevel;g.fillRect(x+1,b+1,63,127)
   g.fillStyle='#75777b';g.fillRect(x+9,b+10,9,3);g.fillRect(x+46,b+110,9,3)
   if(rng()<.24){g.strokeStyle='#31323466';g.strokeRect(x+11,b+31,41,38)}
  }
  for(let i=0;i<5600;i++){g.fillStyle='#4b4d5040';g.fillRect(rng()*w,rng()*h,.7,rng()*9)}
 }
 const map=new T.CanvasTexture(c)
 map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping
 map.anisotropy=4
 return map
}
function library(){
 const foil=sheet('gold'),cloth=sheet('blanket'),liner=sheet('liner')
 const cell=(kind:'silicon'|'amber')=>{
  const map=sheet(kind)
  return standard(0xecefff,.29,.26,{map,side:T.DoubleSide,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.39})
 }
 const lamp=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
 return {
  blanket:standard(0xfffaf0,.13,.61,{map:cloth,bumpMap:cloth,bumpScale:.006}),
  white:standard(0xf5f2e9,.15,.4),metal:standard(0xb7bdc1,.62,.34),
  grey:standard(0x67727b,.43,.46),carbon:standard(0x20232b,.32,.6),shadow:standard(0x0d1117,.27,.68),
  gold:standard(0xfff0cc,.48,.45,{map:foil,bumpMap:foil,bumpScale:.015}),
  glass:standard(0x143555,.77,.1,{emissive:0x041326}),brass:standard(0xe69d47,.62,.36),
  liner:standard(0xffffff,.68,.35,{map:liner,bumpMap:liner,bumpScale:.008,side:T.DoubleSide}),
  black:standard(0x363944,.17,.72,{map:cloth,bumpMap:cloth,bumpScale:.018}),
  orange:standard(0xc3411c,.17,.47),blue:standard(0x0e4572,.22,.52),
  silicon:cell('silicon'),amber:cell('amber'),
  green:lamp(0x57ffcc),red:lamp(0xff5746),lamp:lamp(0xd0eeff),warm:lamp(0xffd18e)
 }
}
export type Finish=ReturnType<typeof library>
let materials:Finish|undefined
export const finish=()=>materials??=library()
export const dirs=[-1,1]
export class Yard extends Parts{
 readonly m=finish()
 ring(a:P,axis:V,r:number,wire:number,mat:T.Material,count=24){
  this.record(new T.TorusGeometry(r,wire,5,count).applyQuaternion(new Q().setFromUnitVectors(z,axis)),mat,a)
 }
 // A pressurized shell with end domes, tiedown hoops, equipment boxes
 // and external handrails. The module axis can be in any direction.
 vessel(a:P,b:P,r:number,mat:T.Material=this.m.blanket,detail=true){
  const {m}=this,base=v(...a),d=v(...b).sub(base),len=d.length()
  const axis=d.normalize(),q=new Q().setFromUnitVectors(z,axis)
  const at=(s:number,x=0,h=0):P=>v(x,h,s).applyQuaternion(q).add(base).toArray()
  const dome=Math.min(.33*r,len*.22)
  this.tube(a,at(dome),r*.69,m.metal,28,r)
  this.tube(at(dome),at(len-dome),r,mat,28)
  this.tube(at(len-dome),b,r,m.metal,28,r*.69)
  for(const s of [dome,len-dome]){
   this.tube(at(s-r*.04),at(s+r*.04),r*1.022,m.grey,24)
   this.ring(at(s),axis,r*1.015,r*.022,m.metal)
  }
  if(!detail)return
  const n=Math.max(2,Math.ceil(len/r))
  for(let j=1;j<n;j++){
   const atZ=dome+(len-2*dome)*j/n
   this.tube(at(atZ-r*.016),at(atZ+r*.016),r*1.009,m.metal,28)
  }
  for(let i=0;i<8;i++){
   const ang=i*TAU/8,dx=Math.sin(ang)*r,dy=Math.cos(ang)*r
   const point=(k:number,t=1.1)=>at(dome+(len-2*dome)*k,dx*t,dy*t)
   if(i%2){
    this.tube(point(.1),point(.91),r*.018,m.brass,6)
    for(const k of [.1,.5,.91])this.tube(point(k,.96),point(k),r*.022,m.grey,6)
   }else{
    const box=new T.BoxGeometry(.37*r,.16*r,Math.min((len-2*dome)*.58,.99*r)).rotateZ(-ang).applyQuaternion(q)
    this.record(box,i===2?m.metal:m.white,point(i%4?.32:.64,1.04))
    this.tube(point(.12,1.012),point(.87,1.012),.029*r,m.grey,6)
   }
  }
 }
 // Flanged capture adapter and central pressure hatch on the +Z side.
 port(z:number,r=1.21,x=0,y=0){
  const {m}=this,z0=z-r*.57
  const tube=(a:number,b:number,w:number,mat:T.Material,w2=w)=>this.tube([x,y,a],[x,y,b],w*r,mat,36,w2*r)
  tube(z0-r*.4,z0,1.21,m.blanket,.95);tube(z0,z-.12*r,.94,m.grey)
  tube(z-.19*r,z-.06*r,.99,m.shadow)
  tube(z-.06*r,z,.96,m.metal);tube(z,z+.008,.79,m.shadow)
  tube(z+.008,z+.019,.62,m.white)
  this.rim([x,y,z+.024],r*.55,.028*r,m.grey)
  this.box([r*.095,r*.52,.034],[x,y,z+.042],m.carbon)
  this.box([r*.42,r*.075,.04],[x,y,z+.043],m.carbon)
  for(let i=0;i<12;i++){
   const a=i/12*TAU,dx=Math.sin(a),dy=Math.cos(a)
   const pos=[x+r*dx*.87,y+r*dy*.87,z+.023] as P
   this.box([.17*r,.088*r,.078*r],pos,i%3===0?m.lamp:m.carbon,0,[0,0,-a])
   if(i%4===0)this.box([.19*r,.118*r,.18*r],[pos[0],pos[1],z+.09*r],m.grey,0,[0,0,-a])
  }
 }
 // A photovoltaic blanket is a plane between two solid rails, never
 // stretched onto a thick box. Bright edges stay legible from a distance.
 blanket(a:P,b:P,width:number,mat:T.Material=this.m.silicon,tilt=0){
  const {m}=this,base=v(...a),d=v(...b).sub(base),length=d.length()
  const q=new Q().setFromUnitVectors(y,d.normalize())
  // For a -Y wing preserve its unrotated normal along +Z.
  if(d.y<-.999)q.setFromAxisAngle(z,Math.PI)
  q.multiply(new Q().setFromAxisAngle(y,tilt))
  const at=(x:number,t:number,h=0):P=>v(x,t*length,h).applyQuaternion(q).add(base).toArray()
  const n=Math.max(1,Math.round(length/(width*1.96)))
  for(let i=0;i<n;i++){
   this.record(new T.PlaneGeometry(width,length/n-.022).applyQuaternion(q),mat,at(0,(i+.5)/n))
  }
  for(const k of dirs){
   this.tube(at(k*width*.5,0),at(k*width*.5,1),Math.min(.046,width*.017),m.metal,5)
  }
  for(const t of [0,1])this.tube(at(-width*.5,t),at(width*.5,t),Math.min(.085,width*.038),m.brass,6)
 }
}
