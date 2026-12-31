// Sweep the far inboard sail in the actual hangar. Look for large patches
// that brighten or darken for just one frame, away from moving silhouettes.
// Local Vite server on port 5178. WEBGL=1 checks the fallback renderer.
// PORT_SAIL=1 mirrors the motion. DEPLOY=1 opens both sails.
import {pilot} from './browser.mjs'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const gl=process.env.WEBGL==='1',backend=gl?'webgl':'webgpu'
const reference=process.env.REFERENCE
const folder=process.env.QA_DIR||'checks/lyra-'+backend
const portrait=process.env.FULL==='1'
const port=process.env.PORT_SAIL==='1',deploy=process.env.DEPLOY==='1'
const width=portrait?1440:320,height=portrait?900:200
const count=Number(process.env.FRAMES||100),start=Number(process.env.START||1.41)
const step=Number(process.env.STEP||.088/30)
process.env.SILENT='1'
if(!gl)process.env.OPTICS='ultra'
await mkdir(folder,{recursive:true})
const {p,browser,base,errors}=await pilot({width:1440,height:900,local:true,quality:'high'})
const history=[],results=[]
function analyze(a,b,c,frame){
 const radius=2
 let hot=0,biggest=0
 const mask=new Uint8Array(width*height)
 for(let y=radius;y<height-radius;y++)for(let x=radius;x<width-radius;x++){
  const i=y*width+x,v=b[i]
  let lo=Math.min(a[i],c[i]),hi=Math.max(a[i],c[i])
  if(v>=lo-27&&v<=hi+27)continue
  for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
   const j=i+dy*width+dx
   lo=Math.min(lo,a[j],c[j]);hi=Math.max(hi,a[j],c[j])
  }
  if(v<lo-27||v>hi+27){mask[i]=1;hot++}
 }
 for(let i=0;i<mask.length;i++)if(mask[i]){
  const open=[i]
  mask[i]=0
  for(let j=0;j<open.length;j++){
   for(let y=-1;y<2;y++)for(let x=-1;x<2;x++){
    const neighbor=open[j]+width*y+x
    if(mask[neighbor]){open.push(neighbor);mask[neighbor]=0}
   }
  }
  biggest=Math.max(biggest,open.length)
 }
 return {frame,hot,biggest}
}
try{
 p.setDefaultTimeout(280000)
 if(reference){
  const body=await readFile(reference,'utf8')
  await p.route('**/src/view/lyra.ts*',r=>r.fulfill({contentType:'text/javascript',body}))
 }
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?renderer='+(gl?'cinema':'webgpu')+'&quality=high&vehicle=lyra&hangar=1',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 await p.evaluate(async({width,height,portrait,gl,port,deploy})=>{
  const g=window.view,h=g.hangar,o=g.optics,cam=h.camera
  await document.fonts.ready
  if(!h.open||h.vehicle!=='lyra')throw Error('Incorrect hangar')
  g.size(width,height,1)
  h.rotate(false)
  h.testCoils=deploy;h.coils=+deploy
  const update=h.update.bind(h)
  // Isolate exactly the same part of the virtual film at every yaw.
  // Keep the original depth range, lens, lights, shadows and materials.
  h.update=(canvas,t)=>{
   h.last=0
   const frame=update(canvas,t)
   h.scene.updateMatrixWorld(true)
   cam.updateMatrixWorld()
   const wing=g.fleet.model('lyra').group.getObjectByName('Lyra '+(port?'port':'starboard')+' sail assembly')
   const centre=wing.position.clone().set(port?-75:75,4,-47).applyMatrix4(wing.matrixWorld)
   const d=cam.position.length(),scale=portrait?44:72
   const fullHeight=scale*2*d*Math.tan(cam.fov*Math.PI/360)/cam.zoom
   cam.setViewOffset(fullHeight,fullHeight,0,0,fullHeight,fullHeight)
   centre.project(cam)
   const x=portrait?0:Math.round(centre.x*fullHeight/2)
   const y=portrait?0:Math.round(-centre.y*fullHeight/2)
   cam.setViewOffset(fullHeight,fullHeight,(fullHeight-width)*.5+x,(fullHeight-height)*.5+y,width,height)
   return frame
  }
  window.sweepFrame=async yaw=>{
   h.yaw=port?-yaw:yaw
   const draw=()=>g.inspect(1000)
   if(gl)draw()
   else{
    const before=o.extra?.frames??0
    await o.warm(draw,240000)
    if(!o.native||o.holdingFrame||o.extra.frames<=before)throw Error('Expected native WebGPU hangar')
   }
   const output=gl?g.canvas:o.output
   if(output.width!==width||output.height!==height)throw Error('Unexpected framebuffer size '+output.width+'×'+output.height)
   return output.toDataURL('image/png').split(',')[1]
  }
 },{width,height,portrait,gl,port,deploy})
 for(let i=0;i<count;i++){
  const buffer=Buffer.from(await p.evaluate(yaw=>window.sweepFrame(yaw),start+step*i),'base64')
  if(i===0||process.env.SAVE==='1'||portrait)await writeFile(folder+'/'+String(i).padStart(4,'0')+'.png',buffer)
  if(!portrait){
   history.push(await sharp(buffer).greyscale().raw().toBuffer())
   if(history.length===3){
    results.push(analyze(...history,i-1))
    history.shift()
   }
  }
  if(i%30===0)console.log(backend,i,count)
 }
 assert.deepEqual(errors,[])
 if(results.length){
  const summary={backend,port,deploy,start,step,count,flashFrames:results.filter(x=>x.biggest>=9).length,
    largest:Math.max(...results.map(x=>x.biggest)),hotPixels:results.reduce((a,b)=>a+b.hot,0)}
  console.log(summary)
  await writeFile(folder+'/analysis.json',JSON.stringify({summary,results},null,1))
  if(!reference)assert.equal(summary.flashFrames,0,'Transient patches in the inner sail')
 }
}finally{await browser.close()}
