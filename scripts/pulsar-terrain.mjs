// Original terrain synthesis for three directly unresolvable pulsar planets.
// R and G encode east and north slopes, B records surface composition.
// Craters are stamped as small circles on a sphere rather than in UV space.
import sharp from 'sharp'
import fs from 'node:fs/promises'
const size=4096,h=size/2,total=size*h,pi=Math.PI,twopi=2*pi
const step=twopi/size
const output=process.env.MAP_DIR||'public/maps'
await fs.mkdir(output,{recursive:true})
const seedRand=n=>()=>((n=Math.imul(n,1664525)+1013904223|0)>>>0)/4294967296
const saturate=x=>Math.min(1,Math.max(0,x))
const mix=(a,b,t)=>a+(b-a)*t
const ease=x=>x*x*(3-2*x)
const smooth=(a,b,x)=>ease(saturate((x-a)/(b-a)))
const wrap=x=>x&(size-1)
const rnd=seedRand(3353),cube=Float32Array.from({length:128**3},()=>rnd()*2-1)
function noise(x,y,z){
 const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z)
 const f=ease(x-a),g=ease(y-b),k=ease(z-c)
 const x0=a&127,x1=(a+1)&127,y0=(b&127)<<7,y1=((b+1)&127)<<7,z0=(c&127)<<14,z1=((c+1)&127)<<14
 return mix(mix(mix(cube[z0+y0+x0],cube[z0+y0+x1],f),mix(cube[z0+y1+x0],cube[z0+y1+x1],f),g),
  mix(mix(cube[z1+y0+x0],cube[z1+y0+x1],f),mix(cube[z1+y1+x0],cube[z1+y1+x1],f),g),k)
}
function ridges(x,y,z){
 let sum=0,power=1,fade=.58
 for(let j=0;j<7;j++){
  const n=1-Math.abs(noise(x,y,z))
  sum+=fade*n*n*power
  power*=.83+.24*n
  const p=x
  x=(y+.34*z)*2.04+47.8
  y=(z-.34*y)*2.04+33.4
  z=p*2.072+.37
  fade*=.51
 }
 return sum
}
const X=Float64Array.from({length:size},(_,i)=>Math.cos((i+.5)*step-pi))
const Z=Float64Array.from({length:size},(_,i)=>Math.sin((i+.5)*step-pi))
const cos=Float64Array.from({length:h},(_,j)=>Math.sin((j+.5)*step))
const sin=Float64Array.from({length:h},(_,j)=>Math.cos((j+.5)*step))
for(const [id,n,spots] of [['draugr',53,44500],['poltergeist',81,4800],['phobetor',23,15200]]){
 const random=seedRand(1773*n)
 const elev=new Float32Array(total),mat=new Float32Array(total)
 const dust=id==='draugr',dark=id==='phobetor'
 for(let j=0;j<h;j++)for(let i=0;i<size;i++){
  const idx=j*size+i
  const x=X[i]*cos[j],y=sin[j],z=Z[i]*cos[j]
  const k=dust?4.7:dark?2.83:2.55
  const q=x*k+noise(x*5,y*4,z*3)*.33+n*.112
  const w=y*k+noise(y*4,z*6,x*4)*.26-n*.572
  const b=z*k+noise(z*3,x*3,y*3)*.32+n*.44
  const low=noise(q,w,b)*.68+.29*noise(w*2.2,b*2.2,q*2.2)
  const belt=noise(q*3.4,w*3.4,b*3.4)
  const continental=low+.21*belt+.108*noise(w*8,q*8,b*8)+.059*noise(q*17,b*17,w*17)
  const mask=smooth(-.087,.15,continental)
  const folds=ridges(q*4.8,w*4.8,b*4.8)
  const ridge=ridges(x*89,y*89,z*89)
  const basins=.37*noise(x*513,y*513,z*513)+noise(x*244,y*244,z*244)
  const wrinkled=continental+.13*(folds-.58)
  const edges=1-Math.abs(smooth(-.33,.23,wrinkled)*2-1)
  const grains=.018*basins
  const rifts=1-smooth(.002,.021,Math.abs(belt-.23*folds+.21))
  const plates=.38*mask+.39*folds*(.55*mask+edges*1.1+.17)+.25*continental+.113*ridge
  elev[idx]=.6*plates+grains+(dust?.011:.066)*rifts+(dark?.098:.032)*folds+.022*noise(x*386,y*386,z*386)
  mat[idx]=.125+.68*smooth(-.52,.62,wrinkled)+.29*(folds-.5)+.22*(ridge-.6)+.072*basins+rifts*(dark?.36:.09)
 }
 for(let k=0;k<spots;k++){
  const lat=Math.asin(random()*1.97-.985),lon=random()*twopi
  const i0=Math.floor(lon/step),j0=Math.floor((pi*.5-lat)/step)
  const rMax=dust?154:86
  const r=(1.15+Math.min(rMax,1.27/Math.pow(random()+.00004,.544)))*step
  const stretch=Math.ceil(r*1.59/step)
  const strength=random()**.85*.96+.14,roughness=random()*.10
  const central=random()>.37?1:0
  for(let j=Math.max(0,j0-stretch);j<=Math.min(h-1,j0+stretch);j++){
   const lonRange=Math.min(size/2-1,Math.ceil(stretch/Math.sqrt(cos[j]*cos[j0])))
   const z=sin[j]*sin[j0],c=cos[j]*cos[j0]
   for(let delta=-lonRange;delta<=lonRange;delta++){
    const i=wrap(i0+delta),idx=j*size+i
    const rr=(2-2*(z+c*(X[i]*X[i0]+Z[i]*Z[i0])))/(r*r)
    if(rr>2.65)continue
    const d=Math.sqrt(Math.max(0,rr))
    const small=noise(X[i]*cos[j]*288,sin[j]*288,Z[i]*cos[j]*288)
    const p=d*(1+roughness*small)
    const rim=Math.exp(-((p-1)**2)*63)
    const centralPeak=central*Math.exp(-p*p*62)
    const pit=smooth(.41,1.04,p)-1
    const ejecta=smooth(1.63,.98,p)*smooth(.91,1.0,p)
    const depression=pit+.45*rim+.37*centralPeak+.21*ejecta*small
    const height=strength*Math.pow(Math.min(90,r/step),.72)*.021
    elev[idx]+=height*depression
    mat[idx]+=strength*(.21*rim+.087*pit+.19*ejecta*(.53+small))
   }
  }
 }
 for(const factor of [2,1]){
  const width=size/factor,height=h/factor,out=Buffer.alloc(width*height*3)
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
   const a=j*factor,b=i*factor,k=(i+j*width)*3
   let dx=0,dy=0,m=0
   for(let u=0;u<factor;u++)for(let w=0;w<factor;w++){
    const x=b+w,y=a+u,p=y*size
    const o=Math.min(size/6,Math.max(1,Math.round(factor/cos[y])))
    dx+=elev[p+wrap(x+o)]-elev[p+wrap(x-o)]
    dy+=elev[Math.min(h-1,y+factor)*size+x]-elev[Math.max(0,y-factor)*size+x]
    m+=mat[p+x]
   }
   const norm=1/(factor*factor),gain=norm*(dust?5.:4.4)/Math.sqrt(factor)
   out[k]=Math.round(128+118*Math.tanh(dx*gain))
   out[k+1]=Math.round(128-118*Math.tanh(dy*gain))
   out[k+2]=Math.round(255*saturate(m*norm))
  }
  await sharp(out,{raw:{width,height,channels:3}}).webp({quality:92,smartSubsample:true}).toFile(output+'/'+id+width+'.webp')
  if(factor===2)await sharp(output+'/'+id+width+'.webp').resize(512).webp({quality:90}).toFile(output+'/'+id+'512.webp')
  console.log(id,width)
 }
}
