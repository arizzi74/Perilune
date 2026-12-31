// Deterministic equirectangular textures for three fictional worlds.
// Channels hold material, relief and cloud-tracer fields. Color, sunlight,
// weather advection and ocean reflection are supplied by frontier.frag.
import sharp from 'sharp'
import fs from 'node:fs/promises'
const width=4096,height=width/2,pi=Math.PI,step=2*pi/width
const path=process.env.MAP_DIR||'public/maps'
await fs.mkdir(path,{recursive:true})
const unit=x=>Math.max(0,Math.min(x,1)),mix=(a,b,t)=>a+(b-a)*t
const s=t=>t*t*(3-2*t),ramp=(a,b,x)=>s(unit((x-a)/(b-a)))
let seed=17383641
const sample=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
const grid=Float32Array.from({length:64**3},()=>2*sample()-1)
function noise(x,y,z){
 const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z)
 const p=s(x-a),q=s(y-b),w=s(z-c)
 const x0=a&63,x1=(a+1)&63,y0=(b&63)<<6,y1=((b+1)&63)<<6,z0=(c&63)<<12,z1=((c+1)&63)<<12
 return mix(mix(mix(grid[z0+y0+x0],grid[z0+y0+x1],p),mix(grid[z0+y1+x0],grid[z0+y1+x1],p),q),
  mix(mix(grid[z1+y0+x0],grid[z1+y0+x1],p),mix(grid[z1+y1+x0],grid[z1+y1+x1],p),q),w)
}
// Rotate the octaves to suppress the lattice. High lacunarity for torn cloud
// edges, multiplicative ridges on folded ice and uplifted crust.
function fractal(x,y,z,n,f,ridge=false){
 let a=0,amp=1
 for(let k=0;k<n;k++){
  const h=noise(x,y,z)
  a+=amp*(ridge?.41-Math.abs(h):h)
  amp*=f
  const p=x
  x=(y+.35*z)*2.016+11.98;y=(z-.35*y)*2.016+22.18;z=p*2.091-5.73
 }
 return a
}
const lonX=Float64Array.from({length:width},(_,i)=>Math.cos((i+.5)*step-pi))
const lonZ=Float64Array.from({length:width},(_,i)=>Math.sin((i+.5)*step-pi))
const pole=Float64Array.from({length:height},(_,j)=>Math.cos((j+.5)*step))
const waist=Float64Array.from({length:height},(_,j)=>Math.sin((j+.5)*step))
// A map of the direction that advects into each point. Rotate about great
// circle normals so the storm tracks and shelves cross the date line cleanly.
function flow(seed,wet){
 const gyres=[]
 for(let j=0;j<(wet?48:27);j++){
  const lat=(j%2?1:-1)*(.18+.98*sample())
  const lon=(j*2.3999+seed)*2
  const size=(j<8?.23:.09)+sample()*.093
  gyres.push([Math.cos(lon)*Math.cos(lat),Math.sin(lat),Math.sin(lon)*Math.cos(lat),
   1/(size*size),Math.sign(lat)*(wet?1:.64)*(3.1+sample()*5.93)])
 }
 const w=1024,h=w/2+1
 const drift=new Float32Array(w*h*4)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const u=(i/w-.5)*pi*2,v=(.5-j/(h-1))*pi
  let x=Math.cos(u)*Math.cos(v),y=Math.sin(v),z=Math.sin(u)*Math.cos(v),strength=0
  for(const g of gyres){
   const dot=g[0]*x+g[1]*y+g[2]*z
   const d=(2-2*dot)*g[3]
   if(d>=2.6)continue
   const r=Math.sqrt(Math.max(0,d))
   const t=g[4]*(1-ramp(0,1.61,r))/(1+.8*r)
   const a=Math.cos(t),b=Math.sin(t),c=(1-a)*dot
   const p=x,q=y
   x=a*p+b*(g[1]*z-g[2]*q)+c*g[0]
   y=a*q+b*(g[2]*p-g[0]*z)+c*g[1]
   z=a*z+b*(g[0]*q-g[1]*p)+c*g[2]
   strength+=(ramp(.019,.12,r)*.79-.38)*(1-ramp(.18,.92,r))
  }
  const k=4*(j*w+i)
  drift[k]=x;drift[k+1]=y;drift[k+2]=z;drift[k+3]=strength
 }
 const out=[0,0,0,0]
 return (i,j)=>{
  const u=(i+.5)/4,v=(j+.5)/4,a=Math.floor(u),b=Math.floor(v)
  const p=4*(b*w+a),q=4*(b*w+(a+1)%w)
  for(let m=0;m<4;m++)out[m]=mix(mix(drift[p+m],drift[q+m],u-a),mix(drift[p+4*w+m],drift[q+4*w+m],u-a),v-b)
  return out
 }
}
for(const [id,k] of [['miller',2.08],['mann',8.49],['edmunds',17.386]]){
 // Keep the seed local so regenerating just one world is reproducible.
 if(process.argv[2]&&process.argv[2]!==id)continue
 seed=Math.floor(k*61179)
 const wet=id==='miller',ice=id==='mann',wind=flow(k,wet)
 const rgb=Buffer.alloc(width*height*3)
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const x=lonX[i]*waist[j],y=pole[j],z=lonZ[i]*waist[j]
  const h=wind(i,j),dx=h[0],dy=h[1],dz=h[2]
  const a=dx*7.9+fractal(dx*6+k,dy*9,dz*6,5,.59)*.72
  const b=dy*11+fractal(dx*7,dy*5+k,dz*4,5,.57)*.62
  const c=dz*8.6+fractal(dz*8-k,dx*5,dy*5,5,.62)*.69
  const mass=fractal(a,b,c,6,.64)
  const tufts=fractal(a*7.8+.38*mass,b*8.7,c*7.8+.29*mass,4,.63)
  const jet=Math.sin(dy*15.1+.86*mass+3.4*dx+1.6*dz)
  const clouds=unit((wet?.415:ice?.37:.265)+.316*mass+.25*tufts+.122*jet+h[3]+.042*Math.abs(y))
  let surface,elevation
  if(wet){
   const basin=fractal(x*4.8+.06*mass,y*5.7,z*4.8+.08*mass,6,.56)
   surface=.39+.26*basin+.25*ramp(.36,.86,basin)*fractal(x*112,y*91,z*112,4,.72,true)
   const streak=fractal(a*3,b*6+.53*mass,c*3,6,.71,true)
   elevation=.49+.43*streak+.15*tufts
  }else{
   const u=4.2*x+.41*fractal(4.5*x,4.5*y+k,4.5*z,6,.48)+k
   const v=4.1*y+.59*fractal(3.2*y,3.2*z+k,3.2*x,6,.47)-k
   const w=4.8*z+.36*fractal(5.3*z,5.3*x,5.3*y+k,6,.49)+k
   const shelf=fractal(u,v,w,7,.54)
   const belt=fractal(u*2.04+13,v*1.82+24,w*2.1,5,.5)
   const mountains=fractal(u*7.5,v*7.5,w*7.5,6,.51,true)
   const ridge=fractal(x*180+mountains,y*180+mountains,z*180,4,.61,true)
   const peak=ramp(.21,.89,Math.abs(shelf)*.61+.62*belt+.18*mountains)
   const canyon=1-ramp(.006,.078,Math.abs(shelf+.065*mountains-.068))
   const gully=1-ramp(.003,.051,Math.abs(belt+.13*mountains-.1*shelf))
   const plate=ramp(-.31,-.27,shelf+.17*mountains)*.13+ramp(.22,.38,shelf+.13*mountains)*.23
   if(ice){
    const pack=fractal(x*39+shelf,y*33,z*39+belt,5,.52)
    const snow=ramp(-.42,.65,shelf+.29*pack+.15*ridge)
    const cracks=1-ramp(.001,.043,Math.abs(pack-.26*shelf))
    const glacier=.18*peak+.52*snow+.064*pack+.11*mountains+.12*ridge
    surface=.19+glacier-.28*canyon-gully*.19-.28*cracks
    elevation=.36+.14*shelf+.17*mountains+.066*ridge+.35*peak*(.8+mountains+.37*ridge)-.121*canyon-.082*cracks
   }else{
    const channel=.15*canyon+.102*gully*ramp(-.74,-.1,-shelf)
    const strata=fractal(u*26+shelf*1.11,v*20+belt,w*26+shelf*1.15,5,.5)
    const cliff=plate+.185*shelf
    const bands=Math.cos(cliff*72+2.9*mountains+1.73*strata)
    elevation=.25+.63*cliff+peak*(.27+.29*mountains+.1*ridge)+.045*ridge+.083*mountains-channel
    surface=.43+.19*belt+.128*strata+.058*bands+.116*ridge+.11*shelf-.23*peak-channel+.155*ramp(-.13,-.36,shelf)
   }
  }
  const offset=(i+j*width)*3
  rgb[offset]=Math.round(255*unit(surface))
  rgb[offset+1]=Math.round(255*unit(elevation))
  rgb[offset+2]=Math.round(255*clouds)
 }
 for(const w of [512,2048,4096]){
  const target=path+'/'+id+w+'.webp'
  await sharp(rgb,{raw:{width,height,channels:3}}).resize(w,w/2).webp({quality:w===512?92:94,smartSubsample:true}).toFile(target)
  console.log(target)
 }
}
