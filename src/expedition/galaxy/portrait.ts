import {clamp,smooth} from '../../sim/math'
import {shorelineFor} from '../../sim/climates'
import {climateModel} from './install'
import {GalaxyBody,isStar,systemAt,bodyAt} from './model'
import {GalaxyId,galaxyAddress} from './ids'
import {stream} from './spatial'

const textures=new Map<string,string>()
const random=stream(1887,11)
const lattice=Float32Array.from({length:65536},()=>random())
function sample(x:number,y:number){
 const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
 const u=a*a*(3-2*a),v=b*b*(3-2*b)
 const p=i&255,q=(i+1)&255,r=(j&255)<<8,s=((j+1)&255)<<8
 return ((1-u)*lattice[r+p]+u*lattice[r+q])*(1-v)+((1-u)*lattice[s+p]+u*lattice[s+q])*v
}
function field(x:number,y:number){
 let scale=.51,f=0
 for(let k=0;k<6;k++){
  f+=scale*sample(x,y)
  const p=1.69*x-1.23*y
  y=1.23*x+1.69*y;x=p;scale*=.505
 }
 return f
}
const base=(color:string)=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))

// A lit, body-fixed preview for the flight HUD, atlas and map. Temperate
// worlds sample the exact same shoreline field used by landing contact.
export function portrait(b:GalaxyBody,size=92){
 const key=b.id+'-'+size,hit=textures.get(key)
 if(hit)return hit
 const c=document.createElement('canvas')
 c.width=size;c.height=size
 const ctx=c.getContext('2d')!,image=ctx.createImageData(size,size),data=image.data
 const star=isStar(b),air=!star&&b.air,giant=!star&&b.giant
 const model=air?climateModel(b):undefined
 const [cr,cg,cb]=base(b.color)
 const n=star?b.temperature*.0131:b.cover*201
 const phi=model?Math.atan2(model.sunZ,model.sunX):n
 const cos=Math.cos(phi),sin=Math.sin(phi)
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const x=(i+.5)*2/size-1,y=1-(j+.5)*2/size,d=1-x*x-y*y
  if(d<=0)continue
  const z=Math.sqrt(d),u=cos*z-sin*x,w=cos*x+sin*z
  const f=field(n+u*5.7+w*3.1,y*6.2+z*2.7),g=field(x*23.4+n+f*3.5,y*29.4+u*8.9)
  const grain=sample(x*162+n,y*162)*.24+g*.76
  const sun=.73*z-.49*x+.46*y
  const light=.058+.97*Math.pow(clamp(sun+.045),.61)
  let r=0,a=0,l=0,k=.54+.95*f+.54*(grain-.49)
  if(star){
   k=(.62+.54*Math.sqrt(z))*(.76+.58*grain+.51*(g-.4))
   const spot=smooth(g,.25,.102)*.55
   r=cr*(k-spot);a=cg*(k-.19-spot);l=cb*(k-.15-spot)
  }else if(giant){
   const lat=y+.072*x+.028*Math.sin(13*y+f*6)*g
   const c=field(lat*9+n+f,x*.8)+.3*Math.cos(lat*38+3*g)+.14*Math.sin(lat*211+g*7)
   k=(.44+.56*c+.28*g+.17*grain)*light
   const mist=75*smooth(c,.52,.97)*light
   r=cr*k+mist;a=cg*k+mist;l=cb*k+mist
  }else if(air){
   const coast=shorelineFor(model!,u,y,w)
   const shelf=smooth(coast,-.09,.005),land=smooth(coast,-.001,.005)
   const ice=smooth(model!.ice-.74*(u*model!.sunX+w*model!.sunZ)-.26*(1-Math.abs(y))+.2*(f-.5),-.06,.032)
   const dry=smooth(model!.sea,.56,.27)
   const spec=Math.pow(clamp(.91*z-.31*x+.23*y),70)*168
   const cloud=smooth(field(x*6+n+Math.sin(y*12)*.38,y*8+f*3)*.65+grain*.35+b.cloud,.508,.72)*.89
   const ground=(1-cloud)*(1-ice)*land,water=(1-cloud)*(1-ice)*(1-land)
   const cover=cloud+ice*(1-cloud)
   r=(water*(9+shelf*23+spec)+ground*(64+94*dry+g*74)*k+cover*223*k)*light
   a=(water*(49+shelf*95+spec)+ground*(86+35*dry+g*79)*k+cover*239*k)*light
   l=(water*(108+shelf*61+spec)+ground*(54+26*dry+g*56)*k+cover*250*k)*light
  }else{
   const lava=b.kind==='volcanic'?clamp(.17+smooth(f+.22*g,.64,.33)+.67*smooth(Math.abs(g-.47),.03,0)):0
   k=(k*.76+.22*sample(y*119,x*119))*light
   r=cr*k+245*lava;a=cg*k+110*lava**1.85;l=cb*k+24*lava**2
  }
  if(air||giant){
   const glow=(1-z)**2*smooth(sun,-.37,.32)
   r+=74*glow;a+=138*glow;l+=214*glow
  }
  const p=4*(i+j*size)
  data[p]=r;data[p+1]=a;data[p+2]=l;data[p+3]=255*clamp(d*size*.35)
 }
 ctx.putImageData(image,0,0)
 const url=c.toDataURL('image/webp',.94)
 if(textures.size>84)textures.delete(textures.keys().next().value!)
 textures.set(key,url)
 return url
}
export function galaxyThumbnail(id:GalaxyId,size=92){
 const b=bodyAt(systemAt(galaxyAddress(id)!),id)
 return b?portrait(b,size):''
}
