// Start Vite on port 5178, then run node scripts/capture-environment.mjs.
// --preview writes six small framing stills per shot. Pass one or more
// shot names to restrict a run. --resume reuses already rendered frames.
// CHROMIUM may point to a local Chromium or chrome-headless-shell binary.
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {mkdir,rename,rm,rmdir,writeFile} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {homedir} from 'node:os'
import {strict as assert} from 'node:assert'
import {encodeCapture} from './encode-capture.mjs'

const args=process.argv.slice(2)
const preview=args.includes('--preview'),resume=args.includes('--resume')
const names=args.filter(s=>!s.startsWith('--'))
const base=new URL(args.find(s=>s.startsWith('--base='))?.slice(7)??'http://127.0.0.1:5178/space/')
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname),'Use a local Vite server')
const out=resolve(args.find(s=>s.startsWith('--out='))?.slice(6)??'checks/environment/clips')
const fps=24,total=5*fps,width=preview?640:1280,height=width*9/16
const keyFrames=new Set([0,24,48,60,90,total-1])
const frames=preview?[...keyFrames]:Array.from({length:total},(_,i)=>i)
const ease=t=>t*.41+t*t*(3-2*t)*.59
const shots={
 solar(t){
  const u=ease(t)
  return {id:'cme',time:485+2850*t,zoom:3.37*(1.025/3.37)**u,yaw:-.36+.495*u,pitch:-.052+.111*u}
 },
 comet(t){
  const u=ease(t)
  return {id:'67p',fraction:.212+.502*t,zoom:1.034-.117*u,yaw:-.072+.151*u,pitch:.055-.137*u}
 },
 kilonova(t){
  // Ease the rate near contact so the shrinking orbit is sampled
  // smoothly at 24 fps. Continue through the expanding ejecta.
  const k=.443
  const fraction=t<=k?.42-.214*(1-t/k)**1.53:.42+.352*(t-k)/(1-k)
  return {id:'kilonova',fraction,zoom:1.51-.617*ease(t),yaw:.093+.103*t,pitch:.281-.222*ease(t)}
 },
 eagle(t){
  const u=ease(t)
  return {id:'eagle',fraction:.118+.623*t,zoom:1.13-.224*u,yaw:-.023+.041*u,pitch:-.008+.097*u}
 }
}
const order=names.length?names:Object.keys(shots)
for(const name of order)assert.ok(Object.hasOwn(shots,name),'Unknown shot '+name)
await mkdir(join(out,'stills'),{recursive:true})
const local=join(homedir(),'.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux-arm64/chrome-headless-shell')
const executablePath=[process.env.CHROMIUM,chromium.executablePath(),local].find(p=>p&&existsSync(p))
const browser=await chromium.launch({executablePath,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--ignore-gpu-blocklist']})
try{
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
 const faults=[]
 page.on('pageerror',error=>faults.push(error.message))
 page.on('console',message=>{if(message.type()==='error')faults.push(message.text())})
 page.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url())})
 const url=new URL('observatory-capture.html',base)
 await page.route(url.href,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><canvas></canvas>'}))
 await page.goto(url.href)
 await page.evaluate(async()=>{
  const [{EventStage},{paths,activityEvents,archive,eventTime}]=await Promise.all([
   import('./src/expedition/events/stage.ts'),import('./src/expedition/events/model.ts')
  ])
  const entries=[...paths,...archive,...activityEvents(0)]
  const canvas=document.querySelector('canvas')
  const stage=new EventStage(canvas,()=>{},message=>{throw Error(message)})
  stage.resize(innerWidth,innerHeight)
  if(canvas.width!==innerWidth||canvas.height!==innerHeight)throw Error('Incorrect capture dimensions')
  window.draw=({id,time,fraction,yaw,pitch,zoom},read)=>{
   const event=entries.find(x=>x.id===id)
   stage.draw(event,time??eventTime(event,fraction),{yaw,pitch,zoom,other:false},false)
   if(canvas.getContext('webgl2').isContextLost())throw Error('Context lost')
   if(read)return canvas.toDataURL('image/png').split(',')[1]
  }
  window.loaded=id=>(id!=='67p'||!!stage.encounters?.nucleus)&&(!stage.skyMap||!!stage.skyMap.image)
  window.disposeStage=()=>stage.dispose()
 })
 for(const name of order){
  const shot=shots[name],settings=shot(0)
  const folder=join(out,'frames-'+name)
  if(!preview)await mkdir(folder,{recursive:true})
  const started=Date.now()
  console.log(new Date().toISOString(),name,'warming renderer')
  await page.evaluate(settings=>window.draw(settings,false),settings)
  await page.waitForFunction(id=>window.loaded(id),settings.id,{timeout:180000})
  for(const i of frames){
   const key=String(i).padStart(4,'0'),path=join(folder,key+'.png')
   if(!preview&&resume&&existsSync(path))continue
   const frame=await page.evaluate(settings=>window.draw(settings,true),shot(i/(total-1)))
   assert.deepEqual(faults,[])
   const png=Buffer.from(frame,'base64')
   assert.equal(png.readUInt32BE(16),width)
   assert.equal(png.readUInt32BE(20),height)
   if(!preview){
    await writeFile(path+'.part',png)
    await rename(path+'.part',path)
   }
   if(keyFrames.has(i))await writeFile(join(out,'stills',name+'-'+key+(preview?'-preview':'')+'.png'),png)
   if(preview||!(i%12)||i===total-1)console.log(name,key,'elapsed',((Date.now()-started)/1000).toFixed(1)+'s')
  }
  if(!preview){
   await encodeCapture({width,height,folder,total,fps,video:join(out,name+'.mp4')})
   if(!args.includes('--keep-frames')){
    await Promise.all(frames.map(i=>rm(join(folder,String(i).padStart(4,'0')+'.png'),{force:true})))
    await rmdir(folder).catch(error=>{if(error.code!=='ENOTEMPTY')throw error})
   }
  }
 }
 await page.evaluate(()=>window.disposeStage())
}finally{await browser.close()}
