import {padX} from './districts'
import type {ImperiumWorld} from './worlds'
import {signature,approachHeading} from './orbits'
import {clamp,mix,smooth,TAU} from '../sim/math'

const memory=new WeakMap<ImperiumWorld,{cx:number,cz:number,h:number,s:number,c:number}>()
export function terrainKey(world:ImperiumWorld){
 let key=memory.get(world)
 if(!key){
  const h=approachHeading(world)
  key={cx:signature(world.id+'rock')*84128,cz:signature(world.id+'strata')*57528,h:signature(world.id+'tilt')*TAU,s:Math.sin(h),c:Math.cos(h)}
  memory.set(world,key)
 }
 return key
}
function random(x:number,z:number){
 let a=Math.imul(x,0x68e31da4)^Math.imul(z,0xb5297a4d)
 a=Math.imul(a^(a>>>13),0x1b56c4e9)
 return ((a^(a>>>15))>>>0)/4294967296
}
export function reliefNoise(x:number,z:number){
 const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j
 const s=u*u*(3-2*u),t=v*v*(3-2*v)
 return mix(mix(random(i,j),random(i+1,j),s),mix(random(i,j+1),random(i+1,j+1),s),t)
}
const ridge=(x:number)=>1-Math.abs(x*2-1)
const step=(x:number,t:number)=>smooth(x,t-.04,t+.04)
export function seaWorld(w:ImperiumWorld){return w.biome==='ocean'||w.id==='caladan'}
export const padRadius=110
export const riverZ=(x:number)=>-450+51*Math.sin(.0029*x)+18*Math.sin(.0053*x+.94)
// Metres over the reference ellipsoid. The equatorial pad has a dedicated
// physical top and a recessed foundation so coplanar faces never compete.
export function groundHeight(x:number,z:number,w:ImperiumWorld){
 const sideX=padX(w.id,x)
 const d=Math.hypot(sideX,z)
 if(w.gasGiant)return -126-Math.min(500,Math.max(0,d-1800)*.18)
 if(d<220&&w.id!=='enfeil')return -1.3
 const key=terrainKey(w),u=x+key.cx,v=z+key.cz
 const n=(scale:number)=>reliefNoise(u/scale,v/scale)
 const broad=n(4330),fold=n(1414),n2=n(663),n3=n(262),n4=n(83),fine=n(26)
 const weather=n3*.62+n4*.27+fine*.11
 // Leave the flight path and the plaza clear while letting the near
 // landscape rise around it. Distinct shores and ranges are geographic.
 const distant=smooth(d,1380,3620)
 const side=1-.86*smooth(z,0,940)*(1-smooth(z,4050,7570))*(1-smooth(Math.abs(sideX),270,990))
 const near=smooth(d,220,950)
 const ring=smooth(d,850,2250)
 const micro=.86*weather+.14*fine
 if(w.id==='enfeil'){
  // A low basalt beach, exposed to swell on both sides. The shore's
  // angular position varies with the two scales of roughness.
  const dune=.28+.73*fold+.39*n3+.43*weather+.21*Math.cos(.091*x+.05*z+n3)
  const waves=107*(n2-.36)+54*weather+123*(fold-.49)
  const rim=(Math.sqrt(Math.hypot((x/778)**2,((z+125)/642)**2))-1)*697-waves
  return mix(-1.3,dune,smooth(d,110,183)*(1-smooth(rim,0,165)))
 }
 if(w.id==='wallach'){
  // Low volcanic terraces across an exposed geothermal plain. The
  // domes sit above the horizon from both ground level and final.
  const drift=(fold*.37+n3*.18+n2*.4+micro*.05)**2
  const bench=smooth(broad*.43+fold*.26+n2*.28+n3*.03,.51,.73)
  const crust=ridge(n2)*.48+ridge(n3)*.29+n4*.15+micro*.08
  return -1.3+near*(4.4*weather+2.6*fine)+ring*side*(drift*26+distant*(22*fold+drift*33+189*bench*crust))
 }
 if(w.id==='arvon'||w.id==='krelln'){
  const radial=Math.hypot(x+78,z+930)
  // Regolith and breccia rest on the same relief sampled by the radar.
  const rubble=4.2*n3+5.1*n4+1.63*fine
  const rim=2.7*ridge(n3)**3+5.1*ridge(n2)**6
  const ejecta=(.19+.57*fold+.24*n2)
  const upland=side*(78*ring*ejecta+14*ring*rim+559*distant*ejecta**2)
  if(w.id==='arvon'){
   const bowl=radial/470+.056*(n3-.57)+.048*(n4-.5)
   const crown=(88+42*weather)*(1-smooth(Math.abs(bowl-1),.012,.219))
   const splinter=7*Math.cos(Math.atan2(z+930,x+78)*23+.31*n4)*(1-smooth(Math.abs(bowl-1),.056,.432))
   const basin=crown+splinter-(95+25*weather)*(1-smooth(bowl,.37,.998))
   return -1.3+near*rubble+smooth(-z,345,456)*basin+smooth(radial,626,1039)*upland
  }
  // Five eroded cuts fan out beyond the Eclipse Sight plateau.
  const fan=Math.atan2(x,-z+1)*3.94+2.5+.162*(n2-.5)+.086*weather
  const cuts=1-smooth(Math.abs(fan-Math.floor(fan)-.5),.05,.211)
  const fingers=smooth(-z,1040,1510)*(1-smooth(Math.abs(fan-2.5),2.33,2.54))
  return -1.3+near*rubble*.56+smooth(d,1080,1710)*upland+fingers*(104+81*micro-(215+71*ejecta)*cuts)
 }
 if(w.id==='poritrin'){
  // Keep the delta as a reach of level, navigable water with the
  // same datum for every boat. The banks meet it on a shallow slope.
  const bank=smooth(Math.abs(z-riverZ(x)),92,143)
  const bend=4.2+1.64*near+2.6*micro
  const shoulder=smooth(Math.abs(z-riverZ(x)),147,320)
  const ridges=smooth(broad*.4+fold*.36+n2*.24,.44,.74)
  return -1.3+bank*(bend*smooth(d,220,325)+shoulder*ring*(13*fold+14*n3+distant*562*ridges*(.58+.42*ridge(n2))))
 }
 if(w.id==='lankiveil'){
  const strait=105*Math.sin(z*.0017+fold)+98*n3
  const edge=smooth(Math.abs(x-strait),624,1710)
  const pack=7*micro+11*ridge(n2)**2+15*ridge(n3)**7
  const glen=.18+.49*ridge(fold)+.24*ridge(n2)+.09*ridge(n3)
  const cirque=smooth(broad*.62+fold*.34+n3*.04,.32,.72)
  return -1.3+near*pack*.18+ring*(pack*.62+edge*side*(204*glen+123*weather+distant*1454*cirque*glen))
 }
 if(seaWorld(w)){
  const shore=smooth(-z,295,1150)
  const cliff=shore*(.35+.65*step(fold+.12*micro,.40))
  const island=smooth(d,1120,2250)*smooth(broad*.43+fold*.39+n2*.13+micro*.05,.59,.65)
  let coast=clamp(cliff+island*(1-shore))
  if(w.id==='ginaz'||w.id==='buzzell'){
   // Leave the roadstead open around the reef. Discrete stacks and
   // carved breakwaters provide the near shoreline in these two ports.
   const islet=step(broad*.38+fold*.27+n2*.26+n3*.09,.58)
   coast=islet*smooth(d,1120,2200)
  }
  const mountains=ridge(broad)*.404+ridge(n2)*.327+ridge(n3)*.155+ridge(n4)*.078+fine*.036
  return -1.3+coast*side*(near*8+ring*41+distant*(78+965*mountains**2+183*fold))+coast*micro*7
 }
 if(w.biome==='desert'){
  // A fast slip face and a long windward face. Cross-bedding and a
  // second dune wavelength break the repetitive sine-like skyline.
  const wind=(x*.44+z*.87+325*fold+180*n2+45*n3)/407
  const p=wind-Math.floor(wind)
  const dune=p<.76?smooth(p,0,.76):1-smooth(p,.76,1)
  const small=.5+.5*Math.sin(.049*z+.017*x+5*n3+2*n4)
  const sand=(35+71*fold)*dune+24*small**1.65*(1-dune)+12*n4+1.6*fine
  const uplift=.52*broad+.26*fold+.17*n2+.04*n3+.01*fine
  const ridgeWall=step(uplift,.55)*240+step(uplift,.624)*354+step(uplift,.69)*245
  const mesa=ridgeWall*(.56+.42*n2+.25*weather)+87*ridge(n2)**2
  const dunes=near*(sand*.095+.46*fine)+ring*side*sand*.42+distant*side*(mesa+sand*.76)
  if(w.id!=='arrakis')return -1.3+dunes
  const road=smooth(Math.abs(z),60,830)
  const cut=1-smooth(Math.abs(x),6850,7600)
  const shoulder=mix(1,.08+.92*road,cut)
  if(x<-3265){
   // Cut the palace precinct into a shallow basin. This is the one
   // deliberate expanse of open water on the regional desert map.
   const bank=Math.max(Math.abs(sideX)-1358,Math.abs(z+957)-850)
   return -1.3+mix(sand*near*.013,dunes*shoulder,smooth(bank,0,380))
  }
  return -1.3+dunes*shoulder
 }
 const spire=ridge(broad*.36+fold*.46+n2*.12+n3*.06)
 const talus=ridge(n2)*.67+ridge(n3)*.22+ridge(n4)*.11
 const high=spire*spire*(.42+.58*talus)
 const cliffs=step(.51*fold+.33*broad+.12*n2+.04*n3,.49)
 const teeth=.42*high+.32*broad+.16*n2+.1*micro
 let relief=890*teeth**2+350*high+118*cliffs
 if(w.id==='ix'||w.biome==='ice'){
  const cirque=smooth(broad*.41+fold*.38+n2*.16+micro*.05,.38,.72)
  const moraine=ridge(n3)*.18+ridge(n4)*.086+fine*.033
  relief=1280*teeth**2+626*high+192*cliffs+111*ridge(fold)+(112+cirque*637)*moraine
 }
 if(w.id==='giedi'||w.biome==='industrial'&&w.id!=='ix')relief=452*teeth**2+141*high+85*cliffs
 if(w.biome==='volcanic'){
  const cone=smooth(Math.hypot(x+2900,z+5520),4510,97)
  relief+=1450*cone-492*smooth(cone,.86,1)
 }
 if(w.biome==='garden')relief*=.54
 if(w.id==='rossak'){
  const basalt=smooth(n2*.44+fold*.29+micro*.27,.49,.665)
  relief=.82*relief+basalt*(243+330*ridge(fold)+190*weather)
 }
 if(w.id==='chapterhouse'){
  const phase=(z*.71+x*.59+445*fold+127*n2+65*micro)/481
  const lip=phase-Math.floor(phase)
  const dune=lip<.68?smooth(lip,0,.68):1-smooth(lip,.68,1)
  const retreat=smooth(x+243*n3+510*fold,720,1990)
  relief=mix(relief,24+124*dune+76*ridge(n2)+33*weather,retreat)
 }
 if(w.biome==='storm')relief*=.68
 return -1.3+near*(1.9+5.8*n3+3.1*n4+fine+1.4*fold)+side*(ring*(10*talus+21*fold)+distant*relief)
}
// Coordinates in the game's left-handed longitude basis (x, pole, east).
// The arrival corridor is a gnomonic chart about the zero meridian.
export function imperialHeight(x:number,y:number,z:number,w:ImperiumWorld){
 const r=w.radiusKm*1000
 if(x>r*.999){
  const {s,c}=terrainKey(w)
  const east=(y*s+z*c)*r/x,back=(z*s-y*c)*r/x
  if(padX(w.id,east)**2+back*back<=padRadius*padRadius)return 0
  return groundHeight(east,back,w)
 }
 // Away from the port a longitude-independent spherical model keeps
 // the radar continuous across the date line and never spawns a second pad.
 const k=terrainKey(w)
 const n=reliefNoise((x+y*.52+k.cx)/4230,(z-y*.37+k.cz)/4230)
 const small=reliefNoise((x+z*.76+k.cx)/267,(y+x*.46+k.cz)/267)
 const land=seaWorld(w)?smooth(n,.55,.72):1
 const distant=land*(44+810*n**2+38*small)
 if(x<r*.997)return distant
 const east=(y*k.s+z*k.c)*r/x,back=(z*k.s-y*k.c)*r/x
 return mix(distant,groundHeight(east,back,w),smooth(x/r,.997,.999))
}
