// The first three Worley octaves of scripts/cloud-field.mjs, sampled on a
// smaller lattice. This keeps the same cloud banks in view if a scene opens
// before cells.bin has decoded, or the fine field is unavailable offline.
export const seedSize=16
export function cloudSeed(){
 let seed=421078
 function octave(n:number){
  const points=new Float32Array(3*n**3)
  for(let i=0;i<points.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   points[i]=.06+.88*seed/4294967296
  }
  const wrap=Int32Array.from({length:n+2},(_,i)=>(i-1+n)%n)
  return (u:number,v:number,w:number)=>{
   const x=u*n,y=v*n,z=w*n
   const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z)
   let best=4
   for(let k=c-1;k<=c+1;k++)for(let j=b-1;j<=b+1;j++){
    const row=(wrap[k+1]*n+wrap[j+1])*n
    for(let i=a-1;i<=a+1;i++){
     const pos=3*(row+wrap[i+1])
     const dx=x-i-points[pos],dy=y-j-points[pos+1],dz=z-k-points[pos+2]
     best=Math.min(best,dx*dx+dy*dy+dz*dz)
    }
   }
   return 1-Math.sqrt(best)
  }
 }
 const low=octave(4),medium=octave(9),high=octave(20),n=seedSize
 const data=new Uint8Array(n**3*2)
 const byte=(x:number)=>Math.round(Math.max(0,Math.min(1,x))*255)
 let offset=0
 for(let k=0;k<n;k++)for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=(i+.5)/n,y=(j+.5)/n,z=(k+.5)/n
  const a=low(x,y,z),b=medium(x,y,z),c=high(x,y,z)
  data[offset++]=byte(.5+1.47*(a*.59+b*.285+c*.125-.508))
  // The finest octave is narrower than one sample in this field.
  data[offset++]=byte(.5+1.94*(b*.36+c*.42+.22*.49-.514))
 }
 return data
}
