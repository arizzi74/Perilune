import {studio} from './studio.mjs'
import {existsSync} from 'node:fs'
import {writeFile,mkdir,copyFile} from 'node:fs/promises'
import {surveyRegions,surveySystems,surveyIds,isSurveyStar} from '../src/sim/survey'
import {addedIds} from '../src/sim/solar'
import {irregular} from '../src/sim/terrain'
import {mapped} from '../src/view/cartography'
import sharp from 'sharp'

// Run with Vite listening on the local studio port. Compose the map globes,
// lookup icons and atlas photos with the actual flight renderer.
const {browser,p,errors}=await studio({width:860,height:520,quality:'low'})
const staging='checks/atlas-render'
const selection=process.argv.slice(2)
const size=+process.env.ATLAS_SIZE!||640
const rows=[...addedIds,...surveyIds].map(id=>({id,card:''})).concat(surveyRegions.map(card=>({
 id:(['proxima','betapic','betelgeuse','sirius','centauri','hr8799','teegarden'].includes(card)?surveySystems[card].focus:surveySystems[card].main) as typeof surveyIds[number],card
})))
const save=async(folder:string,name:string,data:Buffer)=>{
 const file=folder+'/'+name+'.webp'
 await writeFile(staging+'/'+file,data)
 if(!process.env.STAGE)await copyFile(staging+'/'+file,'public/'+file)
}
try{
 await mkdir(staging+'/globes',{recursive:true})
 await mkdir(staging+'/thumbs',{recursive:true})
 await p.route('**/thumbs/*.webp',r=>!existsSync('public/thumbs/'+r.request().url().split('/').pop())?r.fulfill({path:'public/mark.svg',contentType:'image/svg+xml'}):r.continue())
 await p.evaluate(()=>window.view.maps.resolveBasins())
 await p.waitForFunction(()=>window.view.maps.high.has('basins'))
 for(const {id,card} of rows){
  const key=card?card+'-sky':id
  if(selection.length&&!selection.includes(key))continue
  if(process.env.MISSING&&existsSync('public/thumbs/'+key+'.webp'))continue
  const star=isSurveyStar(id),rough=irregular(id)
  await p.evaluate(id=>{
   window.flight.reset(id)
   window.view.maps.focus(id,'high')
  },id)
  if(mapped(id))await p.waitForFunction(id=>window.view.maps.high.has(id)&&(id!=='venus'||window.view.maps.high.has('venusclouds')),id)
  const data=await p.evaluate(({id,card,star,rough,size})=>{
   const g=window.view,f=window.flight,r=g.renderer,cam=g.rig.camera
   const w=card?900:size,h=card?262:size
   r.setPixelRatio(1);r.setSize(w,h,false);r.setClearColor(0,0)
   g.rig.update(f,1)
   cam.aspect=w/h
   const {b,n}=f.d
   const eye=star?n.clone():f.e.sunDir(id)
   if(!star){
    const phi=({saturn:-.41,uranus:.83,neptune:-.28,triton:-.51,pluto:.52,pallas:-.89,charon:1.12,
      miranda:.72,ariel:.72,umbriel:.72,titania:.72,oberon:.72,eris:-.5,dysnomia:-.5} as Record<string,number>)[id]??.16
    eye.addScaledVector(b.pole,-eye.dot(b.pole)).normalize().applyAxisAngle(b.pole,id==='uranus'?.4:id==='charon'?Math.PI:.655).multiplyScalar(Math.cos(phi)).addScaledVector(b.pole,Math.sin(phi))
   }
   const distance=star?f.d.r:b.r*4.86
   cam.position.copy(eye).multiplyScalar(distance).sub(f.s.p)
   cam.up.copy(b.pole)
   cam.lookAt(cam.position.clone().addScaledVector(eye,-distance))
   const framing=card?(star?1.32:.93):star?1.134:rough?['itokawa','dimorphos'].includes(id)?1.34:1.15:1.034
   const tan=Math.tan(Math.asin(b.r/distance))*framing
   cam.fov=2*Math.atan(tan)*180/Math.PI
   cam.rotateZ(id==='uranus'?1.1:id==='saturn'?.345:id==='betapic'?.25:-.255)
   if(card){cam.rotateY(Math.atan(.50*cam.aspect*tan));cam.rotateX(.013)}
   cam.updateMatrixWorld();cam.updateProjectionMatrix()
   g.sky.update(f,cam,1,false,1,false)
   if(!card){
    if(star)for(const m of g.sky.planets.values())m.visible=false
    else for(const child of g.sky.scene.children)if(child!==g.sky.planets.get(id))child.visible=false
   }
   r.clear();r.render(g.sky.scene,cam)
   const globe=r.domElement.toDataURL('image/png').split(',')[1]
   if(!card&&id==='saturn'){
    const factor=2.65
    cam.fov=2*Math.atan(Math.tan(Math.asin(b.r/distance))*factor)*180/Math.PI
    cam.updateProjectionMatrix();g.sky.update(f,cam,1,false,1,false)
    for(const child of g.sky.scene.children)if(child!==g.sky.planets.get(id))child.visible=false
    r.clear();r.render(g.sky.scene,cam)
    return {globe,rings:r.domElement.toDataURL('image/png').split(',')[1]}
   }
   return {globe,rings:''}
  },{id,card,star,rough,size})
  if(errors.length)throw Error(errors.join('\n'))
  const raw=Buffer.from(data.globe,'base64')
  if(card){
   await save('thumbs',key,await sharp(raw).webp({quality:90}).toBuffer())
  }else{
   const pixels=await sharp(raw).ensureAlpha().raw().toBuffer()
   let area=0,light=0
   for(let j=0;j<size*size;j++){
    const i=4*j
    let a=255
    if(star){
     const x=2*((j%size)+.5)/size-1,y=2*(Math.floor(j/size)+.5)/size-1
     a=255*Math.max(0,Math.min(1,(.998-Math.hypot(x,y))/.117))
    }else if(!rough){
     const x=2*((j%size)+.5)/size-1,y=2*(Math.floor(j/size)+.5)/size-1
     a=255*Math.max(0,Math.min(1,(.992-Math.hypot(x,y))/.024))
     if(Math.max(pixels[i],pixels[i+1],pixels[i+2])<=1)a=0
    }else if(Math.max(pixels[i],pixels[i+1],pixels[i+2])<=1)a=0
    pixels[i+3]=a
    if(a>127)area++
    light+=pixels[i]+pixels[i+1]+pixels[i+2]
   }
   if(area<size*size*.14||light<18*size*size)throw Error('Insufficient globe coverage on '+id+' '+area+' '+light)
   const image=sharp(pixels,{raw:{width:size,height:size,channels:4}})
   await save('globes',key,await image.clone().resize(576).webp({quality:91}).toBuffer())
   if(data.rings){
    const rgba=await sharp(Buffer.from(data.rings,'base64')).ensureAlpha().raw().toBuffer()
    for(let i=0;i<rgba.length;i+=4)if(Math.max(rgba[i],rgba[i+1],rgba[i+2])<=1)rgba[i+3]=0
    await save('thumbs',key,await sharp(rgba,{raw:{width:size,height:size,channels:4}}).resize(144).webp({quality:94}).toBuffer())
   }else await save('thumbs',key,await image.resize(144).webp({quality:94}).toBuffer())
  }
  console.log(key)
 }
}finally{await browser.close()}
