import sharp from 'sharp'
for(const [id,file] of [['stone','rock_ground'],['lunar','moon_meteor_01']]){
 const w=1536
 async function layer(key,n=3){let img=sharp('raw/'+file+'_'+key+'.jpg').resize(w);if(n===1)img=img.greyscale();return img.raw().toBuffer()}
 const [rgb,ao,norm]=await Promise.all([layer('diff',1),layer('ao',1),layer('nor_gl')])
 const data=Buffer.alloc(w*w*3)
 for(let i=0;i<w*w;i++){
  data[3*i]=norm[i*3];data[3*i+1]=norm[i*3+1]
  data[3*i+2]=Math.min(255,Math.round((rgb[i]*(id==='lunar'?1.1:1.32))*Math.pow(ao[i]/255,1.3)))
 }
 await sharp(data,{raw:{width:w,height:w,channels:3}}).webp({quality:91}).toFile('public/maps/'+id+'.webp')
}
