import * as T from 'three'
import {clamp,mix,smooth,TAU} from '../../sim/math'

// Coordinates in body radii. Walk the meridian from the bottom of the
// throat, out over the lip and back to the tail. Each row joins the next
// without floating plates, including the roots of the filter combs.
export const wormLength=12.48
export type Detail='near'|'medium'|'far'
export function wormRings(seed:number,detail:Detail){
 const far=detail==='far',close=detail==='near'
 const sectors=10,slices=sectors*(close?18:far?5:10)
 const phase=(seed*.754877666%1)*TAU
 const tone=new T.Color(),light=new T.Color()
 const skin:number[]=[],uv:number[]=[],colors:number[]=[],seams:number[]=[]
 const shell:number[]=[],muscle:number[]=[],comb:number[]=[],depth:number[]=[]
 const {sin,cos}=Math
 const tint=(a:number,b=a,k=0,power=1)=>tone.setHex(a).lerp(light.setHex(b),clamp(k)).multiplyScalar(power)
 // In addition to the open section, store a second contracted section
 // with the oral musculature gathered into a low transverse slit.
 function point(z:number,r:number,theta:number,closed:number,flatten:number,u:number,v:number,flex=0){
  const c=cos(theta),s=sin(theta)
  skin.push(z,r*c,r*s,closed*c,closed*s*flatten,flex)
  uv.push(u,v)
  colors.push(tone.r,tone.g,tone.b)
  return colors.length/3-1
 }
 function cap(z:number){
  tone.setHex(0x0b0706)
  return point(z,0,0,0,1,0,0)
 }
 const quad=(indices:number[],a:number,b:number,c:number,d:number)=>{
  indices.push(a,b,d,b,c,d)
 }
 const sample=(id:number)=>skin[6*id]
 // Grow each blade from a missing quad in the throat lining. A curved
 // rib runs out to a weathered tip. Stagger the blades of successive
 // rows so the combs interleave in a frontal view.
 function blade(a:number,b:number,c:number,d:number,j:number,row:number){
  const hash=sin(52.81*j+phase+35*row)*43758.5453
  const variation=hash-Math.floor(hash)
  const angle=(j+.5)*TAU/slices
  const rake=.128+.06*variation+.032*sin(19*angle+row*2.7)
  const tip=.642+.043*variation+.007*sin(5*angle+.3*row)
  const depth=sample(a)*.5+sample(d)*.5
  const drift=((variation-.5)*3.2+1.25*sin(8*angle+row*.7))/slices
  const wash=(1.03-.095*row)*(.86+.32*variation)
  const corners=[a,b,c,d]
  let base=corners
  for(const t of close?[.22,.72]:far?[]:[.43]){
   const next:number[]=[]
   for(let k=0;k<4;k++){
    const root=corners[k],i=root*6
    const right=k===1||k===2
    const theta=angle+(right?1:-1)*Math.PI/slices*(1-t*.81)+drift*t
    const radial=Math.hypot(skin[i+1],skin[i+2])
    const z=mix(sample(root),depth,t*.68)-rake*t*t
    const radius=mix(radial,tip,t**.77)
    tint(0x82492a,0xffedc3,t+.1,wash*(right?.84:1))
    next.push(point(z,radius,theta,.236-.18*t,.36,
     6*(j+Number(right))/slices,2.1-.85*z,t))
   }
   for(let k=0;k<4;k++)quad(comb,base[k],base[(k+1)%4],next[(k+1)%4],next[k])
   base=next
  }
  tint(0xf4deaf,0xfff0cc,variation,wash)
  const end=point(depth-rake,tip,angle+drift,.048,.36,6*(j+.5)/slices,2.1-.85*(depth-rake),1)
  for(let k=0;k<4;k++)comb.push(base[k],base[(k+1)%4],end)
 }
 let prev=cap(3.04),lining=depth
 function ring(emit:(theta:number,j:number,u:number)=>void,teeth=-1){
  const indices=lining
  const first=colors.length/3
  for(let j=0;j<=slices;j++)emit(j===slices?0:TAU*j/slices,j===slices?0:j,6*j/slices)
  seams.push(first,first+slices)
  for(let j=0;j<slices;j++){
   const a=prev+j,b=a+1,c=first+j+1,d=c-1
   if(first===1)indices.push(prev,c,d)
   else if(teeth>=0&&j%2===teeth%2)blade(a,b,c,d,j,teeth)
   else quad(indices,a,b,c,d)
  }
  prev=first
 }
 // The gullet narrows well *behind* the lips. Keep the first 0.8
 // diameters unobstructed when flared, including the tips of the combs.
 function throat(z:number,r:number,pigment:number,teeth=-1){
  ring((a,j,u)=>{
   const t=a+phase
   const fold=.5+.5*cos(16*a+.82*sin(5*t)+1.2*z)
   const rib=.5+.5*cos(4*t+.25*sin(7*a))
   const swell=.014*sin(3*t-.5*z)+.011*sin(7*t+2*z)
   const x=z+.024*cos(5*t+.6*z)+.011*cos(14*t-.4*z)
   const deep=smooth(z,1.66,2.7)
   const radial=r*(.983+swell+.023*fold+.012*rib+deep*(.08*sin(4*t+6*z)+.045*cos(9*a+3*z)))
   const shut=r*(.315+.022*sin(5*t))*(1+.37*smooth(z,1.56,2.8))
   tint(pigment,0x270e09,.33*fold,(.58+.42*fold)*(.82+.18*rib)*(1-deep*.995))
   point(x,radial,a,shut,.36,u,2.1-.85*z)
  },teeth)
 }
 throat(2.94,.13,0x090504)
 throat(2.72,.35,0x130906)
 for(let i=0;i<5;i++){
  if(i===2)lining=muscle
  const z=2.54-.203*i,r=.436+.061*i
  throat(z,r,0x1b0d08)
  if(!far)throat(z-.07,r+.065,0x4c2014)
  throat(z-.13,r-.03,0x35150f)
 }
 const rows=far?3:close?5:4
 for(let k=rows-1;k>=0;k--){
  const z=.134+k*1.202/(rows-1)
  if(!far)throat(z+.218,.761,0x24110c)
  throat(z+.14,.777,0x6f311f)
  if(close)throat(z+.081,.777,0x421f12)
  throat(z+.038,.781,0x895335)
  throat(z,.774,0x69381d,k)
  if(!far)throat(z-.031,.767,0x45201a)
 }
 throat(.048,.773,0x452619)
 lining=shell

 // Broad lobes around a puckering oral rim, then a collar of dark
 // pressure-sensitive pits protected beneath a raised chitin brow.
 function crown(z:number,r:number,closed:number,flatten:number,dye:number,relief:number,pit=0){
  ring((a,j,u)=>{
   const t=a+phase
   const arch=.5+.5*cos(5*a+.39*sin(3*t))
   const lobe=.5+.5*cos(10*a+.85*sin(5*t)+.64*cos(3*a+phase))
   const groove=.5+.5*cos(30*a+.48*sin(6*t))
   const facet=smooth(lobe,.32,.76)*(.5+.5*arch)
   const brow=relief*(lobe-.45)+.02*(arch-.45)+.014*(groove-.5)+.011*sin(3*t+.13*z)
   const waviness=.02*cos(5*t+.6*z)+.01*cos(14*t-.4*z)
   const ahead=.06*arch*smooth(z,.04,.16)*smooth(z,.9,.42)
   const x=z+waviness-ahead
   tint(dye,0x221b17,pit*facet,(.84+.19*groove+.17*arch)*(.68+.33*lobe))
   const gather=(1-flatten)*.038*cos(14*a+.58*sin(5*t))
   point(x,r+brow-.037*pit*facet,a,closed+brow+gather-.037*pit*facet,flatten,u,2.1+z*.91)
  })
 }
 crown(.013,.789,.232,.39,0x734634,.021)
 crown(-.008,.817,.264,.42,0xad805e,.03)
 crown(.027,.851,.311,.51,0x896445,.035)
 crown(.095,.874,.402,.63,0x513627,.054)
 if(!far)crown(.129,.886,.462,.72,0x9d7253,.04)
 crown(.182,.909,.576,.8,0xcba078,.082)
 crown(.232,.922,.687,.89,0xb78256,.096)
 crown(.29,.918,.759,.95,0x593a29,.036)
 crown(.337,.947,.822,.97,0xe1b386,.048)
 if(!far)crown(.38,.962,.875,.98,0xbb8352,.036,.48)
 crown(.438,.961,.917,1,0x8e694e,.049,1)
 if(!far)crown(.489,.981,.956,1,0xc69566,.048,.73)
 crown(.523,1,.98,1,0xd6ac7d,.046)
 crown(.58,.991,.985,1,0x9e7957,.032)
 crown(.618,.903,.903,1,0x493227,.035)
 if(!far)crown(.641,.928,.928,1,0x8a5c43,.037)
 crown(.688,.977,.977,1,0xc99d71,.058)
 crown(.73,.982,.982,1,0x94684c,.061)
 crown(.779,.927,.927,1,0x5e3b2b,.019)

 // Corrugated scutes have a blunt leading ramp, channels from abrasion,
 // a pale winnowed lip and a recessed, darker flexible joint. The ridges
 // travel around the circumference but never cross the next annulus.
 const profile=[
  [0,.877,0x443329],[.079,.898,0x786052],[.206,.967,0xad9273],
  [.285,.988,0x998267],[.591,.976,0x826b59],[.782,.97,0x68544a],
  [.846,.995,0xb1997c],[.917,.961,0x917561]
 ]
 const layers=close?[0,2,3,4,5,6]:far?[0,3,6]:[0,2,3,5,6]
 const count=34
 for(let i=0;i<count;i++){
  const s=i+.35*sin(i*.78)
  for(const index of layers){
   const [q,r,dye]=profile[index],k=i+q
   const z=.833+k*(wormLength-1.026)/count
   const tail=1-.19*smooth(z,4.2,10.8)-.66*smooth(z,10.76,wormLength)
   const size=tail*(.978+.017*sin(z*1.44+phase)+.014*sin(z*3.1))
   const rotation=.11*sin(k*.51+phase)+.041*cos(k*.73)
   ring((a,j,u)=>{
    const theta=a+rotation,t=theta+phase
    const panel=.5-.5*cos(sectors*a)
    const flutes=.5+.5*cos(3*sectors*a+.6*sin(8*t))
    const lip=smooth(q,.05,.22)*smooth(q,1,.85)
    const high=.051*smooth(panel,.03,.34)+.014*panel+.019*flutes
    const crease=1-smooth(panel,0,.35)
    const ridge=.022*sin(4*t-.34*k)+.009*sin(3*t+.47*k)+.011*sin(7*a+3.1*s)
    const strake=.5+.5*cos(3*t+.34*z+.5*sin(.7*z))
    const wear=.5+.5*sin(6*t+.73*s+.84*cos(2*t-.25*k))
    const radial=size*(r+ridge+(high-.063)*lip-.026*wear)
    const offset=.047*sin(5*t+.4*z)+.05*sin(2*t-.86*z)+.071*panel+.019*sin(21*t+.79*s)
    const age=.78+.36*wear+.12*cos(28*t+4.1*s)
    const wash=.26*strake**4+.051*flutes
    tint(dye,0xecc295,wash,age*(.93+.14*strake)*(.91+.14*flutes)*(1-.63*lip*crease))
    point(z+offset*smooth(z,.824,1.19),radial,theta,radial,1,u,2.1+.91*z)
   })
  }
 }
 const tip=cap(wormLength)
 for(let j=0;j<slices;j++)shell.push(prev+j,prev+j+1,tip)

 const geometry=new T.BufferGeometry(),indices:number[]=[]
 for(const [id,index] of [shell,muscle,comb,depth].entries()){
  geometry.addGroup(indices.length,index.length,id)
  for(const i of index)indices.push(i)
 }
 const dynamic=()=>new T.BufferAttribute(new Float32Array(colors.length),3).setUsage(T.DynamicDrawUsage)
 geometry.setAttribute('position',dynamic())
 geometry.setAttribute('normal',dynamic())
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geometry.setIndex(indices)
 geometry.boundingSphere=new T.Sphere()
 geometry.boundingBox=new T.Box3()
 return {geometry,skin:new Float32Array(skin),seams:new Uint16Array(seams)}
}
