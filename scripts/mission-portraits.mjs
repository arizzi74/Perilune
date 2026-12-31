import {pilot} from './browser.mjs'
import sharp from 'sharp'
import {mkdir,chmod} from 'node:fs/promises'

// Render our actual vehicle meshes in an isolated studio, using local Vite.
const all=['iss','gateway','wheel','apollo','eagle','shuttle','dragon','soyuz','nuclear','modular','asterion','enterprise','aurora','lyra','pl01','starship','galactica']
const ids=process.argv.length>2?process.argv.slice(2):all
const {browser,p,base,errors}=await pilot({width:900,height:600,local:true})
try{
 await mkdir('public/vehicles',{recursive:true})
 await p.route('**/space/__mission-portraits',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
 await p.goto(base+'__mission-portraits')
 for(const id of ids){
  if(!all.includes(id))throw Error('Unknown model')
  const data=await p.evaluate(async id=>{
   const {preview}=await import('/space/scripts/mission-portraits.ts')
   return preview(id)
  },id)
  const station=all.indexOf(id)<3
  const buffer=Buffer.from(data.split(',')[1],'base64')
  const image=sharp(buffer)
  if(!station)image.trim({threshold:8})
  const file='public/vehicles/'+(station?'station-':'')+id+'.webp'
  await image.resize({width:station?700:400}).webp({quality:94,alphaQuality:97}).toFile(file)
  await chmod(file,0o644)
  console.log(file)
 }
 if(errors.length)throw Error('Rendering failed')
}finally{await browser.close()}
