import * as T from 'three'
import {clamp,TAU,v,type V} from '../sim/math'
import type {Flight} from '../sim/flight'
import {Parts,standard,type P} from './model'
import type {CockpitDisplays} from './cabin-displays'
import {Skin} from './enterprise-geometry'

const sides=[-1,1]
const floorward=v(0,-1),above=v(0,1),fore=v(0,0,-1),aft=v(0,0,1)
const glow=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
const finish=(color:number,emissive:number,roughness=.54,metalness=.16)=>standard(color,metalness,roughness,{emissive})
function finishes(){
 return {
  cream:finish(0xbeb9a8,0x3c3931),smoke:finish(0x78858c,0x242b31),midnight:finish(0x142533,0x08131d),
  basalt:finish(0x344653,0x141d25),zinc:finish(0x889da8,0x28373d,.37,.45),
  copper:finish(0xab7851,0x402619,.42,.3),linen:finish(0x8e7970,0x392d2a,.81,.02),
  leather:finish(0x3e4d59,0x121c25,.75,.03),carpet:finish(0x343d49,0x151d27,.87,.01),
  pale:glow(0xe4ddbb),cyan:glow(0x98dae9),mint:glow(0x679dab),gold:glow(0xe2a273),muted:glow(0x1d394d),
 }
}
type Finish=ReturnType<typeof finishes>

export class EnterpriseBridge{
 readonly group=new T.Group()
 private readonly state=glow(0x6ec0d1)
 private readonly bank=Array.from({length:8},()=>glow(0x1d4054))
 constructor(private displays:CockpitDisplays){
  const p=new Parts(),m=finishes()
  this.group.name='Enterprise · command bridge'
  panorama(this.group)
  room(p,m)
  stations(p,m,this.state,this.bank)
  this.displays.mount(p,.9,.42,.465,-.733,-1.696,[-.59,0,0])
  p.finish(this.group,false)
  for(const part of this.group.children)part.receiveShadow=false
 }
 update(f:Flight,eye:V,aspect:number){
  const portrait=aspect<1
  this.group.position.set(0,portrait?-.19:-.04,0).applyQuaternion(f.s.q).add(eye)
  this.group.quaternion.copy(f.s.q)
  this.group.scale.set(portrait?Math.min(.87,.64+aspect*.36):1,1,1)
  this.displays.update(f,portrait)
  const warp=!!f.jump||f.s.fieldSpeed>0
  this.state.color.setHex(warp?0x90d6ff:f.s.burn>.02?0xffa074:0x9fe0d8)
  const demand=Math.max(clamp(f.s.burn),clamp(f.jump?.intensity??0))
  for(const [i,lamp] of this.bank.entries())lamp.color.setHex((i+.28)/this.bank.length<demand
   ?warp?0x9ad4ff:0xffae79:0x254655)
 }
}

function panorama(group:T.Group){
 const shape=(a:number,r:number):P=>{
  const c=Math.cos(a),s=Math.sin(a)
  const x=3.91*Math.sign(c)*Math.abs(c)**.46
  const h=1.28*Math.sign(s)*Math.abs(s)**.64
  const taper=.36*(x/3.91)**2
  return [x*r,.22+h*r,-4.67+taper+.42*(1-r)]
 }
 const skins=new Skin(),light=new Skin()
 const trim=[
  [.98,1.008,0x253947],[1.008,1.024,0x627b8c],[1.024,1.032,0xbaa98d],
  [1.032,1.091,0xd3c6b0],[1.091,1.108,0xaa9574],[1.108,1.125,0x526372],
  [1.125,1.17,0x344756],[1.17,1.25,0x1e2b34],
 ] as const
 for(const [a,b,color] of trim)skins.grid(shape,0,TAU,a,b,120,2,color,true)
 // Four lighting channels flank the view; the rest of the seal stays matte.
 for(const [a,b] of [[.171,1.26],[1.88,2.978],[3.32,4.2],[5.225,6.105]]){
  light.grid(shape,a,b,1.11,1.117,28,1,a>3?0xffbd91:0xb8e0ee,true,.008)
 }
 const bronze=finish(0xffffff,0x30373f,.48,.21)
 bronze.vertexColors=true
 group.add(skins.mesh(bronze,'Radiused observation aperture and enamel frame'),
  light.mesh(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),'Window backlighting'))
}

function room(p:Parts,m:Finish){
 const width=(z:number)=>5.23-.031*(z-.24)**2
 const ends=[-4.62,-3.3,-1.89,-.42,1.08,2.52,3.83,4.76]
 const side=(s:number,z:number,y:number,inset=0):P=>[s*(width(z)-inset-.087*Math.abs(y)),y,z]
 for(let i=1;i<ends.length;i++){
  const a=ends[i-1],b=ends[i]
  for(const s of sides){
   const inward=v(-s)
   p.face([side(s,a,-1.72),side(s,b,-1.72),side(s,b,2.22),side(s,a,2.22)],m.basalt,inward)
   const frame=(z:number,y:number,x:number):P=>side(s,z,y,x)
   p.face([frame(a+.045,.92,.065),frame(b-.045,.92,.065),frame(b-.045,1.87,.065),frame(a+.045,1.87,.065)],m.cream,inward)
   p.face([frame(a+.04,-1.42,.065),frame(b-.04,-1.42,.065),frame(b-.04,-.92,.065),frame(a+.04,-.92,.065)],m.smoke,inward)
   p.face([frame(a+.093,-.78,.094),frame(b-.093,-.78,.094),frame(b-.093,.75,.094),frame(a+.093,.75,.094)],m.midnight,inward)
   p.tube(frame(a+.032,1.94,.104),frame(b-.032,1.94,.104),.016,m.pale,8)
   p.tube(frame(a+.033,-.881,.105),frame(b-.033,-.881,.105),.012,m.copper,8)
   for(let j=0;j<7;j++){
    const z=a+.15+(b-a-.3)*j/6
    p.tube(frame(z,-1.33,.102),frame(z,-1.06,.104),.014,j===3?m.zinc:m.midnight,8)
   }
   if(i!==1){
    const c=(a+b)*.5
    const theta=Math.atan2(width(b)-width(a),b-a)
    const deck=(off:number,y:number,d:number):P=>frame(c+off,y,d)
    const rotation:P=[0,s*(Math.PI/2+theta),0]
    p.box([.87,.53,.025],deck(0,.27,.12),m.leather,.025,rotation)
    p.box([.81,.48,.021],deck(0,.27,.145),m.muted,.013,rotation)
    for(let n=0;n<6;n++){
     const off=(n-2.5)*.11,h=.071+.037*((i+n*3)%5)
     p.box([.062,h,.018],deck(off,.142+h*.5,.16),n===i%6?m.gold:m.mint,.005,rotation)
    }
    p.box([.699,.011,.021],deck(0,.138,.169),m.zinc,0,rotation)
    for(let j=0;j<5;j++)p.box([.056,.022,.031],deck((j-2)*.123,-.092,.159),j===i%5?m.cyan:m.basalt,.005,rotation)
   }
  }
  p.face([side(-1,a,-1.75),side(1,a,-1.75),side(1,b,-1.75),side(-1,b,-1.75)],m.carpet,above)
  p.face([side(-1,a,2.19),side(-1,b,2.19),side(1,b,2.19),side(1,a,2.19)],m.midnight,floorward)
  for(const s of sides){
   const rail=(z:number,x:number,y:number):P=>[s*x,y,z]
   p.face([rail(a+.05,1.68,2.17),rail(b-.05,1.68,2.17),rail(b-.05,3.69,1.93),rail(a+.05,3.69,1.93)],m.cream,floorward)
   p.tube(rail(a+.07,3.60,1.92),rail(b-.07,3.60,1.92),.032,m.pale,8)
   p.tube(rail(a+.11,1.67,2.146),rail(b-.11,1.67,2.146),.015,m.copper,8)
   p.tube(rail(a+.1,.9,2.137),rail(b-.1,.9,2.137),.026,m.mint,8)
   for(let j=0;j<5;j++){
    const z=a+.115+(b-a-.23)*j/4
    p.tube(rail(z,1,2.158),rail(z,1.45,2.158),.018,m.basalt,8)
   }
  }
 }
 // The forward sill is an uninterrupted barrier beneath the observation aperture.
 p.face([[-4.7,-1.74,-4.64],[4.7,-1.74,-4.64],[4.7,-1.13,-4.64],[-4.7,-1.13,-4.64]],m.basalt,aft)
 p.face([[-4.7,1.63,-4.63],[4.7,1.63,-4.63],[4.7,2.26,-4.63],[-4.7,2.26,-4.63]],m.midnight,aft)
 for(const s of sides){
  const pt=(x:number,y:number,z:number):P=>[s*x,y,z]
  p.face([pt(4.05,-1.12,-4.693),pt(4.76,-1.16,-4.68),pt(4.76,1.66,-4.68),pt(4.05,1.67,-4.693)],m.midnight,v(-s,0,1))
  p.face([pt(.45,-1.39,-4.31),pt(3.64,-1.38,-4.14),pt(4.03,-1.67,-2.62),pt(1.47,-1.67,-2.67)],m.leather,above)
  for(let i=0;i<8;i++){
   const x=.55+i*.43
   p.tube(pt(x,-1.36,-4.22+x*.036),pt(x+.29,-1.36,-4.21+x*.036),.009,m.copper,8)
  }
  // Layered rear walls frame an inset pressure door and port-side egress.
  p.face([pt(0,-1.74,4.78),pt(4.58,-1.74,4.78),pt(4.58,2.2,4.78),pt(0,2.2,4.78)],m.midnight,fore)
  p.box([2.35,2.64,.15],pt(2.77,-.05,4.64),m.cream,.10)
  p.box([1.98,2.29,.108],pt(2.76,-.04,4.54),m.smoke,.038)
  p.box([1.86,.13,.06],pt(2.76,.996,4.454),m.mint,.027)
  p.box([1.94,.47,.11],pt(2.76,-.43,4.46),m.linen,.037)
  p.box([.063,1.6,.068],pt(2.42,-.125,4.446),m.midnight,.011)
  for(let j=0;j<7;j++){
   p.box([.12,.021,.025],pt(3.36,.355-j*.105,4.404),j===1?m.gold:m.zinc,.004)
  }
 }
 p.box([2.14,2.73,.251],[0,-.093,4.59],m.cream,.114)
 p.box([1.89,2.45,.141],[0,-.12,4.443],m.midnight,.086)
 for(const s of sides){
  p.box([.835,2.19,.112],[s*.451,-.129,4.373],m.basalt,.049)
  p.box([.044,1.825,.02],[s*.287,-.12,4.306],m.zinc,.008)
  p.box([.039,1.616,.029],[s*.744,-.14,4.303],m.mint,.008)
 }
 p.box([1.52,.083,.05],[0,1.083,4.372],m.pale,.023)
}

function seat(p:Parts,m:Finish,x:number,z:number){
 p.box([.69,.75,.72],[x,-1.37,z],m.midnight,.117)
 p.box([.82,.24,.68],[x,-.934,z-.045],m.leather,.104)
 p.box([.76,.91,.171],[x,-.487,z+.278],m.leather,.08,[-.11,0,0])
 p.box([.43,.22,.187],[x,.026,z+.329],m.linen,.072,[-.11,0,0])
 for(const s of sides){
  p.box([.147,.14,.53],[x+s*.43,-.745,z-.024],m.smoke,.048)
  p.box([.132,.049,.454],[x+s*.43,-.655,z-.032],m.leather,.023)
  p.box([.042,.016,.099],[x+s*.43,-.622,z-.192],s<0?m.mint:m.copper,.005)
 }
}

function stations(p:Parts,m:Finish,state:T.Material,bank:readonly T.Material[]){
 const r:P=[-.59,0,0]
 // A three-tier command station sits low enough to keep the horizon open.
 p.box([2.24,.79,.70],[0,-1.397,-1.82],m.midnight,.13,[-.18,0,0])
 p.box([2.22,.55,.177],[0,-.779,-1.82],m.zinc,.077,r)
 p.box([2.102,.503,.085],[0,-.77,-1.746],m.midnight,.055,r)
 p.box([.032,.464,.092],[0,-.754,-1.708],m.copper,.012,r)
 p.box([2.29,.082,.14],[0,-.541,-1.904],m.smoke,.031)
 p.box([.213,.019,.095],[0,-.479,-1.925],state,.008)
 p.box([.843,.057,.091],[0,-.975,-1.575],m.leather,.023)
 for(const [i,lamp] of bank.entries())p.box([.071,.011,.048],[(i-3.5)*.094,-.937,-1.574],lamp,.003)
 for(const s of sides){
  const q=(x:number,y:number,z:number):P=>[s*x,y,z]
  const angle=s*.21
  p.box([.31,.541,.72],q(1.11,-1.263,-1.539),m.cream,.086,[-.12,angle,0])
  p.box([.117,.027,.328],q(1.13,-.916,-1.51),m.mint,.008,[0,angle,0])
  p.box([1.35,.55,.79],q(2.516,-1.471,-2.98),m.basalt,.143,[0,-angle,0])
  p.box([1.54,.48,.25],q(2.51,-1.132,-3.23),m.cream,.084,[-.76,-angle,0])
  p.box([1.35,.302,.093],q(2.515,-1.074,-3.105),m.midnight,.055,[-.76,-angle,0])
  for(let j=0;j<11;j++){
   const x=2.015+j*.095,z=-3.064+(j-5)*.019
   p.box([.066,.022,.019],q(x,-1.095,z),j%4===0?m.gold:m.mint,.005,[-.76,-angle,0])
   p.box([.073,.022,.027],q(x,-1.193,z+.09),j%3===0?m.zinc:m.basalt,.008,[-.76,-angle,0])
  }
  p.tube(q(1.99,-1.295,-2.932),q(3.062,-1.295,-2.722),.015,m.copper,10)
  seat(p,m,s*2.52,-2.32)
  p.box([.48,.93,2.6],q(4.03,-1.293,-.035),m.cream,.141,[0,s*.016,0])
  p.box([.73,.265,2.67],q(4.013,-.798,-.049),m.smoke,.096,[0,s*.016,0])
  p.box([.528,.063,2.48],q(3.953,-.65,-.049),m.midnight,.029,[0,s*.017,0])
  for(let j=0;j<10;j++){
   const z=-1.05+j*.224
   p.box([.21,.016,.154],q(3.92,-.607,z),j%5===1?m.mint:m.basalt,.011)
   p.box([.066,.014,.08],q(4.085,-.609,z+.019),j%3===0?m.gold:m.muted,.005)
  }
  p.tube(q(4.25,-.616,-1.135),q(4.25,-.616,1.104),.013,m.pale,8)
 }
 const platform:P[]=[[-1.62,-1.52,-1.12],[1.62,-1.52,-1.12],[1.86,-1.52,-.65],[1.92,-1.52,1.6],
  [1.32,-1.52,2.08],[-1.32,-1.52,2.08],[-1.92,-1.52,1.6],[-1.86,-1.52,-.65]]
 p.wing(platform,.218,m.leather,m.basalt,m.midnight)
 for(const s of sides)p.tube([s*1.78,-1.499,-.68],[s*1.844,-1.499,1.58],.012,m.mint,8)
 seat(p,m,0,.98)
 for(const s of sides)seat(p,m,s*2.59,2.43)
}
