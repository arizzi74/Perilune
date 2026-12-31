// Native-resolution detail tiles for the four Galilean mosaics.
import sharp from 'sharp'
import fs from 'node:fs/promises'
sharp.concurrency(2)
sharp.cache({memory:144})
for(const [id,d] of [['io',960],['europa',1600],['ganymede',1376],['callisto',1264]]){
 const folder='public/maps/'+id+'/'
 await fs.mkdir(folder,{recursive:true})
 const width=d*12,height=d*6
 const {data,info}=await sharp('raw/'+id+'.tif',{limitInputPixels:false}).resize(width,height).toColourspace(id==='io'?'srgb':'b-w').raw().toBuffer({resolveWithObject:true})
 const raw={width:d,height:d,channels:info.channels}
 const tile=Buffer.alloc(d*d*info.channels)
 let total=0
 for(let y=0;y<6;y++)for(let x=0;x<12;x++){
  for(let row=0;row<d;row++){
   const off=((d*y+row)*width+x*d)*info.channels
   data.copy(tile,row*d*info.channels,off,off+d*info.channels)
  }
  const file=folder+x+'-'+y+'.webp'
  const out=await sharp(tile,{raw}).webp({quality:id==='io'?92:85,effort:3}).toFile(file)
  total+=out.size
 }
 console.log(id,total)
}
