// Dev-server regression. Present a 2x desktop canvas at the pilot's
// reported 2654 × 1490 resolution and exercise both attachment policies.
import {strict as assert} from 'node:assert'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

process.env.SILENT='1'
process.env.OPTICS='ultra'
const folder='checks/webgpu/detail'
await mkdir(folder,{recursive:true})
const {p,browser,base,errors}=await pilot({width:1327,height:745,pixelRatio:2,quality:'low',local:!process.env.TEST_BASE})
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a)
try{
 p.setDefaultTimeout(360000)
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=f=>f.name==='animate'?0:raf(f)
 })
 const url=new URL(base)
 url.search='renderer=webgpu&quality=high&vehicle=aurora&deep=andromeda&beyond=choir'
 log('Opening 2× preview')
 await p.goto(url.href,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot')&&window.controls?.exp?.beyond?.shown,null,{polling:200})
 const options=await p.evaluate(()=>{
  const read=()=>JSON.parse(localStorage.getItem('perilune.settings')).quality
  const states=[[view.quality,read()]]
  controls.save();states.push([view.quality,read()])
  controls.restoreSettings();states.push([view.quality,read()])
  return {states,canvas:[view.canvas.width,view.canvas.height],native:view.optics.ultraReady}
 })
 assert.deepEqual(options.states,Array.from({length:3},()=>['high','low']))
 assert.deepEqual(options.canvas,[2654,1490])
 assert.ok(options.native)
 async function render(mode){
  const [values,pixels]=await p.evaluate(async mode=>{
   const atlas=controls.exp.beyond,g=view.optics.extra,film=g.film
   if(mode==='legacy')film.transient=0
   if(mode!=='atlas'&&atlas.shown)atlas.close()
   const draw=()=>{
    if(atlas.shown){atlas.preview.paint=true;atlas.frame(.02)}
    else view.draw(flight,0)
   }
   await view.optics.warm(draw,250000)
   if(!view.optics.native||view.optics.holdingFrame)throw Error('Missing native image')
   const shot=view.optics.output.toDataURL('image/png').split(',')[1]
   await g.device.queue.onSubmittedWorkDone()
   return [{extent:[film.local.width,film.local.height],samples:film.local.samples,usage:film.multisampleUsage,
    flag:GPUTextureUsage.TRANSIENT_ATTACHMENT??0,shader:g.draw.surfaces,refine:film.params[7]},shot]
  },mode)
  const data=Buffer.from(pixels,'base64')
  await writeFile(folder+'/'+mode+'.png',data)
  const meta=await sharp(data).metadata()
  assert.deepEqual([meta.width,meta.height],[2654,1490])
  const stats=(await sharp(data).stats()).channels.slice(0,3)
  assert.ok(stats.every(c=>c.max>95&&c.stdev>3))
  assert.equal(values.samples,4)
  assert.ok(values.shader.includes('physical'))
  if(mode==='legacy'||!values.flag){
   const area=values.extent[0]*values.extent[1]
   assert.ok(area<=2300000&&area>2290000)
   assert.equal(values.refine,1)
   assert.equal(values.usage,0)
  }else{
   assert.deepEqual(values.extent,[2654,1490])
   assert.equal(values.usage,values.flag)
   assert.equal(values.refine,0)
  }
  log(mode,values)
 }
 await render('atlas')
 await p.screenshot({path:folder+'/choir-gate-ui.png'})
 await render('flight')
 await render('legacy')
 assert.deepEqual(errors,[])
 log('PASS 2× display, settings isolation, multisampling and reduced target fallback')
}finally{await browser.close()}
