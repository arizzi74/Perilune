import * as T from 'three'
import type {Flight} from '../sim/flight'
import {clamp,mix,seeded,smooth,v,type V} from '../sim/math'
import type {CockpitDisplays} from './cabin-displays'
import {Parts,standard,type P} from './model'

const sides=[-1,1]
const light=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
const finish=(color:number,emissive:number,roughness=.49,metalness=.27)=>
 standard(color,metalness,roughness,{emissive})
const gasket=finish(0x282f34,0x14191c,.79,.07)
const cast=finish(0x596568,0x161e23,.51)
const dark=finish(0x27343d,0x121e26,.67,.22)
const bare=finish(0x828883,0x202c2b,.29,.55)
const carbon=finish(0x22282e,0x11151c,.85,.10)
const cream=finish(0xc4bda1,0x312c20,.61,.17)
const copper=finish(0xa56646,0x2d1f15,.59,.22)
const green=light(0x91e5cd),warm=light(0xf7cb99),cold=light(0xa7cee5),off=light(0x465b62)
const red=light(0xf5815f)
const graphiteScrew=finish(0x404c50,0x131e22,.36,.59)
const attitude=v()
const inverse=new T.Quaternion()

function panelFinish(){
 const size=128,rng=seeded(7081),pixels=new Uint8Array(size*size*4)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const brightness=209+rng()*30+7*Math.sin(y*3.1)+4*Math.sin(x*.31+y*.14)
  pixels.set([brightness,brightness,brightness,255],(y*size+x)*4)
 }
 const map=new T.DataTexture(pixels,size,size)
 map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.needsUpdate=true
 return standard(0x606b70,.45,.53,{map,emissive:0x192329})
}

const tags=[
 ['FLIGHT DATA','PFD / NAV'],['ENGINE SYSTEMS','MPS / RCS'],['ATTITUDE CONTROL','CONTROL BUS A'],
 ['COMMS / ASSIST','CONTROL BUS B'],['PRESSURE LOCK','KEEP CLEAR'],['GEAR','EXTENSION STATUS'],
 ['VIPER 07','FLIGHT DECK'],['THRUST','MANUAL CONTROL'],
] as const

function stencils(){
 if(typeof document==='undefined')return
 const canvas=document.createElement('canvas')
 canvas.width=1024;canvas.height=256
 const g=canvas.getContext('2d')
 if(!g)return
 for(const [i,[title,note]] of tags.entries()){
  const x=i%4*256,y=Math.floor(i/4)*128
  g.fillStyle=i===4?'#ecb78a':'#d2dacf'
  g.fillRect(x+14,y+23,4,43);g.fillRect(x+20,y+65,219,3)
  g.font='800 24px "Arial",sans-serif';g.fillText(title,x+25,y+55,218)
  g.font='700 18px "Courier New",monospace';g.fillText(note,x+25,y+93,210)
 }
 const rng=seeded(941)
 g.globalCompositeOperation='destination-out'
 for(let i=0;i<920;i++){
  g.globalAlpha=.16+rng()*.52
  g.fillRect(rng()*1024,rng()*256,1+rng()*5,.5+rng()*3)
 }
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return new T.MeshBasicMaterial({map,toneMapped:false,transparent:true,depthWrite:false})
}

function stencil(p:Parts,material:T.Material|undefined,index:number,w:number,h:number,position:P,rotation:P){
 if(!material)return
 const plane=new T.PlaneGeometry(w,h),uv=plane.attributes.uv
 for(let j=0;j<uv.count;j++)uv.setXY(j,(index%4+uv.getX(j))*.25,(1-Math.floor(index/4)+uv.getY(j))*.5)
 p.record(plane,material,position,rotation)
}

function windowFrame(p:Parts){
 for(const s of sides){
  const pt=(x:number,y:number,z:number):P=>[s*x,y,z]
  const header=[pt(0,.583,-1.23),pt(.239,.572,-1.227),pt(.497,.503,-1.192),pt(.715,.405,-1.021),pt(.847,.273,-.722)]
  const sill=[pt(.05,-.348,-1.466),pt(.28,-.352,-1.424),pt(.53,-.351,-1.333),pt(.718,-.336,-1.077),pt(.884,-.339,-.686)]
  for(let i=1;i<header.length;i++){
   const a=header[i-1],b=header[i],c=sill[i-1],d=sill[i]
   p.tube(a,b,.055,gasket,12,.052)
   p.tube([a[0],a[1]+.045,a[2]-.014],[b[0],b[1]+.039,b[2]-.008],.045,cast,12)
   p.tube(c,d,.051,gasket,12,.047)
   p.tube([c[0],c[1]-.041,c[2]+.025],[d[0],d[1]-.042,d[2]+.029],.039,cast,12,.038)
   p.face([a,b,[b[0]*1.18,b[1]+.15,b[2]+.26],[a[0]*1.18,a[1]+.15,a[2]+.26]],carbon,v(0,-1))
   p.face([c,d,[d[0]+s*.08,d[1]-.39,d[2]-.16],[c[0]+s*.08,c[1]-.39,c[2]-.16]],dark,v(0,0,1))
   const detail=(u:number,z:number,h:number):P=>[mix(a[0],b[0],u),mix(a[1],b[1],u)+h,mix(a[2],b[2],u)+z]
   p.tube(detail(.1,.039,-.021),detail(.93,.038,-.023),.012,i===2?bare:dark,8)
   p.tube(detail(.22,.047,-.025),detail(.85,.048,-.026),.004,i===2?green:off,8)
   p.ball(detail(.08,.053,-.010),.014,bare)
   p.ball(detail(.94,.054,-.02),.013,bare)
  }
  for(const [a,b] of [[header[3],sill[3]],[header[4],sill[4]]]){
   p.tube(a,b,.035,gasket,14,.054)
   p.tube([a[0]+s*.021,a[1]-.051,a[2]+.027],[b[0]+s*.017,b[1]+.038,b[2]+.039],.025,cast,12,.026)
   p.tube([a[0]-s*.013,a[1]-.13,a[2]+.036],[b[0]-s*.016,b[1]+.123,b[2]+.051],.007,bare,10)
  }
  p.tube(header[4],pt(.908,.313,.348),.058,cast,13,.067)
  p.tube(sill[4],pt(.926,-.358,.305),.071,gasket,13,.077)
  p.tube(pt(.894,-.308,-.558),pt(.954,-.319,.268),.020,bare,10)
  p.tube(pt(.941,-.273,-.569),pt(.971,-.298,.241),.012,copper,9)
  p.face([sill[4],pt(.934,-.360,.331),pt(.874,-.89,.438),pt(.806,-.771,-.643)],cast,v(-s,0,0))
  p.box([.108,.039,.127],pt(.828,-.293,-.788),bare,.007,[0,0,-s*.10])
  p.box([.057,.029,.094],pt(.821,-.26,-.772),gasket,.008)
  p.box([.042,.011,.036],pt(.818,-.241,-.79),s===1?green:warm,.003)
 }
 p.box([.163,.066,.160],[0,.559,-1.163],gasket,.015)
 p.box([.086,.034,.063],[0,.529,-1.119],dark,.007)
 for(const s of sides)p.box([.024,.012,.043],[s*.019,.508,-1.116],off,.002)
}

function noseOutside(p:Parts){
 const shell=finish(0x83989f,0x19262f,.48,.28)
 const stripe=finish(0xb66647,0x321f18,.51,.23)
 const edge=finish(0x415761,0x162128,.63,.3)
 p.hull([[-4.23,.020,-.85,-.90],[-4.13,.14,-.834,-.966],[-3.72,.295,-.78,-1.01],
  [-3.11,.42,-.75,-1.09],[-2.40,.53,-.649,-1.12],[-1.80,.61,-.59,-1.18],[-1.28,.65,-.53,-1.22]],
  shell,edge,edge)
 p.face([[-.055,-.824,-4.13],[.055,-.824,-4.13],[.083,-.768,-3.72],[-.083,-.768,-3.72]],stripe,v(0,1))
 p.face([[-.083,-.768,-3.72],[.083,-.768,-3.72],[.102,-.738,-3.112],[-.102,-.738,-3.112]],stripe,v(0,1))
 p.face([[-.102,-.738,-3.112],[.102,-.738,-3.112],[.115,-.637,-2.404],[-.115,-.637,-2.404]],stripe,v(0,1))
 for(const s of sides){
  const pt=(x:number,y:number,z:number):P=>[s*x,y,z]
  p.tube(pt(.111,-.775,-3.85),pt(.286,-.722,-3.185),.008,edge,6)
  p.tube(pt(.292,-.716,-3.156),pt(.346,-.633,-2.55),.008,edge,6)
  p.tube(pt(.06,-.729,-3.106),pt(.343,-.719,-3.107),.007,edge,6)
 }
}

function controls(p:Parts,state:T.Material,thermal:T.Material[],gear:T.Material[],labels?:T.Material){
 const r:P=[-.35,0,0]
 const console=panelFinish()
 // The dark pressure bulkhead and curved returns sit behind the removable
 // instruments. They close the cockpit between the sill and the floor.
 p.face([[-.89,-.368,-1.535],[.89,-.365,-1.535],[1.01,-1.18,-1.314],[-1.01,-1.17,-1.314]],dark,v(0,0,1))
 p.face([[-.815,-.763,-1.241],[.815,-.763,-1.241],[.824,-1.046,-.754],[-.824,-1.046,-.754]],console,v(0,1,1))
 p.box([1.66,.431,.255],[0,-.565,-1.345],cast,.084,r)
 p.box([1.56,.453,.119],[0,-.572,-1.235],gasket,.055,r)
 p.box([1.504,.409,.052],[0,-.565,-1.176],console,.044,r)
 p.box([1.455,.087,.19],[0,-.347,-1.253],dark,.033,[.15,0,0])
 p.box([1.273,.024,.064],[0,-.307,-1.263],cast,.007,[.15,0,0])
 p.box([.36,.355,.058],[0,-.564,-1.132],bare,.027,r)
 p.box([.327,.318,.041],[0,-.567,-1.102],gasket,.019,r)
 p.box([.258,.035,.038],[0,-.749,-1.058],dark,.009,r)
 for(const s of sides){
  const pt=(x:number,y:number,z:number):P=>[s*x,y,z]
  p.face([pt(.807,-.375,-1.222),pt(.927,-.381,-.657),pt(.903,-1.074,-.632),pt(.811,-1.118,-1.203)],dark,v(-s,0,1))
  p.face([pt(.777,-.765,-1.159),pt(.915,-.724,-.646),pt(.887,-.967,-.557),pt(.764,-.964,-1.018)],console,v(0,1,1))
  p.tube(pt(.771,-.774,-1.164),pt(.877,-.936,-.622),.015,bare,10)
  p.box([.521,.300,.073],pt(.484,-.563,-1.133),bare,.031,r)
  p.box([.483,.263,.062],pt(.484,-.564,-1.102),gasket,.019,r)
  p.tube(pt(.196,-.395,-1.162),pt(.774,-.395,-1.162),.012,bare,10)
  stencil(p,labels,s<0?0:1,.237,.061,pt(.488,-.424,-1.112),r)
  for(const x of [.241,.729]){
   p.tube(pt(x,-.672,-1.088),pt(x,-.665,-1.056),.010,graphiteScrew,8)
   p.tube(pt(x-.009,-.662,-1.051),pt(x+.009,-.662,-1.051),.003,bare,6)
  }
  for(const x of [.253,.718])p.tube(pt(x,-.414,-1.138),pt(x,-.418,-1.097),.011,cream,8)
  for(let i=0;i<6;i++){
   const x=.265+i*.077
   p.box([.063,.041,.046],pt(x,-.738,-1.046),cast,.007,r)
   p.box([.035,.011,.011],pt(x,-.728,-1.018),i===0?warm:i===3?cold:off,.002,r)
  }
  const bank:P=[-.75,-s*.42,0]
  const euler=new T.Euler(...bank),origin=v(...pt(.947,-.529,-.946))
  const at=(x:number,y:number,z:number):P=>v(x,y,z).applyEuler(euler).add(origin).toArray()
  p.box([.303,.289,.067],at(0,0,0),cast,.026,bank)
  p.box([.270,.253,.034],at(0,0,.033),gasket,.017,bank)
  stencil(p,labels,s<0?2:3,.237,.061,at(0,.088,.054),bank)
  for(let row=0;row<3;row++)for(let col=0;col<3;col++){
   const x=(col-1)*.067,y=.029-row*.057
   p.box([.051,.045,.026],at(x,y,.055),console,.007,bank)
   p.box([.031,.011,.012],at(x,y+.008,.069),row===0&&col===0?warm:(col+row)%4===1?green:off,.002,bank)
  }
  for(const x of [-.118,.118]){
   p.tube(at(x,-.102,.045),at(x,-.102,.058),.009,bare,8)
   p.tube(at(x-.005,-.102,.061),at(x+.005,-.102,.061),.0025,gasket,6)
  }
  p.tube(at(-.103,-.110,.049),at(.103,-.110,.049),.005,copper,7)
  p.box([.254,.149,.48],pt(.775,-.722,-.546),dark,.042,[0,s*.14,0])
  p.box([.211,.045,.268],pt(.779,-.633,-.607),gasket,.013,[0,s*.14,0])
  stencil(p,labels,s<0?7:4,.153,.053,pt(.776,-.599,-.730),[-1.37,s*.12,0])
  for(let i=0;i<5;i++){
   const x=.704+i*.036
   p.box([.022,.025,.115],pt(x,-.597,-.618),i===2?copper:bare,.006)
   p.box([.019,.032,.028],pt(x,-.571,-.589-(i%2?.052:0)),gasket,.005,[-.48,0,0])
  }
  p.box([.093,.040,.092],pt(.769,-.587,-.411),bare,.012)
  p.rim(pt(.77,-.544,-.409),.039,.014,copper,[-1.17,0,s*.065],15)
  p.tube(pt(.823,-.616,-.609),pt(.803,-.718,-.359),.013,bare,10)
  p.box([.064,.061,.092],pt(.81,-.744,-.366),console,.015)
 }
 p.box([.319,.038,.045],[0,-.353,-1.137],gasket,.008)
 stencil(p,labels,6,.213,.053,[0,-.797,-.997],[-.38,0,0])
 stencil(p,labels,5,.138,.049,[.161,-.780,-1.011],[-.35,0,0])
 for(let i=0;i<thermal.length;i++)p.box([.037,.018,.02],[(i-2.5)*.045,-.337,-1.111],thermal[i],.003)
 p.box([.136,.032,.03],[0,-.308,-1.179],state,.005)
 for(let i=0;i<gear.length;i++)p.box([.025,.016,.027],[(i-1)*.040,-.749,-1.034],gear[i],.003)
 p.box([1.53,.145,1.825],[0,-.963,-.498],carbon,.065)
 p.box([.472,.093,.43],[0,-.867,-.441],cast,.04)
 p.box([.291,.055,.238],[0,-.804,-.452],gasket,.021)
}

class FighterDisplay{
 readonly material=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false})
 private readonly canvas=typeof document==='undefined'?undefined:document.createElement('canvas')
 private last=-Infinity
 private previous=''
 constructor(){
  if(!this.canvas){this.material.color.setHex(0x152f3b);return}
  this.canvas.width=480;this.canvas.height=448
  const map=new T.CanvasTexture(this.canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  this.material.map=map
 }
 update(f:Flight){
  const g=this.canvas?.getContext('2d')
  if(!g)return
  const {s,d}=f,key=[s.gearDown,s.control,s.destroyed,s.burn>.01,s.driveHeat>.86].join()
  if(key===this.previous&&f.clock>=this.last&&f.clock-this.last<.084)return
  this.last=f.clock;this.previous=key
  const cyan='#8cd8d7',green='#aaf4b4',ink='#d9efdf',line='#335664',muted='#719b9f',amber='#efb17f'
  const text=(x:number,y:number,size:number,message:string,tint=ink)=>{
   g.fillStyle=tint;g.font=`600 ${size}px "IBM Plex Mono",monospace`;g.fillText(message,x,y)
  }
  const stroke=(color:string,width:number,points:number[])=>{
   g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(points[0],points[1])
   for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1])
   g.stroke()
  }
  const bg=g.createLinearGradient(0,0,0,448)
  bg.addColorStop(0,'#1b3842');bg.addColorStop(1,'#101e29')
  g.fillStyle=bg;g.fillRect(0,0,480,448)
  text(19,35,25,'FLIGHT DIRECTOR',cyan)
  text(328,34,22,'VII B / 07',muted)
  stroke(line,2,[19,46,461,46])
  const up=attitude.copy(d.n).applyQuaternion(inverse.copy(s.q).invert())
  const pitch=Math.asin(clamp(-up.z,-1,1)),roll=Math.atan2(up.x,up.y)
  g.save();g.translate(240,166)
  g.beginPath();g.arc(0,0,101,0,Math.PI*2);g.clip()
  g.rotate(roll)
  const horizon=clamp(pitch*96,-990,990)
  g.fillStyle='#214d5f';g.fillRect(-240,-240,480,480)
  g.fillStyle='#364842';g.fillRect(-240,horizon,480,420)
  stroke(ink,3,[-180,horizon,180,horizon])
  for(let i=-9;i<=9;i++){
   if(!i)continue
   const y=horizon+i*22,w=i%2===0?34:20
   stroke(muted,2,[-w,y,w,y])
  }
  g.restore()
  g.save();g.translate(240,166)
  g.strokeStyle=cyan;g.lineWidth=3
  g.beginPath();g.arc(0,0,105,0,Math.PI*2);g.stroke()
  for(let i=0;i<24;i++){
   stroke(i%3===0?cyan:line,2,[0,-103,0,i%3===0?-90:-95])
   g.rotate(Math.PI/12)
  }
  stroke(amber,4,[-69,2,-36,2,-36,16])
  stroke(amber,4,[69,2,36,2,36,16])
  g.strokeStyle=amber;g.beginPath();g.arc(0,2,7,0,Math.PI*2);g.stroke()
  g.restore()
  text(23,110,18,'LOAD',muted);text(20,139,27,`${s.load.toFixed(1)}G`)
  text(372,110,18,'DRIVE',muted);text(369,139,27,`${Math.round(s.burn*100)}%`)
  text(22,220,18,'CONTROL',muted);text(22,245,21,f.ap?'AUTO':'SEAT',f.ap?green:ink)
  text(371,220,18,'GEAR',muted);text(370,245,21,s.gear>.97?'DOWN':s.gear>.03?'TRANSIT':'UP',s.gear>.97?green:ink)
  stroke(line,2,[19,286,461,286])
  const display=clamp(s.burn),heat=clamp(s.driveHeat)
  for(let channel=0;channel<3;channel++){
   const y=325+38*channel
   text(24,y+1,19,`M0${channel+1}`,cyan)
   for(let i=0;i<19;i++){
    g.fillStyle=i/19<display?i>15?amber:green:line
    g.fillRect(85+i*14,y-14,10,14)
   }
   text(367,y+1,18,display>.01?'ACTIVE':'READY',heat>.8?amber:muted)
  }
  g.fillStyle='#050e1538'
  for(let y=2;y<448;y+=5)g.fillRect(0,y,480,1)
  this.material.map!.needsUpdate=true
 }
}

export class ViperCockpit{
 readonly group=new T.Group()
 private readonly state=light(0x8cbece)
 private readonly thermal=Array.from({length:6},()=>light(0x39535d))
 private readonly gear=Array.from({length:3},()=>light(0x415258))
 private readonly display=new FighterDisplay()
 private readonly stick=new T.Group()
 private readonly throttle=new T.Group()
 constructor(private readonly displays:CockpitDisplays){
  this.group.name='Viper flight deck'
  const p=new Parts()
  windowFrame(p);noseOutside(p);controls(p,this.state,this.thermal,this.gear,stencils())
  p.plane(.299,.276,[0,-.565,-1.075],this.display.material,[-.35,0,0])
  this.displays.mount(p,.442,.222,.484,-.562,-1.063,[-.35,0,0])
  p.finish(this.group,false)
  const control=new Parts()
  control.tube([0,0,0],[0,.130,-.009],.028,bare,12,.021)
  control.box([.087,.167,.089],[0,.204,-.019],gasket,.025,[.22,0,-.11])
  control.box([.084,.057,.091],[-.006,.271,-.042],cast,.017,[.22,0,-.11])
  control.box([.038,.017,.041],[-.009,.276,.004],copper,.007,[.22,0,-.11])
  for(let i=0;i<4;i++)control.box([.067,.01,.028],[.008,.161+i*.026,.024-i*.008],bare,.004,[.22,0,-.11])
  control.finish(this.stick,false)
  this.stick.position.set(0,-.811,-.438)
  const power=new Parts()
  power.tube([0,0,0],[0,.098,-.041],.028,bare,12)
  power.tube([-.069,.106,-.034],[.057,.106,-.034],.034,gasket,14)
  power.box([.037,.019,.027],[.026,.129,-.024],warm,.007)
  power.finish(this.throttle,false)
  this.throttle.position.set(-.699,-.703,-.441)
  this.group.add(this.stick,this.throttle)
  this.group.traverse(g=>g.receiveShadow=false)
 }
 update(f:Flight,eye:V,aspect:number){
  const portrait=aspect<1
  this.group.position.set(0,portrait?-.114:0,0).applyQuaternion(f.s.q).add(eye)
  this.group.quaternion.copy(f.s.q)
  this.group.scale.set(portrait?Math.min(.88,aspect*1.65):1,1,1)
  this.displays.update(f,portrait);this.display.update(f)
  const {s,axes}=f
  const hot=s.driveHeat>.83
  this.state.color.copy(hot?red.color:s.burn>.02?warm.color:f.ap?green.color:cold.color)
  this.thermal.forEach((lamp,i)=>lamp.color.copy(s.driveHeat>(i+.5)/6?(i>3?warm:green).color:off.color))
  this.gear.forEach(lamp=>lamp.color.copy((s.gear>.97?green:s.gear>.02?warm:off).color))
  this.stick.rotation.set(-.19*(axes?.x??0),0,.22*(axes?.z??0))
  this.throttle.rotation.x=mix(.28,-.54,smooth(s.burn))
 }
}
