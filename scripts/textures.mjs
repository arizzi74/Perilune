import sharp from 'sharp'
import fs from 'node:fs/promises'
sharp.concurrency(2)
sharp.cache({memory:192})
const options={limitInputPixels:false}
const open = (file,w) => sharp('raw/'+file,options).resize(w,w/2,{fit:'fill',kernel:'lanczos3'})
const encode = async (img,id,q=89,fmt='webp')=>{
 const path='public/maps/'+id+'.'+fmt
 if (fmt==='webp') await img.webp({quality:q,effort:4,smartSubsample:true}).toFile(path)
 else await img.jpeg({quality:q,optimiseCoding:true,chromaSubsampling:'4:4:4'}).toFile(path)
 console.log(path, ((await fs.stat(path)).size/1048576).toFixed(2)+' MB')
}
const bodies={ earth:"earth.jpg", moon:"moon.tif", jupiter:"jupiter.jpg",io:"io.tif", europa:"europa.tif",ganymede:"ganymede.tif",callisto:"callisto.tif" }
for(const [id,file] of Object.entries(bodies)) {
 for(const w of [512,2048,4096,...(id==='earth'?[8192]:[])]) {
  const img = open(file,w)
  if(id==='moon') img.linear(.87,0)
  if(id==='jupiter') img.modulate({saturation:1.55}).linear(1.09,-16)
  await encode(img,id+w,w===512?82:w<=2048?91:87)
 }
}
for(const w of [2048,4096,8192]){
 await encode(open('clouds.jpg',w).greyscale(),'clouds'+w,w===8192?90:92,'jpg')
}
for(const w of [2048,4096]){
 const raw = {width:w,height:w/2,channels:3}
 const [lights,water]=await Promise.all(['lights.jpg','water.tif'].map(f=>open(f,w).greyscale().raw().toBuffer()))
 const data=Buffer.alloc(raw.width*raw.height*3)
 for(let i=0;i<water.length;i++){
  data[3*i]=water[i]; data[3*i+1]=Math.min(255,255*Math.pow(lights[i]/255,0.65))
 }
 await encode(sharp(data,{raw}),'ocean'+w,94)
}
await encode(open('sky.png',3072),'milkyway',93)
const mask=await open('water.tif',2048).greyscale().raw().toBuffer()
const packed=Buffer.alloc(mask.length/8)
for(let i=0;i<mask.length;i++) if(mask[i]>128)packed[i>>3]|=1<<(i&7)
await fs.writeFile('public/maps/coast.bin',packed)
