import {clamp,mix,smooth,TAU} from '../../sim/math'
import {kind,local,site,type Layout,type Point,type P} from './batch'

const basalt=0x49332b
const ice=0xbcd8ed
const rust=0x9b4726
type Stack=[number,number,number][]
// Fractional surface tags select the fractured variant of the ice BRDF.
// The parent material is still ice when rounded to the nearest integer.
const pressureIce=kind.ice+.25
const floeBeds=[0x91aab8,0xa0b7c3,0xbfced5]
const ridgeBeds=[0x7796a7,0xa0b9c9,0xc5d4dc,0xa6bfcc,0x976548,0x243b4c,
 0x835238,0xa0b6c1,0xcddbe3,0xb0c3cd,0x839fae]

// Extrude a broken edge through the beds of one raft. Keep the outer
// corners and derive the fracture from its original, seeded footprint.
// A single extra point per side gives the exposed lip a chipped silhouette.
function breakIce(ring:P[],p:Point,r:number,h:number,dy:number,heading:number){
 const result:P[]=[]
 for(let j=0;j<ring.length;j++){
  const a=ring[j],b=ring[(j+1)%ring.length]
  const phase=heading+3.83*j,t=.5+.215*Math.cos(phase)+.12*Math.sin(phase+dy*4.8)
  const x=mix(a[0],b[0],t),z=mix(a[2],b[2],t)
  const offset=dy<0?0:.17*Math.sin(phase*2.7+dy*4.68)-.074
  const nick=dy<0?0:Math.min(r,h)*(.126*Math.sin(phase*1.63)-.19*Math.max(0,dy-.46))
  result.push(a,[x+(x-p.x)*offset,mix(a[1],b[1],t)+nick,z+(z-p.z)*offset])
 }
 return result
}
// A broken, tilted prism. Beds share a footprint, but each face recedes
// at a slightly different rate. The bottom penetrates the terrain mesh.
function outcrop(l:Layout,p:Point,r:number,h:number,beds:Stack,polar=false,tilt=.2,n=7){
 const {rock:g,rand,height}=l,{x,z}=p
 const bottom=height(x,z),heading=rand()*TAU
 const u=Math.cos(heading),w=Math.sin(heading)
 const lean=tilt*(rand()-.5)*2
 const floe=polar&&l.id==='europa'
 const split=floe&&r>(l.small?1.6:.74)&&Math.hypot(x-l.x,z-l.z)<125
 const circumference=Array.from({length:n},(_,i)=>{
  const t=(i+rand()*.32)*TAU/n
  const dr=r*(.78+rand()*.39)
  const xx=dr*Math.cos(t),zz=dr*Math.sin(t)*(.63+rand()*.34)
  return [u*xx-w*zz,w*xx+u*zz,.88+rand()*.16]
 })
 let last:P[]=[]
 for(const [i,[dy,width,color]] of beds.entries()){
  const corners:P[]=circumference.map(([a,b,s])=>{
   const k=width*(.96+rand()*.08)
   if(floe&&dy>0){
    // A tilted plate splits along its loaded side. Opposing corners
    // recede unequally and fracture across a common plane of weakness.
    const along=(u*a+w*b)/r,across=(u*b-w*a)/r
    const cut=.27*along+.17*across+1.15*(s-.96)
    const lip=k*(1+dy*(Math.min(.15,cut)-.026)-(dy>.95?.1:0))
    const rise=dy*h*(s+.22*along-.16*across+.24*lean)+r*along*lean*.48
    return [x+a*lip+dy*h*.148*u,bottom+rise,z+b*lip+dy*h*.148*w]
   }
   return [x+a*k+dy*h*tilt*.23*u,
    bottom+dy*h*s+(u*a+w*b)*lean+(dy<0?-r*.49:0),z+b*k+dy*h*tilt*.23*w]
  })
  const ring=split?breakIce(corners,p,r,h,dy,heading):corners
  if(last.length){
   for(let j=0;j<n;j++){
    const m=(j+1)%n
    const light=.77+rand()*.38
    if(floe)g.tint(floeBeds[i-1],.44+.56*light,pressureIce)
    else g.tint(color,light,polar?kind.ice:kind.rock)
    if(split){
     const a=2*j,b=a+1,c=2*m
     g.quad(last[a],ring[a],ring[b],last[b])
     g.tint(floeBeds[i-1],1.05-.19*Math.sin(heading+3.83*j),pressureIce)
     g.quad(last[b],ring[b],ring[c],last[c])
    }else g.quad(last[j],ring[j],ring[m],last[m])
   }
  }
  last=ring
 }
 const cap:P=[x+h*tilt*.23*u,bottom+h,z+h*tilt*.23*w]
 if(floe){
  cap[1]+=h*(.24*lean+.09)
  g.tint(0xd0dce1,1,pressureIce)
 }
 for(let j=0;j<last.length;j++)g.tri(last[j],cap,last[(j+1)%last.length])
 if(h>.35)l.field.block(x,z,r*.9)
}

const iceSlab:Stack=[[-.48,1,0x296388],[.51,.92,0x559ac3],[.91,.73,0xadcddd],[1,.64,0xd7e9f4]]
const ejecta:Stack=[[-.58,1,basalt],[.71,.89,basalt],[1,.54,0x846655]]
const mesa:Stack=[[-.3,1.43,basalt],[.18,1.26,0x863b29],[.25,1.18,0xd0794e],[.37,.96,0xab5132],
 [.58,.91,0x8c4128],[.63,.93,0xe68c58],[.72,.87,0x944021],[.89,.83,rust],[.9,.93,0x5d291e],[1,.85,0xbd6d4c]]
const plates:Stack=[[-.56,1.04,basalt],[.7,1,0x654836],[.85,1.12,0x825c40],[1,1.03,0xa07d59]]

export function desert(l:Layout,wet?:(x:number,z:number)=>boolean){
 const venus=l.id==='venus',deep=l.id==='edmunds'
 const caldera=l.landmark==='olympus',canyon=l.landmark==='canyon'
 const {rand}=l
 const count=l.small?15:24
 const near={x:l.x-7,z:l.z-46}
 const bench=local(l,76,27)
 const third=local(l,125,-42)
 if(!wet?.(near.x,near.z))site(l,'scarp',venus?'Tessera slabs':caldera?'Basalt ledge':canyon?'Landslide fan':'Eroded caprock',near,8)
 if(!wet?.(bench.x,bench.z))site(l,'overlook',venus?'Basalt terrace':caldera?'Collapse terrace':canyon?'Sandstone pillar':'Wind-cut bluff',bench,13)
 const rocks=venus||caldera?plates:mesa
 for(const [i,p] of [near,bench,third,local(l,355,117),local(l,548,-138)].entries()){
  const large=i>=3
  if(wet?.(p.x,p.z))continue
  if(large&&(caldera||canyon))continue
  const size=large?3.1:i===0?.73:1
  const width=large?12:i===0?5:9
  const height=venus?9:caldera?6:canyon?i===0?4:26:i===0?7:16
  const slope=.19+rand()*.19
  for(let j=0;j<(large?7:count);j++){
   const k=j===0?1:j<5?.45+.43*rand():.044+.29*rand()
   const r=(j===0?0:width*(.53+1.3*rand()))*size
   const x=p.x+(rand()-.5)*r*1.52,z=p.z+(rand()-.5)*r*2.39
   if(wet?.(x,z))continue
   const depth=venus?(.37+rand()*.53):(.7+rand()*.36)
   outcrop(l,{x,z},width*k*size,height*k*size*depth*(deep?1.38:1),rocks,false,slope,venus?6:9)
  }
 }
 if(venus){
  // Thin, fractured plates like the weathered slabs seen by Venera.
  for(let i=0;i<(l.small?85:220);i++){
   const p=local(l,(rand()-.56)*105,(rand()-.52)*120,0)
   if(Math.hypot(p.x,p.z)<14)continue
   const r=.34+rand()**2*2.1
   outcrop(l,p,r,r*(.11+rand()*.19),plates,false,.12,5)
  }
 }
}

// The exposed, dark core lies between two offset raised lips. A gap
// through the ice blocks lets an explorer approach the edge itself.
// https://science.nasa.gov/missions/europa-clipper/europa-clipper-resources/3d-view-of-double-ridges-on-europa/
function crack(l:Layout,p:Point,angle:number,scale:number,secondary=false){
 const {rand,rock:g,height}=l
 const u=Math.cos(angle),w=Math.sin(angle)
 const europa=l.id==='europa',jets=l.id==='enceladus'
 const bands=europa?ridgeBeds:[0x86b9d1,0xc0e2f5,0xf1fcff,0x9ecde9,0x286990,0x092439,0x286990,0x91c1dc,0xdfedf4,0xbfdce9,0x619ac0]
 let last:P[]=[]
 const count=l.small?114:182
 const step=secondary?3.1:1.9
 const offset=(d:number)=>Math.sin(d*.047)*2.1+Math.sin(d*.118)*.84+Math.sin(d*.0137)*4
 for(let i=-count;i<=count;i++){
  const d=i*step
  const landBridge=smooth(Math.min(Math.abs(d+33),Math.abs(d-31)),2.8,14)
  const drift=offset(d)+rand()*.37
  const width=scale*(.78+rand()*.24+.17*Math.sin(.11*d))
  const power=scale*(.54+rand()*.39+.24*Math.cos(d*.053)+.16*Math.sin(d*.277))
  const high=secondary?1.78:1
  const phase=.65*d+.37*drift
  const row:P[]=[]
  const ys=[-.45,.49,2.1,2.44,1.85,.13,.13,1.45,2.16,1.89,.51,-.47]
  const xs=[-7,-5.27,-3.69,-2.61,-1.69,-1,1,1.41,2.5,3.8,5.17,6.6]
  for(let j=0;j<xs.length;j++){
   const t=width*xs[j]+drift
   const x=p.x+d*u-t*w,z=p.z+d*w+t*u
   const face=europa?1+.119*Math.sin(phase+j*2.41)+.082*Math.cos(i*2.8+j*4.56):1
   const y=height(x,z)+mix(-.071,j===5||j===6?.15:high*ys[j]*power*face,landBridge)
   row.push([x,y,z])
  }
  if(last.length)for(let j=0;j<bands.length;j++){
   g.tint(bands[j],.82+rand()*.38,j===5||j===4||j===6?kind.rock:europa?pressureIce:kind.ice)
   g.quad(last[j+1],row[j+1],row[j],last[j])
  }
  last=row
  const x=p.x+d*u-drift*w,z=p.z+d*w+drift*u
  if(landBridge>.36)l.field.block(x,z,Math.max(step*.62,4.36*width*landBridge))
  if(landBridge>.58&&i%2===0&&rand()>.42){
   const b=rand()>.5?row[3]:row[8]
   const r=width*(.46+rand()*1.28)
   outcrop(l,{x:b[0],z:b[2]},r,r*(1.05+rand()*1.75),iceSlab,true,.85,5)
  }
  if(jets&&(!secondary&&[0,26,-43,71].includes(i)||secondary&&i===0)){
   l.jets.push({x,y:height(x,z)+.18,z,width:secondary?1.42:.56,
    altitude:secondary?1410:i===0?114:i===26?62:212,fan:.12+rand()*.17})
  }
 }
}
export function fissures(l:Layout){
 const {rand}=l,jets=l.id==='enceladus',europa=l.id==='europa'
 const near={x:l.x-2,z:l.z-45}
 crack(l,near,-.27,jets?.91:1.17)
 site(l,'fissure',jets?'Ice vent':europa?'Double ridge':'Ice rift',near,8)
 const far=local(l,185,69)
 crack(l,far,Math.atan2(far.z-l.z,far.x-l.x)+Math.PI*.5,2.4,true)
 site(l,'fault',jets?'Fracture fan':europa?'Salt band':'Fault scarp',far,14)
 const chaos=local(l,-13,77)
 site(l,'chaos',europa?'Chaos terrain':'Ice rafts',chaos,14)
 for(let i=0;i<(l.small?93:171);i++){
  const a=rand()*TAU,d=rand()**1.25*53
  const p={x:chaos.x+d*Math.cos(a),z:chaos.z+d*Math.sin(a)}
  const r=.42+rand()**2*6.8
  outcrop(l,p,r,r*(.35+1.81*rand()),iceSlab,true,.78,5)
 }
 if(jets&&l.latitude<-.92){
  // South-polar curtain seen by Cassini. The high field is separate
  // from the illustrative, explorable fracture at the landing site.
  for(let i=0;i<5;i++){
   const {x,z}=local(l,1550+rand()*240,-850+i*490)
   l.jets.push({x,z,y:l.height(x,z),width:23,altitude:7200+rand()*2100,fan:.19})
  }
 }
}

// Follow a local downhill gradient, testing alternate bends around an
// obstacle. Stop when a depression pools the lava, never cross the pad.
function stream(l:Layout,start:Point,heading:number,speed:number,width:number){
 const {height,rand,rock:g}=l
 const banks=l.landmark==='volcano'?[-.41,.29,.269,.268,.31,-.42]:[-.41,.33,.15,.15,.39,-.41]
 let x=start.x,z=start.z,angle=heading,prior:P[]=[]
 for(let i=0;i<96;i++){
  const d=i*speed,h=height(x,z)
  let best=Infinity,turn=0
  for(let j=-5;j<=5;j++){
   const a=angle+j*.24
   const t=height(x+speed*Math.cos(a),z+speed*Math.sin(a))
   const score=t+.043*j*j+.13*rand()
   if(score<best){best=score;turn=a}
  }
  if(i>9&&best>h+.29)break
  angle=mix(angle,turn,.65)
  const u=Math.cos(angle),w=Math.sin(angle)
  const r=width*(1-.48*i/96)*(.8+.46*rand())
  const row:P[]=[]
  for(const [j,t] of [-1.62,-1.09,-.78,.74,1.16,1.56].entries()){
   const a=x-t*r*w,b=z+t*r*u
   const y=height(a,b)+banks[j]*r
   row.push([a,y,b])
  }
  if(i){
   for(let j=0;j<5;j++){
    g.tint(0x302722,.75+rand()*.28,j===2?kind.lava:kind.volcanic)
     .quad(prior[j],prior[j+1],row[j+1],row[j],1,d,d-speed)
   }
  }
  l.field.block(x,z,r*1.31)
  prior=row
  x+=speed*u;z+=speed*w
  if(Math.hypot(x,z)<21)break
 }
}
export function volcanoes(l:Layout){
 const {rand,rock:g,height}=l
 const etna=l.landmark==='volcano'
 const near={x:l.x-3,z:l.z-29}
 const volcano=local(l,96,39)
 for(const [i,p] of [near,volcano,etna?local(l,212,-128):local(l,532,-184)].entries()){
  const {x,z}=p
  const r=i===0?5.3:i===1?14:etna?54:93
  const h=r*(i===0?.81:.61)
  const y=height(x,z)
  let prev:P[]=[]
  const rows=[[-.6,2.27,0x8b6636],[.08,1.96,0xab7743],[.17,1.46,0x693f24],[.24,1.15,0x4d3023],
   [.37,.87,0x382a23],[.63,.69,0x372521],[.83,.51,0x403126],
   [1,.44,0x351e16],[.73,.27,0xd63806],[.72,.001,0xdb4809]]
  const n=39
  const chisel=Array.from({length:n},(_,k)=>.86+rand()*.21+.10*Math.sin(k*.39))
  for(const [j,[dy,scale,color]] of rows.entries()){
   const ring:P[]=[]
   for(let k=0;k<n;k++){
    const a=TAU*k/n,t=r*scale*chisel[k]*(.94+rand()*.12)
    const b=x+t*Math.cos(a),c=z+t*Math.sin(a)
    const py=mix(y,height(b,c),smooth(scale,.4,1.3))+dy*h*chisel[k]
    ring.push([b,py,c])
   }
   if(prev.length)g.tint(etna&&j<8?j<=2?0x4d3e37:0x312c29:color,1,j>=8?kind.ember:kind.volcanic).join(prev,ring)
   prev=ring
  }
  l.field.block(x,z,r*1.14)
  l.jets.push({x,z,y:y+h*.83,width:r*.21,altitude:i===0?9:i===1?42:etna?122:265,fan:i===0?.62:.44})
  if(i<2){
   const direction=Math.atan2(near.z-z,near.x-x)
   stream(l,{x:x+r*.67*Math.cos(direction),z:z+r*.67*Math.sin(direction)},direction,1.09,r*.42)
   stream(l,{x:x-r*.66,z},Math.PI,1.15,r*.33)
   site(l,i?'caldera':'vent',i?etna?'Cinder cone':'Basalt caldera':'Lava fountain',p,r*1.68)
  }
 }
}

export function moraine(l:Layout){
 const {rand}=l
 const field=local(l,98,41)
 site(l,'moraine','Granite moraine',field,9)
 const beds:Stack=[[-.54,1,0x444348],[.58,.91,0x77797c],[.85,.78,0x99918c],[1,.65,0xeceef1]]
 for(let i=0;i<(l.small?68:128);i++){
  const d=rand()**1.25*104,a=rand()*TAU
  const p={x:field.x+d*Math.cos(a),z:field.z+d*Math.sin(a)}
  const r=.29+rand()**1.94*4.86
  if(Math.hypot(p.x,p.z)>23)outcrop(l,p,r,r*(.51+rand()*.84),beds,false,.74,6)
 }
 const ice={x:l.x-9,z:l.z-52}
 site(l,'serac','Glacier seracs',ice,12)
 for(let j=0;j<39;j++){
  const dx=rand()*122-89,depth=rand()*19
  const p={x:ice.x+dx,z:ice.z-depth-dx*.27}
  const r=1.42+rand()*3.25
  outcrop(l,p,r,r*(.69+rand()*.9)+depth*.36,iceSlab,true,.52,6)
 }
}

// On steep generated terrain choose exposed, dry shelves near the
// landing pad. Fractured ice and sedimentary rock follow the slope.
export function shelves(l:Layout,icy:boolean,wet?:(x:number,z:number)=>boolean){
 const {rand,height}=l
 const origin=height(l.x,l.z)
 const select=(near:boolean)=>{
  let best=-Infinity,point:Point|undefined
  for(const d of near?[24,33,45,57]:[108,136,157])for(let i=-4;i<=4;i++){
   const bearing=near?1.67+i*.13:.24+i*.16
   const p=local(l,d,0,bearing)
   if(wet?.(p.x,p.z)||Math.hypot(p.x,p.z)<19)continue
   const h=height(p.x,p.z)
   const score=-Math.abs((h-origin)/d-.084)-Math.abs(i)*.055
   if(score>best){best=score;point=p}
  }
  return point
 }
 const blocks:Stack=icy?[[-.39,1,0x386887],[.46,.94,0x79a9c2],[.86,.64,0xb5d0df],[1,.32,0xe8f1f5]]:
  [[-.6,1.14,0x483e3b],[.29,.89,0x6a6561],[.37,.91,0xafa08b],[.39,.87,0x63544d],
   [.62,1.01,0x837464],[.83,.96,0x82796a],[.87,.98,0xb9a68c],[1,.94,0x72695e]]
 for(const near of [true,false]){
  const centre=select(near)
  if(!centre)continue
  if(icy)site(l,near?'serac':'chaos',near?'Ice pinnacles':'Broken ice field',centre,near?10:17)
  else site(l,near?'strata':'shelf',near?'Sedimentary beds':'Stone terrace',centre,near?10:17)
  const count=near?48:79
  for(let i=0;i<(l.small?Math.ceil(count*.67):count);i++){
   const slope=near?-.29:.51
   const crest=near&&i<3
   const dx=crest?[0,-4.1,3.54][i]:i?(rand()-.5)*(near?43:91):0
   const dz=crest?[0,-1.2,-2.36][i]:slope*dx+(i?(rand()-.46)*(near?14:38):0)
   const p={x:centre.x+dx,z:centre.z+dz}
   if(wet?.(p.x,p.z)||Math.hypot(p.x-l.x,p.z-l.z)<21||Math.hypot(p.x,p.z)<19)continue
   const r=(near?3.5:6.7)*(crest?[1,.86,.75][i]:i?.1+.96*rand()**1.5:1)
   const h=r*(crest?[2.48,1.92,3.94][i]:i?.69+rand()*1.74:2.31)
   outcrop(l,p,icy?r:r*1.33,icy?h:h*.54,blocks,icy,icy?.76:.17,6)
  }
 }
}

export function records(l:Layout){
 const {rand,field}=l
 const wet=l.id==='titan'
 const cold=['triton','pluto','ganymede','callisto','rhea','tethys','dione','miranda','charon'].includes(l.id)
 const small=l.radius<1000
 const width=Math.min(82,l.radius*.32)
 const center=local(l,width*.64,-width*.30,1.14)
 const scale=small?clamp(l.radius*.008,.39,1.3):1
 const count=l.small?24:48
 for(let j=0;j<count;j++){
  const a=rand()*TAU,d=rand()*width*.14
  const p={x:center.x+Math.cos(a)*d,z:center.z+Math.sin(a)*d}
  const r=(.25+rand()**3*3.48)*scale
  if(Math.hypot(p.x,p.z)<12||wet&&l.height(p.x,p.z)<.43)continue
  outcrop(l,p,r,r*(.63+rand()*1.41),cold?iceSlab:wet?plates:ejecta,cold,.55,6)
 }
 if(!wet||l.height(center.x,center.z)>.44)
  site(l,'outcrop',cold?'Frost scarp':wet?'Channel bank':'Breccia field',center,Math.min(11,10*scale))
 if(wet){
  // Prefer a real, reachable shoreline to an arbitrary sample location.
  let found=false
  for(let r=23;!found&&r<211;r+=7){
   for(let i=0;i<28;i++){
    const p=local(l,r,0,i*TAU/28)
    if(l.height(p.x,p.z)<.06){
     site(l,'lake','Methane shore',p,9)
     found=true;break
    }
   }
  }
 }
 if(small&&field.sites.length===0)site(l,'rock','Impact blocks',center,3)
}
