import * as T from 'three'
import {Parts,standard,type P} from './model'
import type {Flight} from '../sim/flight'
import type {ExpeditionId} from '../sim/vehicles'
import {clamp,orient,seeded,v,TAU,type V} from '../sim/math'
import {CockpitDisplays} from './cabin-displays'

const sides=[-1,1]
const front=v(0,0,1)
const captions:Record<ExpeditionId,string>={
 apollo:'COMMAND MODULE',eagle:'LUNAR MODULE',shuttle:'ORBITER',soyuz:'SOYUZ  TMA',
 dragon:'DRAGON',nuclear:'KESTREL  NTR',modular:'MERIDIAN'
}
const offset=(a:P,x:number,y:number,z:number):P=>[a[0]+x,a[1]+y,a[2]+z]
const between=(a:P,b:P,u:number):P=>[a[0]*(1-u)+b[0]*u,a[1]*(1-u)+b[1]*u,a[2]*(1-u)+b[2]*u]
const lit=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
const panel=(color:number,emission:number,metal=.28,roughness=.54)=>standard(color,metal,roughness,
 {side:T.DoubleSide,emissive:emission})

// Batch all engraved labels on the same film. The printed wording is a
// shorthand for the controls modeled here, not a spacecraft checklist.
class Plate{
 private sheet=typeof document==='undefined'?undefined:document.createElement('canvas')
 private mat=lit(0xffffff)
 private labels=new Map<string,number>()
 constructor(private amber=false){
  if(!this.sheet)return
  this.sheet.width=1024;this.sheet.height=512
  const map=new T.CanvasTexture(this.sheet)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  this.mat.map=map
 }
 dim(on:boolean){this.mat.color.setScalar(on?.087:1)}
 label(p:Parts,str:string,at:P,width=.135,height=.021,rot?:P){
  if(!this.sheet)return
  const n=this.labels.get(str)??this.labels.size
  if(n>=64)return
  const x=(n%4)*256,y=Math.floor(n/4)*32
  if(!this.labels.has(str)){
   this.labels.set(str,n)
   const c=this.sheet.getContext('2d')!
   c.fillStyle=this.amber?'#201a13':'#0e171c';c.fillRect(x,y,256,32)
   c.font='600 25px monospace';c.textAlign='center';c.textBaseline='middle'
   c.fillStyle=this.amber?'#f9d29b':'#dfedec';c.fillText(str,x+128,y+17,241)
  }
  const geo=new T.PlaneGeometry(width,height),uv=geo.attributes.uv
  for(let i=0;i<uv.count;i++){
   uv.setXY(i,(x+3+250*uv.getX(i))/1024,1-(y+31-30*uv.getY(i))/512)
  }
  p.record(geo,this.mat,at,rot)
 }
}
function finishes(id:ExpeditionId){
 const white=id==='dragon',apollo=id==='apollo',lm=id==='eagle',soyuz=id==='soyuz'
 const cargo=id==='modular',ntr=id==='nuclear'
 const amber=ntr||lm,retro=lm||apollo||soyuz
 const shell=white?0xe8eced:soyuz?0x749d94:apollo?0x909a98:lm?0x696d69:cargo?0xb7bbb4:ntr?0x555a57:0x495056
 const face=white?0xcad3da:soyuz?0xb8c1aa:apollo?0x606966:lm?0x495255:cargo?0x47535d:ntr?0x4d4641:0x383e47
 const accent=white?0x8ac8ef:soyuz?0x9fe0ae:apollo?0x86e9bc:lm?0xf9df71:cargo?0x74e5c4:ntr?0xffbe6e:0xbad1ff
 const m={
  shell:panel(shell,white?0x3e474e:soyuz?0x152b28:0x121518,white?.12:.35,.58),
  face:panel(face,white?0x22272d:0x0b1214,.36),
  edge:panel(white?0x1e2528:0x313836,0x080c0f,.35),
  inset:panel(0x15191e,0x030507,.16),
  seat:panel(white?0x84949d:soyuz?0x355d59:0x292f33,0x0b1012,.08,.91),
  seal:panel(0x0e1316,0x030406,.08,.8),
  hardware:panel(retro?0x9fa19d:0x8c949d,0x141b20,.77,.33),
  handle:panel(white?0xb0bec7:retro?0x968470:0xc57128,white?0x202c3b:0x331906,.6,.34),
  lock:panel(0xb1301a,0x260504,.38),
  light:lit(accent),white:lit(0xe4ede9),caution:lit(amber?0xe75421:0xfbb854),
  signal:lit(accent),off:lit(0x111d22),dial:lit(0x253438),
  plate:new Plate(amber),accent
 }
 const pixels=new Uint8Array(128*128*4),rng=seeded(9701)
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const i=4*(128*y+x),grain=246-rng()*17-(x<2||y<2?24:0)
  pixels[i]=pixels[i+1]=pixels[i+2]=grain;pixels[i+3]=255
 }
 const map=new T.DataTexture(pixels,128,128)
 map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter;map.generateMipmaps=true;map.needsUpdate=true
 m.shell.map=map;m.face.map=map
 return m
}
type Finish=ReturnType<typeof finishes>

// A physical, marked attitude ball turns with the local orbital frame.
function ballMap(soyuz:boolean){
 if(typeof document==='undefined')return null
 const sheet=document.createElement('canvas');sheet.width=768;sheet.height=384
 const g=sheet.getContext('2d')!
 g.fillStyle=soyuz?'#235969':'#20292e';g.fillRect(0,0,768,192)
 g.fillStyle=soyuz?'#927046':'#d0cec0';g.fillRect(0,192,768,192)
 for(let k=0;k<2;k++){
  const h=k*192
  g.fillStyle=k?'#15222d':'#e0e5dc'
  for(let x=0;x<768;x+=64)g.fillRect(x,h,2,192)
  for(let y=0;y<192;y+=32)g.fillRect(0,y+h,768,1)
  g.font='bold 14px monospace'
  for(let x=0;x<768;x+=64)for(let y of [64,128]){
   g.fillText(String(k?y/32*15:90-y/32*15),x+7,h+y-5)
  }
 }
 g.fillStyle='#ff8635';g.fillRect(0,188,768,7)
 const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace
 return map
}
function screw(p:Parts,pos:P,m:Finish,r=.007){
 p.tube(pos,offset(pos,0,0,r*.63),r,m.hardware,7)
 p.box([r*1.23,r*.34,r*.23],offset(pos,0,0,r*.68),m.inset,0,[0,0,.62])
}

function windowFrame(p:Parts,m:Finish,id:ExpeditionId){
 const orbiter=id==='shuttle',apollo=id==='apollo',lm=id==='eagle',soyuz=id==='soyuz',white=id==='dragon',ntr=id==='nuclear'
 const top=orbiter?.376:lm?.416:soyuz?.392:white?.447:.42
 for(const sign of sides){
  const at=(x:number,y:number,z:number):P=>[sign*x,y,z]
  const edge=(a:P,b:P,r:number)=>{
   p.tube(a,b,r,m.seal,12)
   p.tube(offset(a,0,.001,r*.7),offset(b,0,.001,r*.7),r*.78,white?m.shell:m.face,12)
   p.tube(offset(a,-sign*r*.54,-r*.22,r*1.21),offset(b,-sign*r*.54,-r*.22,r*1.21),r*.093,m.hardware,5)
  }
  if(soyuz){
   const rim=(angle:number):P=>at(.845*Math.sin(angle),-.173+.58*Math.cos(angle),-1.144)
   const hull=(a:number):P=>at(1.48*Math.sin(a),-.17+.98*Math.cos(a),-1.14)
   for(let i=0;i<28;i++){
    const a=i/28*Math.PI,b=(i+1)/28*Math.PI
    p.face([rim(a),rim(b),hull(b),hull(a)],m.shell,front)
    if(i%2===1){
     const x=.947*Math.sin(a),y=-.173+.669*Math.cos(a)
     screw(p,at(x,y,-1.136),m,.016)
    }
   }
   if(sign===1){
    for(const [w,h,z,r,mat] of [[.85,.58,-1.142,.048,m.seal],[.89,.61,-1.103,.04,m.face],[.868,.59,-1.075,.013,m.hardware]] as const)
     p.record(new T.TorusGeometry(1,r,8,64).scale(w,h,1),mat,[0,-.173,z])
   }
  }else{
   // Each windshield has a real aperture and structural reveals at depth.
   // Split the windscreen into four panes on the shuttle and a wide lower
   // triangle on the lander. The geometric center stays clear in every fit.
   const path=lm?[at(0,top,-1.17),at(.357,top,-1.16),at(.56,.261,-1.21),at(1.23,-.594,-1.416),at(1.26,-.77,-1.42)]:
    orbiter?[at(0,top,-1.27),at(.655,top,-1.217),at(.973,.293,-1.112),at(1.24,-.482,-1.308),at(1.27,-.78,-1.396)]:
    apollo?[at(0,top,-1.164),at(.603,top,-1.169),at(.745,.289,-1.181),at(.998,-.356,-1.27),at(1.018,-.78,-1.31)]:
    white?[at(0,top,-1.196),at(.567,.431,-1.193),at(.774,.39,-1.17),at(.93,.277,-1.178),at(1.09,-.225,-1.21),at(1.17,-.76,-1.262)]:
    [at(0,top,-1.23),at(.704,top,-1.24),at(.861,.365,-1.254),at(1.032,.18,-1.276),at(1.21,-.74,-1.42)]
   const outside=path.map(([,y,z],i)=>i<2?at(i===0?0:.89,.562,z):at(1.3,clamp(y+.12,-.67,.56),z+.066))
   for(let i=0;i<path.length-1;i++){
    const a=path[i],b=path[i+1]
    if(i<2)p.face([a,b,outside[i+1],outside[i]],m.shell,front)
    else if(apollo||white||lm){
     const pad=(pt:P)=>offset(pt,sign*(white?.15:.111),.051,-.015)
     const A=pad(a),B=pad(b)
     p.face([a,b,B,A],lm?m.seat:m.shell,front)
     p.tube(A,B,.027,m.seal,9)
     p.tube(offset(A,-sign*.017,0,.022),offset(B,-sign*.017,0,.022),.013,m.hardware,7)
     const length=v(...a).distanceTo(v(...b))
     for(let j=1;j<length/.134;j++)screw(p,offset(between(A,B,j*.134/length),-sign*.039,0,.013),m,.008)
    }
    edge(a,b,white?.064:orbiter?.043:.052)
    if(i>0){
     p.ball(offset(a,0,0,.028),.045,m.face)
     screw(p,offset(a,0,0,.079),m,.009)
    }
    if(i===2){
     const length=v(...a).distanceTo(v(...b))
     for(let j=1;j<length/.121;j++)screw(p,offset(between(a,b,j*.121/length),0,0,.079),m,.006)
    }
   }
   if(orbiter)edge(at(.422,top,-1.262),at(.586,-.79,-1.412),.029)
   if(lm){
    // Optical alignment scale on the edge of the landing window.
    for(let i=0;i<17;i++){
     const y=.094-i*.027
     p.box([i%4?.032:.063,.002,.003],at(.398,y,-1.15),m.white)
    }
    p.box([.002,.473,.002],at(.397,-.117,-1.15),m.white)
   }
   if(ntr||id==='modular'){
    edge(at(1.173,.418,-1.11),at(1.485,-.78,-1.048),.083)
    p.tube(at(.532,.384,-1.17),at(.686,.384,-1.17),.006,m.light,5)
   }
  }
  // Side glazing and pressure liner remain visible in head turns.
  const a=at(1.287,.406,-1.169),b=at(1.272,.352,-.05),c=at(1.38,-.55,-.06),d=at(1.37,-.59,-1.294)
  p.tube(a,b,.055,m.seal);p.tube(d,c,.065,m.face)
  p.tube(b,c,.086,m.face);p.tube(at(1.209,.333,-.055),at(1.301,-.548,-.067),.013,m.handle)
  p.tube(at(1.276,.307,-1.113),at(1.259,.276,-.073),.038,m.shell)
  p.tube(at(1.278,.273,-1.103),at(1.265,.247,-.093),.008,m.light)
  p.face([a,b,at(1.24,.459,.62),at(0,.481,.62),at(0,.501,-1.205)],m.edge,v(0,-1))
  p.face([b,at(1.25,.476,.65),at(1.372,-.61,.64),c],m.seat,v(-sign))
  p.face([c,d,at(1.367,-1.7,-1.36),at(1.35,-1.9,.65)],m.shell,v(-sign))
  p.face([at(0,-1.055,-1.51),at(1.49,-1.054,-1.51),at(1.45,-1.9,-1.51),at(0,-1.91,-1.51)],m.inset,front)
  // Arm rest, pull handle and electrical runs along each side.
  p.box([.215,.39,.893],at(1.216,-.689,-.235),m.seat,.045)
  for(const e of sides)p.tube(at(1.12,-.55,-.415+e*.157),at(1.083,-.389,-.415+e*.157),.024,m.hardware)
  p.tube(at(1.083,-.389,-.572),at(1.083,-.389,-.258),.032,m.handle)
  for(let i=0;i<(white?1:4);i++){
   const y=-.538-i*.035
   p.tube(at(1.286,y,-1.2),at(1.255,y,-.066),.012,m.edge,6)
  }
 }
 // A single deck runs between both pressure liners.
 p.box([2.98,.11,1.99],[0,-1.799,-.38],m.seal)
}

function ceiling(p:Parts,m:Finish,id:ExpeditionId){
 const white=id==='dragon',heavy=id==='shuttle'||id==='nuclear'||id==='modular'
 const down:P=[Math.PI/2,0,0]
 const rng=seeded(10+id.length)
 p.box([2.62,.054,1.851],[0,.505,-.42],m.shell,.023)
 p.box([1.489,.098,.912],[0,.435,-.773],m.inset,.027)
 p.box([1.41,.016,.831],[0,.385,-.773],m.face,.027)
 p.tube([-.752,.386,-1.207],[.752,.386,-1.207],.026,m.seal)
 p.tube([-.71,.379,-1.187],[.71,.379,-1.187],.011,m.hardware)
 // The beam and switches are fully overhead, beyond the forward sight line.
 p.box([.369,.061,.027],[0,.381,-1.139],m.inset,.005)
 m.plate.label(p,captions[id],[0,.381,-1.124],.334,.041)
 p.box([.253,.05,.684],[0,.376,-.789],m.seal,.01)
 p.box([.231,.038,.303],[0,.357,-.894],m.edge,.014)
 for(let i=0;i<9;i++)p.box([.19,.014,.014],[0,.337,-1.001+i*.027],m.inset)
 p.tube([0,.36,-.594],[0,.319,-.594],.092,m.hardware,24)
 p.tube([0,.32,-.594],[0,.312,-.594],.077,m.dial,24)
 for(let i=-3;i<=3;i++)p.box([2*Math.sqrt(.0053-(.019*i)**2),.007,.007],[0,.311,-.594+i*.019],m.edge)
 for(const s of sides){
  const at=(x:number,y:number,z:number):P=>[s*x,y,z]
  p.box([.231,.067,.639],at(.899,.424,-.789),m.seal,.021)
  p.box([.152,.019,.555],at(.899,.386,-.789),m.edge,.008)
  p.box([white?.116:.086,.009,.489],at(.899,.374,-.789),white?m.white:m.light,.005)
  for(const z of [-1.004,-.574])p.box([.143,.016,.021],at(.899,.369,z),m.hardware)
  const rows=heavy?4:2
  for(let i=0;i<rows;i++){
   const z=-1.047+.159*i
   p.box([.49,.033,.146],at(.417,.369,z),m.shell,.009)
   p.box([.463,.012,.102],at(.417,.353,z+.017),m.inset,.004)
   m.plate.label(p,(s<0?['CABIN  AIR','PWR  BUS  A','APU  CTRL','FUEL  CELL']:['THERMAL','PWR  BUS  B','GYRO  REF','RCS  FEED'])[i],at(.417,.35,z-.05),.194,.024,down)
   for(let j=0;j<7;j++){
    const x=.22+.065*j,on=rng()>.57
    if(white){
     p.box([.056,.012,.077],at(x,.343,z+.017),m.edge,.004)
     p.box([.039,.006,.003],at(x,.335,z-.01),on?m.light:m.dial)
    }else{
     p.tube(at(x,.352,z+.015),at(x,.329,z+.015),.018,m.edge,7)
     p.tube(at(x,.331,z+.015),at(x,.297,z+(on?.037:-.009)),.008,m.hardware,6,.01)
     p.box([.027,.007,.01],at(x,.344,z+.049),on?m.light:m.dial)
    }
   }
  }
  if(!heavy){
   for(let i=0;i<3;i++)p.box([.468,.016,.011],at(.422,.376,-.753+.036*i),m.hardware,.004)
   p.box([.486,.051,.172],at(.415,.36,-.521),m.seat,.025)
  }
  const ducts=white?1:3
  for(let j=0;j<ducts;j++){
   const x=1.038+j*.072
   p.tube(at(x,.416,-.944),at(x,.367,.291),.027,j===1?m.handle:m.hardware,9)
   for(let k=0;k<4;k++)p.tube(at(x,.412-k*.012,-.884+k*.3),at(x,.411-k*.012,-.857+k*.3),.032,m.edge,9)
  }
 }
}

function rotary(p:Parts,m:Finish,at:P,turn:number){
 // Seat the shaft and cap inside the adjoining parts.
 p.tube(at,offset(at,0,0,.009),.045,m.seal,16)
 p.tube(offset(at,0,0,.007),offset(at,0,0,.043),.033,m.hardware,12,.028)
 p.tube(offset(at,0,0,.041),offset(at,0,0,.047),.027,m.inset,12)
 p.box([.009,.039,.006],offset(at,0,0,.048),m.white,0,[0,0,turn])
 for(let i=-4;i<=4;i++){
  const a=i*.59
  p.box([.004,.012,.005],offset(at,.051*Math.sin(a),.051*Math.cos(a),.001),m.white,0,[0,0,-a])
 }
}
function breakerPanel(p:Parts,m:Finish,id:ExpeditionId,s:number){
 const at=(x:number,y:number,z:number):P=>[s*x,y,z]
 const heavy=id==='shuttle',smooth=id==='dragon',nuclear=id==='nuclear',rng=seeded(s<0?18:37)
 p.box([.456,.594,.056],at(1.039,-.161,.004),m.face,.016)
 m.plate.label(p,s<0?heavy?'FLIGHT  CTRL':nuclear?'REACTOR':smooth?'FLIGHT':'ATTITUDE':nuclear?'H₂  FEED':'SYSTEMS',at(1.029,.11,.033),.193,.032)
 if(smooth){
  p.box([.398,.371,.008],at(1.033,-.131,.032),m.off,.015)
  for(let i=0;i<4;i++){
   const x=.892+i*.093
   p.box([.072,.313,.006],at(x,-.131,.039),m.dial)
   for(let j=0;j<5;j++)p.box([.042,.002,.004],at(x,-.245+j*.06,.047),j===1?m.light:m.edge)
  }
  return
 }
 const banks=heavy?3:2
 for(let row=0;row<banks;row++){
  const y=.021-.116*row
  p.box([.403,.106,.017],at(1.035,y,.036),m.inset,.003)
  p.box([.385,.009,.023],at(1.035,y+.04,.046),m.hardware)
  for(let j=0;j<6;j++){
   const x=.88+j*.062,on=rng()>.52
   p.tube(at(x,y,.043),at(x,y,.062),.016,m.edge,8)
   p.tube(at(x,y,.062),at(x,y+(on?.021:-.021),.093),.006,m.hardware,7,.01)
   p.box([.031,.007,.005],at(x,y-.04,.046),on?m.light:m.dial)
  }
 }
 for(const i of [0,1,2])rotary(p,m,at(.91+.122*i,-.155-.056*banks,.036),rng()*2-1)
 for(const x of [.835,1.239])for(const y of [.109,-.429])screw(p,at(x,y,.031),m)
}

function throttleQuadrant(m:Finish){
 const g=new T.Group(),p=new Parts()
 for(const s of sides){
  p.box([.015,.019,.167],[s*.076,.002,.09],m.hardware)
  p.tube([s*.076,-.061,.165],[s*.076,.042,.165],.012,m.edge,7)
 }
 // The grip sleeve ends inside the metal collars.
 p.tube([-.112,0,.175],[.112,0,.175],.037,m.seal,14)
 p.tube([-.117,0,.175],[-.109,0,.175],.039,m.handle)
 p.tube([.109,0,.175],[.117,0,.175],.039,m.handle)
 m.plate.label(p,'THRUST',[0,.003,.213],.133,.026)
 p.finish(g,false)
 g.position.set(-.542,-.373,.036)
 return g
}

function meter(p:Parts,m:Finish,x:number,label:string,center:boolean){
 const y=center?.009:-.294,r=center?.108:.062
 const a:P=[x,y,.039]
 p.tube(a,offset(a,0,0,.019),r,m.inset,22)
 p.tube(offset(a,0,0,.02),offset(a,0,0,.023),r*.92,m.off,22)
 p.rim(offset(a,0,0,.019),r,.008,m.hardware,undefined,24)
 for(let j=0;j<=20;j++){
  const t=-2.3+4.6*j/20
  p.box([r*.033,r*(j%5?.092:.19),.002],offset(a,.746*r*Math.sin(t),.746*r*Math.cos(t),.026),j>=18?m.caution:j%5?m.dial:m.white,0,[0,0,-t])
 }
 m.plate.label(p,label,offset(a,0,-.392*r,.028),1.1*r,.251*r)
 const arm=new T.Mesh(new T.BoxGeometry(r*.059,r*.77,.004).translate(0,.27*r,0),m.light)
 arm.position.set(x,y,.072)
 p.tube(offset(a,0,0,.034),offset(a,0,0,.042),r*.101,m.hardware,9)
 return arm
}

function consoleParts(p:Parts,m:Finish,id:ExpeditionId,displays:CockpitDisplays,optic:Parts){
 const modern=id==='dragon',heavy=id==='nuclear'||id==='modular',retro=id==='eagle'||id==='apollo'||id==='soyuz'
 p.box([2.62,.828,.216],[0,-.238,-.111],m.face,.027)
 p.box([2.69,.062,.27],[0,.162,-.073],m.seal,.024)
 p.box([2.54,.008,.23],[0,.187,-.082],modern?m.shell:m.seat,.004)
 p.box([2.611,.022,.033],[0,.136,.035],modern?m.hardware:m.edge,.006)
 p.box([2.812,.134,.498],[0,.11,-.442],m.seat,.03)
 for(let i=0;i<18;i++)for(const s of sides){
  const x=s*(.39+i*.046)
  p.box([.023,.008,.137],[x,.191,-.131],m.inset,.003)
 }
 p.box([2.626,.163,.315],[0,-.537,-.038],m.edge,.035)
 p.box([2.299,.015,.029],[0,-.468,.114],m.hardware,.007)
 for(const s of sides){
  const at=(x:number,y:number,z:number):P=>[s*x,y,z]
  breakerPanel(p,m,id,s)
  p.box([.552,.27,.078],at(.516,.003,.006),modern?m.seal:m.edge,.011)
  p.box([.472,.232,.021],at(.516,.005,.041),m.off,.006)
  for(const x of [.264,.768]){
   if(modern)continue
   for(let j=0;j<5;j++){
    const y=.087-j*.041
    p.box([.026,.03,.021],at(x,y,.053),j===1&&x<.3?m.signal:m.face,.004)
    p.box([.014,.003,.002],at(x,y,.064),j===1&&x<.3?m.inset:m.white)
   }
  }
  p.box([.534,.078,.062],at(.517,-.178,.002),m.edge,.009)
  for(let i=0;i<8;i++){
   const x=.296+i*.063
   p.box([.053,.043,.032],at(x,-.173,.042),modern?m.off:m.seal,.004)
   p.box([.026,.008,.004],at(x,-.173,.058),i===1?m.signal:i===7?m.light:m.dial)
  }
  p.box([.508,.204,.039],at(.516,-.331,.012),modern?m.seal:m.inset,.016)
  if(heavy){
   p.tube(at(.198,-.149,.02),at(.198,-.149,.106),.017,m.hardware,9)
   p.tube(at(.198,-.391,.02),at(.198,-.391,.106),.017,m.hardware,9)
   p.tube(at(.198,-.149,.106),at(.198,-.391,.106),.022,m.handle,9)
  }
  if(modern){
   p.box([.488,.179,.015],at(.516,-.331,.032),m.off)
   for(let i=0;i<8;i++){
    const x=.32+i*.056
    p.box([.047,.083,.01],at(x,-.335,.042),m.edge)
    p.box([.026,.004,.004],at(x,-.307,.048),i===3?m.signal:m.dial)
   }
   continue
  }
  if(s<0){
   for(const x of [.339,.729])rotary(p,m,at(x,-.31,.038),x-.738)
   for(const x of [.466,.614])p.box([.031,.163,.012],at(x,-.336,.04),m.off,.004)
  }else{
   for(let i=0;i<4;i++)for(let j=0;j<3;j++){
    const key=at(.303+i*.055,-.267-j*.054,.048)
    p.box([.041,.042,.022],key,i===3&&j===0?m.lock:m.face,.004)
    p.box([.021,.003,.004],offset(key,0,0,.012),m.white)
   }
  }
 }
 displays.mount(p,.452,.214,.516,.005,.056)
 p.box([.444,.574,.039],[0,-.142,.015],modern?m.seal:m.face,.021)
 for(let i=0;i<5;i++){
  const x=-.135+.067*i
  for(let j=0;j<3;j++){
   const y=-.209-.059*j
   p.box([.056,.048,.025],[x,y,.043],m.inset,.006)
   p.box([.032,.006,.003],[x,y,.056],i===0&&j===2?m.signal:m.hardware)
  }
 }
 m.plate.label(p,captions[id],[0,-.386,.035],.285,.036)
 if(retro){
  optic.tube([0,.002,.025],[0,.002,.07],.141,m.seal,36)
  optic.rim([0,.002,.097],.12,.012,m.seal)
  optic.rim([0,.002,.077],.138,.009,m.hardware)
  for(const s of sides){
   for(const y of [-.095,.099])screw(p,[.159*s,y,.035],m,.012)
   const bracket=new T.Shape().moveTo(.055*s,-.0145).lineTo(.061*s,-.0145)
    .lineTo(.061*s,-.0005).lineTo(.1265*s,-.0005).lineTo(.1265*s,.0045).lineTo(.055*s,.0045).closePath()
   optic.record(new T.ExtrudeGeometry(bracket,{depth:.006,bevelEnabled:false}),m.caution,[0,0,.173])
  }
  optic.box([.011,.005,.004],[0,.002,.176],m.caution)
 }else{
  for(const s of sides){
   for(let i=0;i<3;i++){
    const y=.061-i*.055
    p.box([.072,.043,.022],[s*.165,y,.047],m.inset,.006)
    p.box([.045,.014,.006],[s*.165,y,.059],i===0?m.signal:i===1?m.dial:s<0?m.caution:m.light)
   }
  }
 }
}

export class MissionCabin{
 readonly group=new T.Group()
 private frame=new T.Group()
 private desk=new T.Group()
 private optic=new T.Group()
 private m:Finish
 private lever?:T.Group
 private ball?:T.Mesh
 private pointers:T.Mesh[]=[]
 constructor(readonly id:ExpeditionId,private instruments:CockpitDisplays){
  const p=new Parts(),m=this.m=finishes(id)
  windowFrame(p,m,id)
  ceiling(p,m,id)
  p.finish(this.frame,false)
  const optic=new Parts()
  consoleParts(p,m,id,instruments,optic)
  if(id!=='dragon'){
   this.desk.add(this.lever=throttleQuadrant(m))
   this.pointers.push(meter(p,m,.655,'FUEL',false))
  }
  if(id==='eagle'||id==='apollo'||id==='soyuz'){
   const ball=new T.Mesh(new T.SphereGeometry(.119,36,22),new T.MeshBasicMaterial({map:ballMap(id==='soyuz'),toneMapped:false}))
   ball.position.set(0,.002,.046)
   this.optic.add(this.ball=ball)
  }else{
   const hand=meter(optic,m,0,id==='nuclear'?'HEAT':'THRUST',true)
   this.optic.add(hand);this.pointers.push(hand)
  }
  optic.finish(this.optic,false)
  this.desk.add(this.optic)
  p.finish(this.desk,false)
  if(id!=='dragon')this.desk.add(this.pointers[0])
  this.group.add(this.frame,this.desk)
  this.group.traverse(o=>{o.receiveShadow=false})
  this.group.name=captions[id]
 }
 update(f:Flight,eye:V,aspect:number){
  this.group.position.copy(eye)
  this.group.quaternion.copy(f.s.q)
  const portrait=aspect<1
  const x=portrait?clamp(aspect*1.21,.357,1.14):clamp(aspect*.615,.58,1.29)
  this.frame.scale.set(x,portrait?1.57:1,1)
  this.desk.position.set(0,portrait?-1.078:-.738,portrait?-.994:-.98)
  this.desk.rotation.x=portrait?-.8:-.63
  this.desk.scale.set(x,portrait?clamp(x,.736,1):1,1)
  // Compensate for the steep angle of the panel and narrower portrait
  // layout so the mechanical horizon retains a circular aperture.
  const ratio=x/(this.desk.scale.y*(portrait?1.237:1.101))
  const aperture=clamp(1/Math.sqrt(ratio),.884,this.ball?1.365:1.07)
  this.optic.scale.set(aperture,aperture*ratio,1)
  this.instruments.update(f,portrait)
  this.m.plate.dim(this.instruments.overlay)
  const {s,d}=f
  const alarm=s.services?.enabled&&s.services.lastAlarm
  this.m.signal.color.setHex(alarm||s.skin>900||s.load>6?0xff532e:f.ap?0x8beeac:this.m.accent)
  if(this.ball){
   // The observer sees the near hemisphere. Reverse the local Z axis so
   // the visible sector represents the line of sight out of the window.
   const q=this.ball.quaternion.copy(s.q).invert().multiply(orient(d.pro,d.n))
   q.x=-q.x;q.y=-q.y
  }
  if(this.lever)this.lever.rotation.x=.542-.922*clamp(s.burn)
  let i=0
  if(this.id!=='dragon')this.pointers[i++].rotation.z=2.3-4.6*clamp(s.prop/s.spec.propellant)
  if(!this.ball)this.pointers[i].rotation.z=2.3-4.6*clamp(this.id==='nuclear'?s.skin/1200:s.burn)
 }
 dispose(){
  const mats=new Set<T.Material>(),maps=new Set<T.Texture>()
  this.group.traverse(o=>{
   if(!(o instanceof T.Mesh))return
   o.geometry.dispose()
   const mat=o.material
   if(this.instruments.owns(mat))return
   if(mat.map)maps.add(mat.map)
   mats.add(mat)
  })
  for(const map of maps)map.dispose()
  for(const mat of mats)mat.dispose()
  this.group.clear()
 }
}
