import {writeFileSync} from 'node:fs'
// Integrated extinction from a point in the atmosphere towards the Sun.
// Lengths in km. Spectral inputs from Hillaire (2020), table 1.
// Direction cosine and height have more samples next to the limb.
const w=384,h=96,R=6371,H=106
const out=Buffer.alloc(w*h*4)
const molecular=[.005802,.013558,.0331],ozone=[.000650,.001881,.000085]
for(let j=0;j<h;j++)for(let i=0;i<w;i++){
 const a=i/(w-1)*2-1,mu=a*Math.abs(a),r=R+H*(j/(h-1))**2
 const b=mu*r,k=(r-R)*(r+R),index=(j*w+i)*4
 if(b<0&&b*b>k)continue
 const length=Math.sqrt(b*b+(R+H)**2-r*r)-b
 const n=128,step=length/n
 let ray=0,mie=0,oz=0
 for(let l=0;l<n;l++){
  const t=(l+.5)*step,alt=Math.max(0,Math.sqrt(r*r+t*(t+2*b))-R)
  ray+=Math.exp(-alt/8)*step
  mie+=Math.exp(-alt/1.2)*step
  oz+=Math.max(0,1-Math.abs(alt-25)/15)*step
 }
 for(let c=0;c<3;c++){
  const tau=molecular[c]*ray+.008396*mie+ozone[c]*oz
  out[index+c]=Math.round(255*Math.exp(-tau*.5))
 }
 out[index+3]=255
}
writeFileSync('public/maps/solar.bin',out)
console.log('Optical table',w,h,'zenith RGB',Array.from(out.slice(w*4-4,w*4-1)).map(x=>(x/255)**2))
