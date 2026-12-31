// A repeatable, tileable normal and elevation field for unmapped terrains.
// Normal pairs are sampled on three axes, so a pole never stretches a bowl.
import sharp from 'sharp'
const N=2048,mask=N-1
let state=27339
const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
const h=new Float32Array(N*N)
const idx=(x,y)=>(x&mask)+N*(y&mask)
const smooth=x=>x*x*(3-2*x)
for(let w=256;w>=1;w>>=1){
 const grid=N/w,raw=Float32Array.from({length:grid*grid},()=>rand()-.5)
 for(let y=0;y<N;y++){
  const t=smooth((y%w)/w),b=Math.floor(y/w)*grid,d=(b+grid)%raw.length
  for(let x=0;x<N;x++){
   const k=smooth((x%w)/w),a=Math.floor(x/w),c=(a+1)%grid
   h[idx(x,y)]+=(.14*w**.84)*((raw[a+b]*(1-k)+raw[c+b]*k)*(1-t)+(raw[a+d]*(1-k)+raw[c+d]*k)*t)
  }
 }
}
for(let j=0;j<72200;j++){
 const R=1.04+Math.pow(140/(1+.002*j),1.2)*(.29+.71*rand())*Math.min(1,Math.pow(rand(),.26))
 const x=rand()*N,y=rand()*N,impact=R*(.055+.112*rand()),w=rand()*.16
 const scale=1+rand()*.15,phase=rand()*100,mean=h[idx(x,y)]
 const half=Math.ceil(R*1.94)
 for(let i=-half;i<=half;i++)for(let k=-half;k<=half;k++){
  const X=Math.floor(x)+i-x,Y=Math.floor(y)+k-y
  if(X*X+Y*Y>3.74*R*R)continue
  const p=idx(Math.floor(x)+i,Math.floor(y)+k)
  const a=Math.atan2(Y,X)+phase
  const e=1+.031*Math.sin(5*a)+.013*Math.cos(11*a)+.009*Math.sin(19*a)+.012*rand()
  const u=Math.hypot(X*scale,Y)/R*e
  const bowl=u<1?-.82*(1-smooth(Math.max(0,(u-w)/(1-w)))):0
  const rim=.21*Math.exp(-62*(u-1)**2)
  const peak=R>42?.29*Math.exp(-52*u*u):0
  const debris=(Math.sin(31*a)+Math.sin(77*a)+rand())*.016*Math.exp(-9*(u-1.11)**2)
  const d=(bowl+rim+peak+debris)*impact
  h[p]+=d+.65*Math.max(0,1-u*u)*(mean-h[p])
 }
}
const data=Buffer.alloc(3*N*N)
const encode=v=>Math.max(0,Math.min(255,Math.round(v)))
for(let y=0;y<N;y++)for(let x=0;x<N;x++){
 const i=idx(x,y)
 data[i*3]=encode(128+411*(h[idx(x+1,y)]-h[idx(x-1,y)]))
 data[i*3+1]=encode(128+411*(h[idx(x,y-1)]-h[idx(x,y+1)]))
 data[i*3+2]=encode(161+h[i]*5.6)
}
const field=()=>sharp(data,{raw:{width:N,height:N,channels:3}})
// A small first mip is sufficient for a distant moon and is ready before
// the first frame. The detailed normal field streams on approach.
await field().resize(512).webp({quality:86,effort:5}).toFile('public/maps/basins512.webp')
if(!process.argv.includes('--preview-only'))await field().webp({quality:95,effort:5}).toFile('public/maps/basins.webp')
