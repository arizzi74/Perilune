import * as T from 'three'
import {clamp,mix,seeded,smooth} from '../sim/math'

// A tile of overlapping simple impact basins, in order from oldest to
// youngest. Pack a tangent-space slope and a rock-brightness multiplier.
// Terrain samples two rotated scales with mip filtering on the way down.
export function impactField(){
 const n=1024,mask=n-1,length=n*n,random=seeded(36184)
 const elevation=new Float32Array(length),tone=new Float32Array(length)
 const dst=(x:number,y:number)=>(x&mask)+n*(y&mask)
 for(let i=0;i<length;i++){
  elevation[i]=(random()-.5)*.11
  tone[i]=.96+.12*random()
 }
 for(let step=0;step<2200;step++){
  const r=step<11?48+41*random():step<95?15+27*random():step<480?6+12*random():2.1+4*random()
  const x0=n*random(),y0=n*random(),stretch=.88+random()*.22
  const depth=mix(.16,.38,random()),bright=.14+.36*random()
  const base=elevation[dst(x0|0,y0|0)]*.6
  const radius=Math.ceil(r*1.67),ejecta=1.5/r
  for(let dy=-radius;dy<=radius;dy++){
   for(let dx=-radius;dx<=radius;dx++){
    const u=((x0|0)+dx-x0)*stretch/r,w=((y0|0)+dy-y0)/r
    const rr=u*u+w*w
    if(rr>2.65)continue
    const i=dst((x0|0)+dx,(y0|0)+dy)
    const d=Math.sqrt(rr)+(random()-.5)*Math.min(.13,ejecta*.31)
    const a=1-smooth(d,1.05,1.56)
    const bowl=1-smooth(d,.19,1.06)
    const band=(d-.977)*7.5,lip=1/(1+band*band)
    const height=base+r*depth*(.21*lip-bowl)
    elevation[i]=mix(elevation[i],height,a*.91)+(random()-.5)*.04
    tone[i]=mix(tone[i],1+lip*bright-bowl*.31+.11*(random()-.5),a)
   }
  }
 }
 const pixels=new Uint8Array(length*4)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=dst(x,y),ix=i*4
  const dx=elevation[dst(x+1,y)]-elevation[dst(x-1,y)]
  const dy=elevation[dst(x,y+1)]-elevation[dst(x,y-1)]
  pixels[ix]=clamp(Math.round(127.5-61*dx),0,255)
  pixels[ix+1]=clamp(Math.round(127.5+61*dy),0,255)
  pixels[ix+2]=clamp(Math.round(156*tone[i]),0,255)
  pixels[ix+3]=255
 }
 const result=new T.DataTexture(pixels,n,n)
 result.name='Selene · Impact relief'
 result.wrapS=result.wrapT=T.RepeatWrapping
 result.minFilter=T.LinearMipmapLinearFilter;result.magFilter=T.LinearFilter
 result.generateMipmaps=true;result.anisotropy=4;result.needsUpdate=true
 return result
}
