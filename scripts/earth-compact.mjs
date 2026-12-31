import sharp from 'sharp'
import {mkdir,chmod} from 'node:fs/promises'

// Run after scripts/tiles.mjs. Use the existing packed plates, so rebuilding
// the compact set never needs the full 21600 × 10800 source mosaic in RAM.
sharp.concurrency(1)
sharp.cache(false)
const source='public/maps/earth',output='public/maps/earth-compact',size=1024
await mkdir(output,{recursive:true})
await chmod(output,0o755)
let bytes=0
for(let y=0;y<6;y++)for(let x=0;x<12;x++){
 const name=x+'-'+y+'.webp'
 const {data,info:{width,height,channels}}=await sharp(source+'/'+name).raw().toBuffer({resolveWithObject:true})
 if(width!==height||width<size||channels!==4)throw Error('Missing packed surface/cloud data in '+name)
 // Alpha encodes an independent cloud field with a floor of 40. Filtering
 // premultiplied RGBA would bleed cloudy areas into the ground reflectance.
 const rgb=Buffer.alloc(width*height*3),cloud=Buffer.alloc(width*height)
 for(let i=0;i<cloud.length;i++){
  rgb[3*i]=data[4*i];rgb[3*i+1]=data[4*i+1];rgb[3*i+2]=data[4*i+2]
  cloud[i]=data[4*i+3]
 }
 const land=await sharp(rgb,{raw:{width,height,channels:3}}).resize(size,size).raw().toBuffer()
 const air=await sharp(cloud,{raw:{width,height,channels:1}}).resize(size,size).greyscale().raw().toBuffer()
 const packed=Buffer.alloc(size*size*4)
 for(let i=0;i<air.length;i++){
  packed[4*i]=land[3*i];packed[4*i+1]=land[3*i+1];packed[4*i+2]=land[3*i+2]
  packed[4*i+3]=Math.max(40,air[i])
 }
 const path=output+'/'+name
 const plate=await sharp(packed,{raw:{width:size,height:size,channels:4}})
  .webp({quality:90,alphaQuality:75,smartSubsample:true,effort:4}).toFile(path)
 await chmod(path,0o644)
 bytes+=plate.size
 console.log(name,plate.size)
}
console.log('72 compact Earth tiles ·',bytes,'bytes')
