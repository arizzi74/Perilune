import {pilot} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'

// The launch renderer in an isolated Vite scene. No network assets.
const mobile=process.env.MOBILE==='1'
const {p,browser,base,errors}=await pilot({local:true,touch:mobile})
const path='checks/stack/'+(process.env.TEST_ENGINE||'chromium')+(mobile?'-mobile':'')
try{
 await mkdir(path,{recursive:true})
 await p.route('**/space/__stack',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
 await p.goto(base+'__stack')
 const names=await p.evaluate(async mobile=>{
  const {review}=await import('/space/scripts/stack-review.ts')
  window.review=review(mobile)
  return window.review.names
 },mobile)
 for(const name of process.argv.length===2?names:process.argv.slice(2)){
  if(!names.includes(name))throw Error('Unknown take '+name)
  const {image,...stats}=await p.evaluate(id=>window.review.draw(id),name)
  if(errors.length||stats.gl)throw Error('Rendering failed, GL '+stats.gl)
  const out=path+'/'+name+'.jpg'
  await writeFile(out,Buffer.from(image.split(',')[1],'base64'))
  console.log(out,JSON.stringify(stats))
 }
 const memory=await p.evaluate(()=>window.review.finish())
 console.log('After disposal',memory)
 if(memory.geometries||memory.textures||errors.length)throw Error('Undisposed mesh or texture')
}finally{await browser.close()}
