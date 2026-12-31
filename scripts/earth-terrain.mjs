import {fromFile} from 'geotiff'
import {gzipSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'
// NOAA ETOPO 2022 surface heights, global 60 arc-second GeoTIFF in geographic
// coordinates. Coastlines remain governed by the same mask as the water shader.
const raster=await fromFile('raw/etopo60.tif')
const img=await raster.getImage()
const w=img.getWidth(),h=img.getHeight()
if(w!==21600||h!==10800||img.getOrigin()[0]!==-180||img.getOrigin()[1]!==90)throw Error('Unexpected base grid')
const n=6,stride=768
const out=Buffer.alloc(w*h/n/n)
let cursor=0,lo=Infinity,hi=-Infinity
for(let y=0;y<h;y+=stride){
 const end=Math.min(h,y+stride)
 const elevation=await img.readRasters({window:[0,y,w,end],interleave:true})
 for(let j=0;j<end-y;j+=n)for(let i=0;i<w;i+=n){
  let sum=0
  for(let dy=0;dy<n;dy++){
   let start=(j+dy)*w+i
   for(let dx=0;dx<n;dx++)sum+=Math.max(0,elevation[start++])
  }
  const m=sum/(n*n)
  lo=Math.min(lo,m);hi=Math.max(hi,m)
  out[cursor++]=Math.min(255,Math.round(Math.sqrt(m*7.5)))
 }
 console.log('Resampled latitude',90-end/60)
}
await raster.close()
if(cursor!==out.length||hi<6000||hi>8700||lo!==0)throw Error('Wrong terrain range')
const zip=gzipSync(out,{level:9})
writeFileSync('public/maps/etopo.gz',zip)
console.log('ETOPO heights (m)',lo,hi,'gzip size',zip.byteLength)
