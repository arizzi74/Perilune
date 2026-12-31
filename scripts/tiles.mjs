import sharp from 'sharp'
import fs from 'node:fs/promises'
sharp.concurrency(2)
const w=21600,h=10800,d=1800
const earth=await sharp('raw/earth.jpg',{limitInputPixels:false}).removeAlpha().raw().toBuffer()
const cloud=await sharp('raw/clouds.jpg').greyscale().resize(w,h).raw().toBuffer()
for(let y=0;y<6;y++)for(let x=0;x<12;x++){
 const data=Buffer.alloc(d*d*4)
 for(let row=0;row<d;row++){
  let index=(row+y*d)*w+x*d
  for(let col=0;col<d;col++){
   let k=(row*d+col)*4,i=index+col
   // The range floor preserves the RGB channels in cloud-free areas.
   data[k]=earth[3*i];data[k+1]=earth[3*i+1];data[k+2]=earth[3*i+2];data[k+3]=40+Math.floor(cloud[i]*.843)
  }
 }
 const out=await sharp(data,{raw:{width:d,height:d,channels:4}}).webp({quality:90,alphaQuality:75,effort:3}).toFile('public/maps/earth/'+x+'-'+y+'.webp')
 console.log(x,y,out.size)
}
