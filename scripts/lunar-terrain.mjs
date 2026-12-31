// Derivatives of the LRO WAC albedo and LOLA 64 pixels/degree grids.
// The unsigned DEM encodes height above the 1,737.4 km datum in half meters
// with an offset of 20,000. The camera kit uses -180..180° east longitude.
import sharp from 'sharp'
import fs from 'node:fs/promises'
sharp.concurrency(2)
sharp.cache({memory:144})
const root='public/maps/'
await fs.mkdir(root+'moon',{recursive:true})
const dem=()=>sharp('raw/ldem64.tif',{limitInputPixels:false}).toColourspace('grey16')
const grid=async w=>{
 const bytes=await dem().resize(w,w/2,{fit:'fill',kernel:'linear'}).raw({depth:'ushort'}).toBuffer()
 if(bytes.length!==w*w)throw Error('Wrong DEM dimensions')
 return new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2)
}
const clamp=v=>Math.min(255,Math.max(0,Math.round(v)))
const base=await grid(1440)
// Quantized for terrain queries on low-memory devices. Bilinear reconstruction
// in the flight model eliminates artificial steps between height samples.
const alt=Buffer.alloc(base.length)
let lo=1e6,hi=-1e6
for(let i=0;i<base.length;i++){
 const h=base[i]*.5-10000
 lo=Math.min(lo,h);hi=Math.max(hi,h)
 alt[i]=clamp((h+11250)/90)
}
console.log('Reduced DEM range',lo,hi,'center height',base[360*1440+720]/2-10000)
await fs.writeFile(root+'lola.bin',alt)
for(const width of [2048,4096,23040]){
 const tiled=width>4096,h=width/2
 const slope=await grid(width)
 const scale=1737400*Math.PI*2/width
 const data=tiled?await sharp('raw/moon16.tif',{limitInputPixels:false}).resize(width,h).greyscale().raw().toBuffer():null
 const d=tiled?1920:width,rectHeight=tiled?d:h
 const buf=Buffer.alloc(d*rectHeight*3)
 const raw={width:d,height:rectHeight,channels:3}
 for(let by=0;by<h;by+=rectHeight)for(let bx=0;bx<width;bx+=d){
  for(let y=0;y<rectHeight;y++){
   const t=y+by,cos=Math.max(.08,Math.sin((t+.5)*Math.PI/h))
   for(let x=0;x<d;x++){
    const s=x+bx,index=t*width+s,j=3*(y*d+x)
    const dhdx=(slope[s===width-1?index-width+1:index+1]-slope[s?index-1:index+width-1])/(4*scale*cos)
    const dhdy=(slope[t?index-width:index]-slope[t===h-1?index:index+width])/(4*scale)
    buf[j]=clamp(128+dhdx*231)
    buf[j+1]=clamp(128+dhdy*231)
    buf[j+2]=data?clamp(data[index]*.87):128
   }
  }
  const id=tiled?'moon/'+(bx/d)+'-'+(by/rectHeight):'slope'+width
  await sharp(buf,{raw}).webp({quality:tiled?87:91,effort:3,smartSubsample:true}).toFile(root+id+'.webp')
  if(!bx)console.log(id)
 }
}
