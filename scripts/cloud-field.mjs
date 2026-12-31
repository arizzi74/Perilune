// Tileable density and erosion fields for the low altitude cloud renderer.
// Precompute the 3D cell searches, so mobile fragments only sample a volume.
import fs from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
let seed=421078
const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const N=96,output=new Uint8Array(N**3*2)
const saturate=x=>Math.max(0,Math.min(1,x))
function cells(n){
 const points=new Float32Array(n*n*n*3)
 for(let j=0;j<points.length;j++)points[j]=.06+.88*random()
 const next=new Int32Array(n+2)
 for(let j=-1;j<=n;j++)next[j+1]=(j+n)%n
 return (X,Y,Z)=>{
  const x=X*n,y=Y*n,z=Z*n
  const x0=Math.floor(x),y0=Math.floor(y),z0=Math.floor(z)
  let d=4
  for(let k=z0-1;k<=z0+1;k++)for(let j=y0-1;j<=y0+1;j++){
   const line=(next[k+1]*n+next[j+1])*n
   for(let i=x0-1;i<=x0+1;i++){
    const p=(line+next[i+1])*3
    d=Math.min(d,(x-i-points[p])**2+(y-j-points[p+1])**2+(z-k-points[p+2])**2)
   }
  }
  return 1-Math.sqrt(d)
 }
}
const low=cells(4),medium=cells(9),high=cells(20),finest=cells(37)
let cursor=0
for(let k=0;k<N;k++)for(let j=0;j<N;j++)for(let i=0;i<N;i++){
 const x=(i+.5)/N,y=(j+.5)/N,z=(k+.5)/N
 const a=low(x,y,z),b=medium(x,y,z),c=high(x,y,z),d=finest(x,y,z)
 output[cursor++]=Math.round(255*saturate(.5+1.47*(a*.59+b*.285+c*.125-.508)))
 output[cursor++]=Math.round(255*saturate(.5+1.94*(b*.36+c*.42+d*.22-.514)))
}
const file=new URL('../public/maps/cells.bin',import.meta.url)
// Distribute ray sample offsets using a periodically tiled void-and-cluster
// rank map. All 256 byte values occur equally often. The four offsets are
// independent phases of the same tile, sampled on consecutive ray steps.
const side=64,pixels=side*side
const active=new Uint8Array(pixels),score=new Float64Array(pixels)
const kernel=[]
for(let j=-7;j<=7;j++)for(let i=-7;i<=7;i++){
 const w=Math.exp(-(i*i+j*j)/(2*1.51**2))
 kernel.push([i,j,w])
}
function setPoint(p,v){
 const sign=v-active[p]
 active[p]=v
 const x=p%side,y=Math.floor(p/side)
 for(const [i,j,w] of kernel)score[((j+y)&63)*side+((i+x)&63)]+=w*sign
}
function pick(value){
 const sign=value?1:-1
 let best=-Infinity,index=-1
 for(let i=0;i<pixels;i++)if(active[i]===value&&sign*score[i]>best){
  best=sign*score[i];index=i
 }
 return index
}
let start=0
while(start<pixels/8){
 const p=Math.floor(pixels*random())
 if(!active[p]){setPoint(p,1);start++}
}
for(let round=0;round<pixels;round++){
 const p=pick(1)
 setPoint(p,0)
 const q=pick(0)
 setPoint(q,1)
 if(q===p)break
}
const original=active.slice(),rank=new Uint8Array(pixels)
for(let n=start-1;n>=0;n--){
 const p=pick(1)
 rank[p]=n>>4;setPoint(p,0)
}
for(let p=0;p<pixels;p++)if(original[p])setPoint(p,1)
for(let n=start;n<pixels;n++){
 const p=pick(0)
 rank[p]=n>>4;setPoint(p,1)
}
const phases=new Uint8Array(4*pixels)
for(let p=0;p<pixels;p++)for(let c=0;c<4;c++){
 const x=(p%side+29*c)&63,y=(Math.floor(p/side)+17*c)&63
 phases[4*p+c]=rank[x+y*side]
}
const artifact=Buffer.concat([output,phases])
await fs.writeFile(file,artifact)
console.log(fileURLToPath(file),artifact.length)
