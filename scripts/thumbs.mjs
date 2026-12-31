import sharp from 'sharp'
for(const [id,lon] of Object.entries({earth:.6,moon:.5,jupiter:.4,io:.73,europa:.44,ganymede:.6,callisto:.65})){
 const W=2048,D=192,raw={width:D,height:D,channels:4}
 const map=await sharp('public/maps/'+id+W+'.webp').toColourspace('srgb').removeAlpha().raw().toBuffer()
 const clouds=await sharp('public/maps/clouds2048.jpg').greyscale().raw().toBuffer()
 const out=Buffer.alloc(D*D*4)
 const white=[1,1,1],tint={europa:[1,1.08,1.14],moon:[.94,.97,.99],io:[1.19,1.1,.92],callisto:[.94,.84,.73]}[id]||white
 for(let y=0;y<D;y++)for(let x=0;x<D;x++){
  const ix=x+y*D,a=(x-D/2+.5)/94,b=(D/2-y-.5)/94*(id==='jupiter'?1.06:1)
  if(a*a+b*b>1)continue
  const z=Math.sqrt(1-a*a-b*b)
  const u=(lon+Math.atan2(a,z)/Math.PI/2+1)%1,v=.5-Math.asin(b)/Math.PI
  const i=Math.floor(u*W)+W*Math.floor(v*W*.5)
  const l=Math.max(0,(-.45*a+.37*b+.65*z)*1.13)
  for(let k=0;k<3;k++){
   let c=map[3*i+k]*tint[k]
   if(id==='earth')c=c*(k===2?1.77:1.55)+clouds[i]*.72+([8,47,83][k])
   out[4*ix+k]=Math.min(255,c*(.08+1.12*l**.66)+(id==='earth'?[37,102,151]:[40,50,60])[k]*(1-z)**3)
  }
  out[4*ix+3]=255
 }
 await sharp(out,{raw}).resize(144).webp({quality:91}).toFile('public/thumbs/'+id+'.webp')
}
