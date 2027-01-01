import * as T from 'three'
import {mix,seeded,TAU} from '../sim/math'
import {Parts,standard,type P} from './model'
import {SurfaceBatch,fullShell,plate,profile,shell} from './asterion-geometry'

const sides=[-1,1]
const armor=0xa9bbc0, mist=0xc3cdcb, slate=0x5a7078, graphite=0x26373e, iron=0x39464d
const oxide=0x9f4d36, accent=0xc96744, white=0xe6e1d3
const angles=(a:number,b:number,u:number)=>mix(a,b,u)*Math.PI
const lit=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false})
const navHousing=standard(0x24373c,.36,.51)
const canopyLatch=standard(0x849391,.62,.34)
const skin=(metalness:number,roughness:number,extra:T.MeshStandardMaterialParameters={})=>
 standard(0xffffff,metalness,roughness,{vertexColors:true,...extra})

function abrasion(){
 const width=256, pixels=new Uint8Array(width*width*4), rand=seeded(401651)
 const wear=Array.from({length:140},()=>[rand()*width,rand()*width,rand()*15+2,rand()*1.7+.35,rand()*42])
 for(let y=0;y<width;y++)for(let x=0;x<width;x++){
  const noise=rand()
  const wash=6*Math.sin(x/width*TAU)*Math.cos(y/width*TAU*3)
   +4*Math.cos(x/width*TAU*5+y/width*TAU*2)+7*Math.sin(y/width*TAU*11+x/width*TAU)
  const value=226+wash+noise*14
  const i=4*(y*width+x)
  pixels.set([value,value+1,value+2,255],i)
 }
 for(const [x,y,length,thickness,dark] of wear)for(let k=0;k<length;k++)for(let j=0;j<thickness;j++){
  const i=4*((Math.floor(y+k)%width)*width+(Math.floor(x+k*.12+j)%width))
  const depth=dark*Math.sin(Math.PI*(k+.3)/(length+1))
  for(let c=0;c<3;c++)pixels[i+c]-=depth
 }
 const map=new T.DataTexture(pixels,width,width)
 map.colorSpace=T.SRGBColorSpace
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
 map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true
 return map
}

const keel=shell([
 [-4.99,0,-.045,.012,.014],[-4.93,0,-.043,.171,.09],[-4.74,0,-.04,.319,.136],
 [-4.37,0,-.033,.413,.18],[-3.72,0,-.008,.505,.237],[-2.8,0,.03,.619,.319],
 [-2.04,0,.06,.742,.372],[-1.21,0,.07,.86,.411],[-.32,0,.028,.935,.478],
 [.57,0,-.01,1.022,.515],[1.55,0,-.087,1.054,.565],[2.43,0,-.137,1.006,.57],
 [3.58,0,-.143,.79,.53],[4.42,0,-.136,.465,.39],[4.66,0,-.128,.261,.24],
],.82)

function armoredHull(plates:SurfaceBatch,metal:SurfaceBatch){
 fullShell(plates,keel,-4.99,4.66,slate,88,44)
 // The main cladding terminates along separate fore-aft rows. Small gaps
 // reveal the carrier skin beneath the slightly raised, beveled tiles.
 const stripes=[.13,.37,.45,.55,.63,.87]
 const stations=[-4.91,-4.43,-3.72,-2.86,-1.91,-.96,.21,1.38,2.54,3.54,4.54]
 const colors=[armor,0xa0b3b9,0xaebfc1,0xa1b1b2,0xb7c4c5,0x9faeb5]
 for(let j=0;j<stations.length-1;j++){
  const z0=stations[j]+.007,z1=stations[j+1]-.01
  for(let i=0;i<stripes.length-1;i++){
   const a0=stripes[i]+.002,a1=stripes[i+1]-.002
   const color=i===2&&j>=1&&j<=4?(j===2?accent:oxide):colors[(i+2*j)%colors.length]
   plate(plates,keel,a0*Math.PI,a1*Math.PI,z0,z1,.013,color,.09,5,7)
  }
  for(const s of sides){
   const a=s===1?-.10:.90
   plate(plates,keel,(a+.004)*Math.PI,(a+.225)*Math.PI,z0,z1,.012,colors[(j+3)%colors.length],.11,6,7)
  }
  for(const [a0,a1] of [[1.13,1.33],[1.34,1.56],[1.57,1.77],[1.78,1.89]]){
   plate(plates,keel,a0*Math.PI,a1*Math.PI,z0,z1,.009,j%3===0?0x657785:0x778c92,.1,5,6)
  }
 }
 for(const s of sides){
  const chine=shell([
   [-3.88,s*.444,-.028,.018,.017],[-3.49,s*.483,-.02,.087,.081],
   [-2.31,s*.685,-.012,.09,.121],[-1.33,s*.821,-.004,.152,.162],
   [-.53,s*.916,-.005,.217,.181],[.45,s*.994,-.05,.207,.142],
   [1.01,s*.96,-.083,.084,.093],[1.3,s*.945,-.114,.035,.038],
  ],.56)
  fullShell(plates,chine,-3.88,1.3,slate,38,32)
  const a=s===1?.06:.69
  plate(plates,chine,a*Math.PI,(a+.25)*Math.PI,-3.49,.72,.012,mist,.19,11,26)
  const b=s===1?.04:.88
  plate(plates,keel,b*Math.PI,(b+.09)*Math.PI,-4.48,-3.04,.022,0x7d9196,.18,7,19)
  for(const z of [-3.59,-2.93,-2.18,-1.34,.18,2.04,2.78]){
   const ang=(s===1?.263:.737)*Math.PI
   const start=keel(ang,z,.015),end=keel(ang,z,.027)
   metal.rod(start,end,.029,.024,iron)
  }
 }
 const belly=shell([
  [-3.1,0,-.21,.13,.062],[-2.03,0,-.38,.29,.12],[-.81,0,-.42,.39,.166],
  [.53,0,-.536,.466,.189],[1.72,0,-.661,.446,.219],[2.45,0,-.627,.387,.229],
  [3.33,0,-.516,.289,.173],[4.35,0,-.331,.085,.097],
 ],.65)
 fullShell(plates,belly,-3.1,4.35,iron,34,32)
 for(let i=0;i<8;i++){
  const z=-2.86+i*.84
  plate(plates,belly,1.29*Math.PI,1.71*Math.PI,z,z+.75,.01,i%3===0?0x506670:0x53626b,.12,7,6)
 }
}

const foilShape=profile([
 [.84,-.64,4.03,-.076,.224],[1.27,-.11,3.93,-.117,.181],
 [1.66,.59,3.82,-.203,.134],[2.22,1.42,3.72,-.316,.088],
 [2.67,2.00,3.39,-.390,.059],[2.90,2.33,3.16,-.424,.031],
])
function foil(s:number,x:number,chord:number,upper:boolean,rise=0):P{
 const [,front,back,y,depth]=foilShape(x),bow=Math.max(0,Math.sin(Math.PI*chord))**.72
 return [s*x,y+(upper?1:-1)*depth*(.12+.88*bow)+(upper?rise:-rise),mix(front,back,chord)]
}
function wings(plates:SurfaceBatch,metal:SurfaceBatch,hardware:Parts,labels?:T.Material){
 for(const s of sides){
  const surface=(x0:number,x1:number,c0:number,c1:number,up:boolean,rise:number,tint:number,steps=12)=>{
   plates.surface((u,w)=>foil(s,mix(x0,x1,(s===1)===up?1-u:u),mix(c0,c1,w),up,rise),steps,14,tint,
    (u,w)=>[mix(x0,x1,u)*1.3,mix(c0,c1,w)*3.1])
  }
  surface(.84,2.9,0,1,true,0,graphite,40)
  surface(.84,2.9,0,1,false,0,graphite,40)
  for(const upper of [true,false]){
   surface(.845,2.894,.004,.064,upper,.007,upper?0x9ca9aa:0x829499,44)
   surface(.857,1.635,.076,.731,upper,.009,upper?mist:0x6b818d,21)
   surface(1.644,2.216,.078,.750,upper,.009,upper?armor:0x738a92,19)
   surface(2.226,2.879,.075,.746,upper,.009,upper?0x9fafa9:0x879594,19)
   surface(.857,2.885,.757,.795,upper,.007,0x51616a,38)
   surface(.915,1.974,.811,.988,upper,.010,upper?0x819799:0x6e858e,27)
   surface(1.989,2.866,.824,.986,upper,.009,upper?0x9dabaf:0x899aa0,22)
   surface(2.463,2.533,.09,.744,upper,.015,oxide,6)
   surface(2.543,2.566,.09,.744,upper,.015,accent,5)
  }
  for(const chord of [0,1])plates.surface((u,w)=>{
   const x=mix(.84,2.90,s===1?u:1-u)
   const bottom=foil(s,x,chord,false),top=foil(s,x,chord,true)
   return [bottom[0],mix(bottom[1],top[1],chord===0?1-w:w),bottom[2]]
  },38,1,slate)
  plates.surface((u,w)=>{
   const chord=s===1?1-u:u, bottom=foil(s,2.9,chord,false),top=foil(s,2.9,chord,true)
   return [bottom[0],mix(bottom[1],top[1],w),bottom[2]]
  },20,1,iron)
  for(const x of [1.68,1.90,2.11,2.31,2.72,2.80]){
   for(const c of [.12,.72,.92])metal.rod(foil(s,x,c,true,.007),foil(s,x,c,true,.023),.021,.021,c===.92?iron:slate)
  }
  for(const x of [1.16,1.36,1.54,1.73]){
   const start=foil(s,x,.65,true,.016),end=foil(s,x+.09,.68,true,.016)
   metal.rod(start,end,.029,.009,iron)
  }
  // Hinges and control rods remain visible from beneath the trailing edge.
  for(const x of [1.55,2.02,2.34,2.67]){
   const start=foil(s,x,.750,false,.012),end=foil(s,x,.955,false,.022)
   metal.rod(start,end,.061,.039,iron)
  }
  hardware.box([.058,.064,.216],[s*2.849,-.438,2.762],navHousing,.019)
  hardware.box([.037,.033,.146],[s*2.880,-.431,2.762],lit(s===1?0x9affd1:0xff674f),.009)
  if(labels){
   const mark=new SurfaceBatch()
   mark.surface((u,w)=>foil(s,mix(1.80,2.43,s===1?1-u:u),mix(.24,.54,w),true,.019),12,10,0xffffff,
    (u,w)=>[w,1-u])
   hardware.record(mark.mesh(labels,'').geometry,labels)
  }
 }
}

const canopyProfile=profile([
 [-2.31,0,.422,.034,.029],[-2.09,0,.434,.233,.129],[-1.76,0,.413,.432,.367],
 [-1.24,0,.414,.554,.611],[-.71,0,.437,.584,.679],[-.21,0,.439,.548,.657],
 [.27,0,.436,.455,.543],[.61,0,.426,.301,.349],[.82,0,.423,.127,.144],[.89,0,.419,.049,.045],
])
function canopyPoint(a:number,z:number,r=0):P{
 const [, ,y,b,h]=canopyProfile(z)
 return [(b+r)*Math.cos(a),y+(h+r)*Math.sin(a)**.82,z]
}
function cockpitShell(group:T.Group,plates:SurfaceBatch,metal:SurfaceBatch,hardware:Parts){
 const glass=new SurfaceBatch(),tinted=new SurfaceBatch(),seal=new SurfaceBatch()
 glass.surface((u,w)=>canopyPoint(angles(.015,.985,u),mix(-2.31,.89,w)),38,56,0x213f4d)
 // Nano-coated margins shelter an uninterrupted forward pane. A smooth metallic
 // substrate supplies the main reflection with a faint copper tint at the edges.
 for(const s of sides){
  const a0=s===1?.018:.835,a1=s===1?.165:.982
  tinted.surface((u,w)=>canopyPoint(angles(a0,a1,u),mix(-2.10,.66,w),.006),14,50,0x35414c)
  const edge=s===1?.03:.97
  for(let i=0;i<30;i++){
   const z=mix(-2.31,.89,i/30),end=mix(-2.31,.89,(i+1)/30)
   metal.rod(canopyPoint(edge*Math.PI,z,.016),canopyPoint(edge*Math.PI,end,.016),.046,.028,0x56696f)
  }
  for(let i=0;i<5;i++){
   const z=-1.24+i*.355
   const lock=canopyPoint(edge*Math.PI,z,.035)
   hardware.box([.048,.053,.141],lock,canopyLatch,.009)
  }
 }
 for(const z of [-1.93,.36]){
  seal.surface((u,w)=>canopyPoint(angles(.025,.975,u),z+.056*w,.013),44,2,0x172830)
  plates.surface((u,w)=>canopyPoint(angles(.032,.968,u),z+.013+.028*w,.021),44,2,z<0?0x758890:0x9cabaa)
 }
 const surround=skin(.5,.32,{emissive:0x07121b})
 const lens=skin(.66,.13,{emissive:0x06161f})
 group.add(glass.mesh(lens,'Armored oval canopy'),tinted.mesh(surround,'Canopy anti-glare coating'),seal.mesh(skin(.12,.66),'Canopy seals'))
}

function dorsalFin(plates:SurfaceBatch,metal:SurfaceBatch,labels?:T.Material,parts?:Parts){
 const fin=profile([
  [.85,.229,4.40,.204,0],[1.1,.98,4.34,.183,0],[1.35,1.82,4.33,.139,0],
  [1.61,2.71,4.19,.099,0],[1.88,3.56,4.04,.061,0],[1.95,3.75,3.96,.027,0],
 ])
 const point=(s:number,y:number,chord:number,raise=0):P=>{
  const [,front,back,thickness]=fin(y)
  return [s*(thickness*(.17+.83*Math.max(0,Math.sin(chord*Math.PI))**.64)+raise),y,mix(front,back,chord)]
 }
 for(const s of sides){
  const panel=(y0:number,y1:number,c0:number,c1:number,raise:number,color:number)=>
   plates.surface((u,w)=>point(s,mix(y0,y1,u),mix(c0,c1,s===1?w:1-w),raise),21,19,color,
    (u,w)=>[mix(y0,y1,u)*1.3,mix(c0,c1,w)*2.1])
  panel(.85,1.95,0,1,0,iron)
  panel(.91,1.93,.023,.70,.006,armor)
  panel(.96,1.92,.723,.981,.009,0x829497)
  panel(1.76,1.944,.074,.677,.012,oxide)
  panel(1.735,1.750,.074,.677,.013,accent)
  for(const y of [1.11,1.32,1.48,1.63]){
   metal.rod(point(s,y,.702,.006),point(s,y,.85,.015),.031,.020,iron)
  }
  if(labels&&parts){
   const b=new SurfaceBatch()
   b.surface((u,w)=>point(s,mix(1.35,1.61,w),mix(.39,.66,s===1?u:1-u),.02),9,9,0xffffff)
   parts.record(b.mesh(labels,'').geometry,labels)
  }
 }
 for(const c of [0,1])plates.surface((u,w)=>{
  const y=mix(.85,1.95,u),a=point(c===0?-1:1,y,c),b=point(c===0?1:-1,y,c)
  return [mix(a[0],b[0],w),y,a[2]]
 },22,1,slate)
 plates.surface((u,w)=>{
  const a=point(-1,1.95,u),b=point(1,1.95,u)
  return [mix(a[0],b[0],w),a[1],a[2]]
 },16,1,oxide)
}

function hullMark(){
 if(typeof document==='undefined')return
 const canvas=document.createElement('canvas');canvas.width=384;canvas.height=256
 const g=canvas.getContext('2d')
 if(!g)return
 g.textAlign='left';g.fillStyle='#28373e'
 g.font='900 122px "Arial",sans-serif';g.fillText('07',16,113)
 g.font='700 36px "Courier New",monospace';g.fillText('VIPER / VIIb',19,159)
 g.font='700 22px "Courier New",monospace';g.fillText('FLIGHT SYSTEMS',19,203)
 g.fillRect(22,218,285,5)
 for(let x=216;x<336;x+=17){
  g.beginPath();g.moveTo(x,23);g.lineTo(x+9,23);g.lineTo(x-25,105);g.lineTo(x-34,105);g.fill()
 }
 const rng=seeded(192)
 g.globalCompositeOperation='destination-out'
 for(let i=0;i<560;i++){
  g.globalAlpha=.16+rng()*.66
  g.fillRect(rng()*384,rng()*256,.5+rng()*4,.4+rng()*2)
 }
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return new T.MeshStandardMaterial({map,metalness:.1,roughness:.7,transparent:true,depthWrite:false,side:T.DoubleSide})
}

function instrumentHardware(parts:Parts){
 const dark=standard(0x22343a,.42,.49)
 const machined=standard(0x87999e,.55,.36)
 const plate=standard(0x676663,.43,.45)
 const warm=lit(0xf6bf81),cool=lit(0xbcdaed)
 for(const s of sides){
  // Short recessed wing-root housings leave the linear leading edge clear.
  parts.tube([s*2.123,-.316,.87],[s*2.123,-.321,1.76],.104,dark,10,.143)
  parts.tube([s*2.123,-.313,.61],[s*2.123,-.316,.91],.061,machined,12,.079,true)
  parts.tube([s*2.123,-.313,.589],[s*2.123,-.313,.665],.077,dark,12,.077,true)
  parts.tube([s*2.123,-.313,.68],[s*2.123,-.313,.69],.060,dark,12)
  for(let k=0;k<4;k++){
   const z=.81+k*.176
   parts.rim([s*2.123,-.318,z],.081,.011,k===3?plate:machined,undefined,12)
  }
  for(let i=0;i<5;i++){
   parts.box([.07,.018,.124],[s*(.612+.025*i),-.621,2.82+i*.139],i===0?plate:dark,.007)
  }
  parts.box([.092,.039,.159],[s*.38,.253,-3.96],dark,.015,[0,s*.14,s*-.45])
  parts.box([.046,.015,.082],[s*.393,.277,-3.96],cool,.005,[0,s*.14,s*-.45])
  parts.tube([s*.325,-.281,-3.49],[s*.536,-.438,-2.47],.022,plate,12,.038)
 }
 parts.box([.167,.067,.219],[0,1.119,-.62],dark,.017)
 parts.box([.112,.024,.069],[0,1.157,-.665],warm,.008)
}

export function buildViperAirframe(group:T.Group){
 const plates=new SurfaceBatch(),metal=new SurfaceBatch(),hardware=new Parts(),label=hullMark()
 const finish=skin(.31,.44,{map:abrasion()})
 finish.bumpMap=finish.map;finish.bumpScale=.005
 armoredHull(plates,metal)
 wings(plates,metal,hardware,label)
 cockpitShell(group,plates,metal,hardware)
 dorsalFin(plates,metal,label,hardware)
 instrumentHardware(hardware)
 group.add(plates.mesh(finish,'Ceramic cladding and flight surfaces'),metal.mesh(skin(.68,.42),'Aircraft fittings'))
 hardware.finish(group)
}
