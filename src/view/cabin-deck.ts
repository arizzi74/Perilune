import * as T from 'three'
import {Parts,standard,type P} from './model'
import {CockpitDisplays} from './cabin-displays'
import type {Flight} from '../sim/flight'
import {clamp,seeded,TAU,v,type V} from '../sim/math'

const signs=[-1,1]
const lerp=(a:P,b:P,t:number):P=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const shift=(a:P,x:number,y:number,z:number):P=>[a[0]+x,a[1]+y,a[2]+z]
const lit=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
const solid=(color:number,lit:number,metal=.26)=>standard(color,metal,.64,{emissive:lit,side:T.DoubleSide})

// A fixed-width rectangular beam, with the wider face looking aft.
function strut(p:Parts,a:P,b:P,w:number,h:number,mat:T.Material){
 const axis=v(...b).sub(v(...a)),end=lerp(a,b,.5)
 const q=new T.Quaternion().setFromUnitVectors(v(0,1),axis.clone().normalize())
 const g=new T.BoxGeometry(w,axis.length(),h)
 g.applyQuaternion(q)
 p.record(g,mat,end)
}

function deckMaterials(carrier:boolean){
 const rand=seeded(carrier?73:75),pixels=new Uint8Array(128*128*4),glow=new Uint8Array(64*64*4)
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const i=4*(y*128+x),edge=Math.min(x,y,127-x,127-y)
  const value=carrier?237-31*rand()-(edge<3?22*rand():0):254-14*rand()
  pixels[i]=pixels[i+1]=pixels[i+2]=value;pixels[i+3]=255
 }
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  const i=4*(y*64+x),r=Math.hypot(x-31.5,y-31.5)/32
  glow[i]=glow[i+1]=glow[i+2]=255;glow[i+3]=110*Math.exp(-r*r*5.7)
 }
 const finish=new T.DataTexture(pixels,128,128)
 finish.minFilter=T.LinearMipMapLinearFilter;finish.magFilter=T.LinearFilter
 finish.generateMipmaps=true;finish.needsUpdate=true
 const pool=new T.DataTexture(glow,64,64)
 pool.magFilter=pool.minFilter=T.LinearFilter;pool.needsUpdate=true
 const materials={
  shell:carrier?solid(0x42454b,0x15141a,.48):solid(0xf6f5f0,0x545962,.07),
  bevel:carrier?solid(0x67696b,0x181b1e,.62):solid(0xd0d5da,0x303743,.24),
  dark:solid(0x1c2127,0x080c10,.39),
  foam:solid(0x080c11,0x030507,.03),
  chrome:solid(0x9aa3ab,0x191b1d,.78),
  trim:carrier?solid(0xa24729,0x2d0b04,.42):solid(0x929ca6,0x181d26,.43),
  light:lit(carrier?0xff9852:0xbfe9ff),
  secondary:lit(carrier?0xed4729:0x58c9ff),
  faint:lit(carrier?0x923c22:0x386581),
  status:lit(0x79ceff),
  glow:new T.MeshBasicMaterial({map:pool,color:carrier?0xff651f:0x56b5ff,
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})
 }
 for(const surface of [materials.shell,materials.bevel,materials.dark,materials.trim])surface.map=finish
 return materials
}
type Finish=ReturnType<typeof deckMaterials>

function enclosure(p:Parts,s:number,front:P[],sideTop:P,sideBottom:P,m:Finish){
 const crown=front[front.length-1],sill=front[0]
 const rear:P=[1.31*s,.41,.8],corner:P=[0,.47,.8],low:P=[1.46*s,-.68,.8]
 for(let i=2;i<front.length-1;i++){
  const a=front[i],b=front[i+1]
  p.face([a,b,[b[0],.46,.8],[a[0],.46,.8]],m.shell,v(0,-1))
 }
 p.face([front[2],sideTop,rear,[front[2][0],.46,.8]],m.bevel,v(0,-1))
 p.face([sideBottom,low,[low[0],-2.7,.8],[sideBottom[0],-2.7,sideBottom[2]]],m.shell,v(-s))
 p.face([sideBottom,sill,[sill[0],-2.7,sill[2]],[sideBottom[0],-2.7,sideBottom[2]]],m.shell,v(0,0,1))
 p.face([sill,[0,sill[1],sill[2]],[0,-2.7,sill[2]],[sill[0],-2.7,sill[2]]],m.dark,v(0,0,1))
 const post:P=[1.29*s,.345,-.26],heel:P=[1.46*s,-.704,-.26]
 p.face([post,heel,low,rear],m.bevel,v(-s))
 p.face([rear,corner,[0,-2.7,.8],[low[0],-2.7,.8],low],m.dark,v(0,0,-1))
 p.face([[0,-2.12,-1.62],[1.77*s,-2.12,-1.62],[1.77*s,-2.12,.8],[0,-2.12,.8]],m.foam,v(0,1))
 p.face([sideTop,post,rear],m.dark,v(-s))
 p.face([sideBottom,heel,low],m.dark,v(-s))
 p.tube(heel,post,.081,m.dark,12,.061)
 p.tube(shift(heel,-.041*s,0,0),shift(post,-.041*s,0,0),.059,m.bevel,12,.045)
 p.tube(sideTop,post,.033,m.foam)
 p.tube(sideBottom,heel,.048,m.foam)
 p.tube(shift(sideBottom,-s*.01,.055,0),shift(heel,-s*.01,.055,0),.016,m.trim)
 p.box([.092,.651,.571],[s*1.313,-.164,.156],m.shell,.023,[0,0,s*.164])
 p.box([.061,.554,.501],[s*1.267,-.176,.156],m.dark,.012,[0,0,s*.164])
 for(let i=0;i<7;i++)p.box([.041,.029,.358],[s*(1.211+.006*i),.003-.041*i,.156],m.bevel,.003,[0,0,s*.164])
 for(const d of signs){
  p.tube([s*1.22,-.308,.155+d*.158],[s*1.148,-.308,.155+d*.158],.022,m.chrome,8)
  p.box([.025,.016,.082],[s*1.188,.044,.155+d*.118],m.faint)
 }
 p.tube([s*1.149,-.308,-.003],[s*1.149,-.308,.313],.023,m.trim)
 if(s===1)p.tube(shift(crown,0,.03,.17),[0,.49,.5],.018,m.bevel)
 p.tube(sideTop,rear,.04,m.dark)
 p.tube(sideBottom,low,.057,m.dark)
 p.tube(sill,sideBottom,.054,m.foam)
 if(s===1)p.tube(sill,[-sill[0],sill[1],sill[2]],.036,m.foam)
}

// The upper stage has an arched insulated frame with a pair of nested
// pressure seals. White covers sit on top of a dark structural liner.
function capsuleFrame(p:Parts,m:Finish){
 for(const s of signs){
  const front:P[]=[[1.24*s,-.89,-1.462],[.984*s,.147,-1.326],[.872*s,.337,-1.27],
   [.696*s,.415,-1.225],[0,.458,-1.195]]
  const sideTop:P=[s*1.46,.274,-1.085],sideBottom:P=[s*1.73,-.84,-1.163]
  enclosure(p,s,front,sideTop,sideBottom,m)
  for(let i=0;i<front.length-1;i++){
   const a=front[i],b=front[i+1],dx=i<2?s*.061:0,dy=i>1?.061:0
   p.tube(a,b,.076,m.foam,16)
   p.tube(shift(a,dx*.32,dy*.32,.043),shift(b,dx*.32,dy*.32,.043),.067,m.shell,16)
   p.tube(shift(a,-dx*.87,-dy*.87,.05),shift(b,-dx*.87,-dy*.87,.05),.012,m.bevel)
   p.tube(shift(a,dx*1.45,dy*1.45,.013),shift(b,dx*1.45,dy*1.45,.013),.019,m.dark)
   if(i<3){
    p.ball(b,.076,m.foam)
    p.ball(shift(b,dx*.32,dy*.32,.043),.067,m.shell)
   }
  }
  const [a,b,c]=front
  p.tube(c,sideTop,.059,m.bevel)
  p.tube(sideTop,sideBottom,.081,m.shell)
  p.tube(shift(c,0,-.045,0),shift(sideTop,0,-.041,0),.014,m.foam)
  const bolt=(t:number)=>shift(lerp(a,b,t),s*.022,0,.108)
  p.tube(bolt(.23),bolt(.76),.018,m.trim)
  p.tube(shift(bolt(.257),0,0,.008),shift(bolt(.73),0,0,.008),.013,m.dark)
  p.tube(shift(bolt(.515),0,0,.019),shift(bolt(.701),0,0,.019),.005,m.secondary)
  p.plane(.112,.318,shift(bolt(.61),0,0,.032),m.glow,[-.115,0,.246*s])
  for(const t of [.09,.17,.81,.94]){
   p.tube(bolt(t),shift(bolt(t),0,0,.007),.012,m.chrome,12)
   p.tube(shift(bolt(t),0,0,.005),shift(bolt(t),0,0,.009),.004,m.foam,6)
  }
  p.box([.218,.042,.084],[s*.793,.399,-1.162],m.bevel,.017,[0,s*.14,-s*.29])
  p.tube([s*.662,.383,-1.145],[s*.176,.419,-1.123],.012,m.dark)
  p.tube([s*.581,.391,-1.137],[s*.219,.419,-1.12],.005,m.light)
  p.box([.31,.064,.43],[s*.955,.4,-.848],m.bevel,.016,[0,s*.14,0])
  for(let k=0;k<8;k++)p.box([.017,.009,.226],[s*(.848+k*.03),.367,-.806],m.trim)
 }
 p.box([.23,.078,.164],[0,.466,-1.104],m.shell,.024)
 p.box([.169,.035,.135],[0,.433,-1.091],m.dark,.012)
 p.box([.081,.008,.018],[0,.417,-1.025],m.light,.003)
 p.plane(.34,.101,[0,.422,-1.008],m.glow,[0,0,0])
}

// The bridge uses deep steel reveals, inset blast shutters and armored
// mullions. The amber map lights are deliberately steady at every throttle.
function bridgeFrame(p:Parts,m:Finish){
 for(const s of signs){
  const front:P[]=[[.982*s,-.94,-1.54],[.927*s,-.686,-1.509],[.882*s,.264,-1.443],
   [.734*s,.416,-1.425],[0,.428,-1.421]]
  const sideTop:P=[s*1.306,.34,-1.182],sideBottom:P=[s*1.488,-.827,-1.221]
  enclosure(p,s,front,sideTop,sideBottom,m)
  const span=(a:P,b:P,w:number,h:number,mat:T.Material)=>strut(p,a,b,w,h,mat)
  for(let i=0;i<front.length-1;i++){
   const a=front[i],b=front[i+1]
   span(a,b,.184,.128,m.foam)
   span(shift(a,0,0,.025),shift(b,0,0,.025),.158,.149,m.shell)
   span(shift(a,0,0,.084),shift(b,0,0,.084),.112,.092,m.dark)
   const dx=i<2?s*.066:0,dy=i>=2?.067:0
   for(const e of signs){
    const c=shift(a,e*dx,e*dy,.104),d=shift(b,e*dx,e*dy,.104)
    span(c,d,.011,.013,m.bevel)
   }
  }
  const [a,b,c,d]=front
  span(c,sideTop,.138,.169,m.bevel)
  span(sideTop,sideBottom,.23,.184,m.foam)
  span(shift(sideTop,0,0,.069),shift(sideBottom,0,0,.069),.155,.162,m.shell)
  for(const [x,y,z] of [b,c,d]){
   p.box([.168,.15,.057],[x,y,z+.118],m.bevel,.008)
   p.box([.137,.113,.039],[x,y,z+.147],m.dark,.006)
   for(const e of signs)p.tube([x+e*.047,y,z+.166],[x+e*.047,y,z+.172],.011,m.chrome,6)
  }
  for(let i=0;i<12;i++){
   const t=(i+1)/13,pt=shift(lerp(b,c,t),0,0,.127)
   p.tube(pt,shift(pt,0,0,.011),.013,m.chrome,6)
   p.tube(shift(pt,0,0,.008),shift(pt,0,0,.013),.006,m.foam,6)
   if(i%3===0)span(shift(pt,-.035,-.004,.003),shift(pt,.035,-.004,.003),.003,.009,m.trim)
  }
  const upper=shift(lerp(b,c,.77),s*.112,0,.179),lower=shift(lerp(b,c,.32),s*.112,0,.179)
  p.tube(upper,lower,.016,m.trim,8)
  for(const q of [upper,lower])p.tube(shift(q,-s*.083,0,-.077),q,.019,m.bevel,8)
  p.box([.213,.343,.124],[s*.918,-.564,-1.329],m.shell,.012,[-.08,0,-s*.061])
  p.box([.144,.247,.067],[s*.918,-.551,-1.247],m.dark,.008,[-.08,0,-s*.061])
  for(let k=0;k<5;k++)p.box([.096,.021,.015],[s*(.914+.002*k),-.477-k*.038,-1.21],k===1?m.secondary:k===2?m.light:m.faint,.002)
  p.plane(.32,.23,[s*.918,-.53,-1.18],m.glow,[-.08,0,-s*.061])
  p.box([.65,.147,.219],[s*.412,.424,-1.276],m.shell,.012)
  p.box([.551,.063,.078],[s*.412,.371,-1.16],m.foam,.007)
  for(let k=0;k<11;k++){
   const x=s*(.166+.049*k)
   p.box([.035,.051,.041],[x,.367,-1.111],m.bevel,.004)
   p.box([.021,.014,.017],[x,.352,-1.084],k%5?m.faint:m.light)
  }
  p.box([.19,.079,.32],[s*.777,.37,-.98],m.dark,.01)
  p.box([.135,.015,.201],[s*.777,.329,-.966],m.faint,.004)
  p.plane(.33,.31,[s*.777,.311,-.966],m.glow,[Math.PI*.5,0,0])
  p.plane(.74,.129,[s*.417,.356,-1.054],m.glow,[0,0,0])
  span(a,shift(a,s*.42,.068,.296),.089,.09,m.bevel)
 }
 p.box([.285,.162,.232],[0,.404,-1.214],m.dark,.012)
 p.box([.223,.102,.127],[0,.406,-1.106],m.shell,.01)
 for(let i=-2;i<=2;i++)p.box([.026,.018,.02],[i*.036,.381,-1.035],i?m.faint:m.secondary)
}

// The overhead service panels and foot restraints come into view only when
// looking up or down. Their geometry stays clear of the forward sight line.
function services(p:Parts,m:Finish,carrier:boolean){
 for(const s of signs){
  p.box([.617,.097,1.34],[s*.322,.438,-.119],m.bevel,.017)
  p.box([.561,.038,.739],[s*.322,.392,-.382],m.dark,.012)
  p.box([.512,.035,.683],[s*.322,.382,-.382],m.shell,.011)
  p.box([.283,.017,.041],[s*.322,.361,-.167],m.foam,.007)
  p.box([.191,.019,.017],[s*.322,.353,-.167],m.trim,.004)
  for(const d of signs){
   p.box([.036,.022,.558],[s*(.325+.204*d),.36,-.381],m.bevel,.006)
   p.box([.013,.011,.429],[s*(.325+.204*d),.349,-.377],m.light)
   p.plane(.13,.62,[s*(.325+.204*d),.342,-.377],m.glow,[Math.PI*.5,0,0])
  }
  if(carrier){
   p.box([.301,.034,.289],[s*.322,.361,-.491],m.foam,.006)
   for(let j=0;j<4;j++)for(let k=0;k<3;k++){
    const x=s*(.218+j*.069),z=-.578+k*.087
    p.box([.046,.023,.064],[x,.342,z],m.bevel,.004)
    p.box([.03,.012,.02],[x,.328,z],j===k?m.light:m.faint)
   }
  }else{
   p.box([.303,.029,.253],[s*.322,.36,-.503],m.bevel,.011)
   for(let k=0;k<8;k++)p.box([.226,.009,.012],[s*.322,.344,-.59+k*.024],m.dark)
  }
  p.box([.409,.255,.618],[s*.348,-1.992,-.569],m.dark,.027)
  p.box([.36,.084,.524],[s*.348,-1.851,-.575],m.shell,.014,[-.126,0,0])
  for(let k=0;k<9;k++)p.box([.297,.024,.021],[s*.348,-1.823+k*.006,-.78+k*.047],m.foam)
  p.tube([s*.176,-1.726,-.72],[s*.519,-1.726,-.72],.024,m.trim)
  for(const d of signs)p.tube([s*(.347+d*.171),-1.727,-.72],[s*(.347+d*.171),-1.836,-.67],.018,m.chrome)
 }
}

function dashboard(p:Parts,m:Finish,carrier:boolean,pointers:T.Mesh[]){
 p.box([2.84,.85,.247],[0,-.243,-.137],m.shell,.033)
 p.box([2.77,.25,.056],[0,.004,-.027],m.dark,.022)
 p.box([2.812,.072,.288],[0,.153,-.086],m.foam,.024)
 p.box([2.742,.028,.21],[0,.18,-.087],carrier?m.shell:m.bevel,.011)
 p.box([2.705,.026,.153],[0,.19,-.101],m.dark,.011)
 p.box([2.72,.016,.045],[0,-.129,.018],m.bevel,.005)
 if(!carrier)p.box([.701,.221,.067],[0,.003,-.012],m.shell,.024)
 for(const s of signs){
  const at=(x:number,y:number,z:number):P=>[s*x,y,z]
  // Deep sun hood behind the main display and the forward sill.
  p.face([at(0,.176,-.141),at(1.34,.176,-.141),at(1.32,.196,-.701),at(0,.196,-.701)],m.dark,v(0,1))
  p.box([.502,.225,.065],at(.528,.01,.001),carrier?m.bevel:m.foam,.014)
  p.box([.469,.199,.027],at(.528,.011,.021),m.foam,.01)
  for(const d of signs)for(const e of signs){
   const q=at(.528+e*.233,.011+d*.094,.031)
   p.tube(q,shift(q,0,0,.011),.008,carrier?m.chrome:m.trim,8)
  }
  for(let i=0;i<11;i++)p.box([.016,.005,.075],at(.351+i*.032,.204,-.091),m.foam)
  if(carrier){
   p.box([.327,.227,.087],at(.965,.006,.003),m.shell,.012)
   p.box([.291,.191,.043],at(.965,.006,.039),m.foam,.006)
   for(let i=0;i<5;i++){
    const x=.851+.057*i
    p.box([.035,.021,.019],at(x,.074,.066),i===0?m.status:i%2?m.faint:m.light,.002)
    p.tube(at(x,.014,.059),at(x,.014,.082),.017,m.bevel,10)
    p.tube(at(x,.014,.082),at(x,.008,.114),.011,m.chrome,8,.014)
    p.box([.032,.024,.021],at(x,-.045,.076),i===3?m.trim:m.shell,.003)
   }
   for(let i=0;i<2;i++){
    const x=.093+i*.102
    p.tube(at(x,.003,-.005),at(x,.003,.064),.046,m.shell,24)
    p.rim(at(x,.003,.066),.041,.006,m.bevel,undefined,24)
    p.tube(at(x,.003,.063),at(x,.003,.068),.035,m.foam,24)
    for(let j=0;j<12;j++){
     const a=j*TAU/12
     p.box([.003,.009,.002],at(x+.026*Math.cos(a),.003+.026*Math.sin(a),.07),j<9?m.light:m.secondary)
    }
    const pointer=new T.Mesh(new T.BoxGeometry(.004,.023,.003).translate(0,.0115,0),m.light)
    pointer.position.set(...at(x,.003,.072));pointers.push(pointer)
    p.tube(at(x,.003,.071),at(x,.003,.076),.005,m.chrome,8)
    p.box([.081,.018,.036],at(x,.08,.037),i?m.faint:m.secondary,.003)
   }
   p.box([.18,.052,.072],at(.141,-.08,.017),m.trim,.004)
   p.box([.14,.033,.03],at(.141,-.077,.052),m.foam,.004)
   p.plane(.35,.114,at(.14,.08,.062),m.glow,[0,0,0])
   p.plane(.47,.09,at(.956,.076,.085),m.glow,[0,0,0])
  }else{
   p.box([.137,.149,.061],at(.151,.003,.011),m.trim,.013)
   p.box([.119,.137,.04],at(.151,.003,.026),m.foam,.012)
   for(let i=0;i<3;i++){
    p.box([.08,.021,.011],at(.151,.045-i*.042,.049),i===0?m.light:i===1?m.secondary:m.faint,.004)
   }
   p.box([.302,.226,.075],at(.954,.007,-.009),m.shell,.018)
   p.box([.267,.183,.043],at(.954,.007,.023),m.dark,.014)
   for(let i=0;i<4;i++){
    const x=.861+.062*i
    p.box([.038,.033,.022],at(x,.047,.045),m.bevel,.006)
    p.box([.02,.007,.011],at(x,.047,.056),i?m.secondary:m.status,.002)
    p.tube(at(x,-.024,.039),at(x,-.024,.055),.02,m.chrome,16)
    p.tube(at(x,-.024,.052),at(x,-.024,.07),.016,m.foam,16)
    p.box([.003,.011,.003],at(x,-.016,.071),m.light)
   }
   p.box([.755,.009,.013],at(.545,.122,.043),m.secondary,.004)
   p.plane(.84,.056,at(.545,.121,.056),m.glow,[0,0,0])
  }
  for(let i=0;i<6;i++)p.box([.061,.026,.051],at(.324+i*.081,-.171,-.002),i===1?m.trim:m.dark,.007)
  p.box([.512,.358,.072],at(.576,-.429,-.014),m.bevel,.015)
  p.box([.446,.284,.026],at(.576,-.429,.019),m.dark,.012)
  p.box([.416,.265,.022],at(.576,-.429,.03),m.shell,.011)
  p.box([.132,.033,.026],at(.576,-.348,.042),m.foam,.007)
  for(let i=0;i<8;i++)p.box([.231,.012,.035],at(1.047,-.297-i*.035,.001),m.dark)
 }
 if(!carrier){
  p.box([.093,.218,.048],[0,.003,.019],m.shell,.016)
  p.box([.011,.124,.009],[0,.002,.046],m.dark,.004)
  p.box([.008,.051,.011],[0,.027,.049],m.status,.003)
 }
}

export class CrewDeck{
 readonly group=new T.Group()
 private frame=new T.Group()
 private console=new T.Group()
 private pointers:T.Mesh[]=[]
 private materials:Finish
 constructor(private carrier:boolean,private instruments=new CockpitDisplays()){
  const p=new Parts(),m=this.materials=deckMaterials(carrier)
  if(carrier)bridgeFrame(p,m)
  else capsuleFrame(p,m)
  services(p,m,carrier)
  p.finish(this.frame,false)
  dashboard(p,m,carrier,this.pointers)
  this.instruments.mount(p,.436,.174,.528,.011,.036)
  p.finish(this.console,false)
  for(const pointer of this.pointers)this.console.add(pointer)
  for(const sub of [this.frame,this.console]){
   for(const child of sub.children)child.receiveShadow=false
   this.group.add(sub)
  }
  this.group.name=carrier?'CV-73 command deck':'Starship flight deck'
 }
 update(f:Flight,eye:V,aspect=(globalThis.innerWidth||16)/(globalThis.innerHeight||9)){
  this.group.quaternion.copy(f.s.q)
  this.group.position.copy(eye)
  // Rig switches to a taller 90° view on narrow phones. Keep the centre
  // pane clear there, retaining both outboard screens beside the navball.
  const portrait=aspect<1
  const x=portrait?clamp(aspect*1.18,.32,1.08):clamp(aspect*.59,.54,1.35)
  this.frame.scale.set(x*(this.carrier?1.10:1),(portrait?1.52:1)*(this.carrier?1.08:1),1)
  this.console.position.set(0,portrait?-1.103:-.772,portrait?-.965:-.942)
  this.console.rotation.x=portrait?-.84:-.65
  this.console.scale.set(x,portrait?clamp(x,.73,1):1,1)
  this.materials.status.color.setHex(f.s.skin>900||f.s.load>6?0xff5842:
   f.ap?0x8beeac:this.carrier?0xffb255:0x84e8ff)
  if(this.carrier){
   const s=f.s
   this.pointers[0].rotation.z=1.98-3.96*clamp(s.prop/s.spec.propellant)
   this.pointers[1].rotation.z=1.98-3.96*clamp(s.burn)
   this.pointers[2].rotation.z=1.98-3.96*clamp(s.skin/1200)
   this.pointers[3].rotation.z=1.98-3.96*clamp(s.load/6)
  }
  this.instruments.update(f,portrait)
 }
}
