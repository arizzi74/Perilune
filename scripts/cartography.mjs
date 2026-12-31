// node scripts/cartography.mjs <raw directory> [body IDs ...]
// Input credit and download pages in public/sources.html. Sharp rescales
// existing, georeferenced plates. Alpha gently trims missing polar coverage
// to let the terrain shader fill areas beyond the spacecraft mosaics.
import sharp from 'sharp'
import {join} from 'node:path'
import fs from 'node:fs/promises'
const [root,...only]=process.argv.slice(2)
if(!root)throw Error('Supply a source map directory')
const source={
 mercury:'8k_mercury.jpg',venus:'8k_venus_surface.jpg',venusclouds:'4k_venus_atmosphere.jpg',mars:'8k_mars.jpg',pluto:'pluto.jpg',
 ...Object.fromEntries('enceladus dione rhea iapetus tethys titan triton charon ceres vesta phobos'.split(' ').map(id=>[id,id+'.tif']))
}
const masked=new Set(['pluto','charon','triton','ceres','vesta'])
for (const [id,file] of Object.entries(source)){
 if(only.length&&!only.includes(id))continue
 const src=join(root,file)
 for(const width of [4096,2048,512]){
  const height=width/2
  const transform=sharp(src,{limitInputPixels:false}).toColourspace('srgb').removeAlpha()
  const rgb=await transform.resize(width,height,{fit:'fill',kernel:'lanczos3'}).raw().toBuffer()
  const params={raw:{width,height,channels:3}}
  const out=sharp(rgb,params)
  if(masked.has(id)){
   const a=Buffer.alloc(width*height,255)
   for(let j=0;j<a.length;j++){
    const v=Math.max(rgb[3*j],rgb[3*j+1],rgb[3*j+2])
    if(v<9)a[j]=0
   }
   const raw={width,height,channels:1}
   const alpha=await sharp(a,{raw}).greyscale().erode(Math.max(1,width/512)).blur(Math.max(.5,width/520)).raw().toBuffer()
   out.joinChannel(alpha,{raw})
  }
  const path='public/maps/'+id+width+'.webp'
  await out.webp({quality:width===512?91:87,effort:4,alphaQuality:86}).toFile(path)
  console.log(path,(await fs.stat(path)).size)
 }
}
