import {studio} from './studio.mjs'
import sharp from 'sharp'
import {mkdir} from 'node:fs/promises'
const {browser,p,errors}=await studio({width:840,height:525})
const path=process.env.FLEET_FOLDER||'public/vehicles'
try{
 await mkdir(path,{recursive:true})
 const chosen=process.argv.slice(2)
 for(const id of ['pl01','selene','starship','galactica','viper','ornithopter','lighter','ixian']){
  if(chosen.length&&!chosen.includes(id))continue
  const data=await p.evaluate(async id=>{
   const {portrait}=await import('/space/scripts/fleet-portrait.ts')
   return portrait(window.view,id)
  },id)
  const buffer=Buffer.from(data.split(',')[1],'base64')
  const pic=sharp(buffer).trim({threshold:8})
  const folder=process.env.QA_DIR||'checks'
  await mkdir(folder,{recursive:true})
  await pic.clone().png().toFile(folder+'/portrait-'+id+'.png')
  await pic.resize({width:400}).webp({quality:94,alphaQuality:97}).toFile(path+'/'+id+'.webp')
  console.log('Rendered '+id)
 }
 if(errors.length)throw Error('Render failed')
}finally{await browser.close()}
