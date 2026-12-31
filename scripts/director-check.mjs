import {pilot} from './browser.mjs'
import {execFileSync} from 'node:child_process'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const mobile=process.env.MOBILE==='1'
const native=process.env.OPTICS==='ultra'
const {p,errors,browser,base,shot}=await pilot({width:mobile?390:1016,height:mobile?844:572,touch:mobile,local:true,quality:'low'})
const path='director/'+(native?'native-':'')+(mobile?'portrait':'flight')
mkdirSync('checks/director',{recursive:true})
const press=key=>p.locator('[data-film="'+key+'"]').first()[mobile?'tap':'click']({timeout:native?120000:20000})
const tick=(dt=.033)=>p.evaluate(dt=>controls.exp.tick(dt),dt)
const ready=()=>p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 if(native)p.setDefaultTimeout(220000)
 await p.goto(base+'?start=io'+(native?'&renderer=webgpu':''),{waitUntil:'domcontentloaded'})
 await ready()
 const before=await p.evaluate(()=>{
  for(let i=0;i<165;i++){flight.advance(.1);controls.exp.studio.tape.record(flight,.1)}
  controls.action('replay');controls.exp.tick(.05)
  return [flight.time,...flight.s.p.toArray()]
 })
 await press('lens/3');await tick()
 await shot(path+'-replay')
 await press('play')
 await p.locator('#film-position').fill('9.5')
 await tick()
 assert.equal(await p.evaluate(()=>controls.exp.studio.at),9.5)
 await press('grid')
 if(process.env.UHD)await press('size')
 await press('photo')
 await p.waitForSelector('#film-download')
 await p.locator('#film-image img').evaluate(image=>image.decode())
 if(native)assert.ok(await p.evaluate(()=>view.optics.native&&!view.gl))
 const spec=await p.evaluate(()=>[document.querySelector('#film-image img').naturalWidth,document.querySelector('#film-image img').naturalHeight,controls.exp.studio.capture.result.file.size])
 console.log('Photo',spec)
 assert.ok(spec[2]>50000)
 assert.equal(Math.max(spec[0],spec[1]),process.env.UHD?3840:1920)
 await shot(path+'-photo')
 const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#film-download').click()])
 await download.saveAs('checks/'+path+'-still.png')
 await press('dismiss')
 await press('grid')
 await press('play')
 await tick()
 if(await p.evaluate(()=>controls.exp.studio.capture.canRecord)){
  await press('clip')
  for(let n=0;n<17;n++){
   await tick(.12)
   // Make test frames reach the GPU before stopping the encoder.
   await p.evaluate(async()=>{
    if(view.optics.native){await view.optics.extra.device.queue.onSubmittedWorkDone();return}
    const gl=view.renderer.getContext();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
   })
   await p.waitForTimeout(96)
   if(n%7===0)console.log(await p.evaluate(()=>{const s=controls.exp.studio;return [s.at,s.play,s.capture.seconds,s.capture.rolling,s.capture.byteLength]}))
  }
  await press('clip')
  await p.waitForSelector('#film-download')
  const [clip]=await Promise.all([p.waitForEvent('download'),p.locator('#film-download').click()])
  const filename='checks/'+path+'-video.'+clip.suggestedFilename().split('.').pop()
  await clip.saveAs(filename)
  console.log('Saved',filename,await p.locator('#film-spec').innerText())
  const decoded=Number(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=nb_read_frames','-of','csv=p=0',filename]))
  console.log('Decoded video frames',decoded)
  assert.ok(decoded>=6)
  await press('dismiss')
 }
 await press('exit')
 const after=await p.evaluate(()=>[flight.time,...flight.s.p.toArray()])
 assert.deepEqual(before,after)
 assert.deepEqual(errors,[])
 console.log('Live orbit preserved')
}finally{await browser.close()}
