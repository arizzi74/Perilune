// Capture the same camera, shaders, hull and final optical pass used in flight.
// The application RAF is isolated so slow test machines can use a fixed clock.
import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
export async function renderCrossings({width,height,gl=false,ship='lyra',show=true},capture){
 process.env.SILENT='1';process.env.OPTICS=gl?'cinema':'ultra'
 const {p,browser,base,errors}=await pilot({width,height,local:true,quality:'high'})
 try{
  p.setDefaultTimeout(280000)
  p.on('console',e=>{if(/WebGL scene:|GPUValidationError|validation error|incompatible bind/i.test(e.text()))console.log(e.text().slice(-460))})
  await p.addInitScript(()=>{
   const raf=window.requestAnimationFrame
   window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  })
  await p.goto(base+'?renderer='+(gl?'cinema':'webgpu')+'&quality=high&vehicle='+ship,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
  const entries=await p.evaluate(async({width,height,gl,ship,show})=>{
   const {chapters}=await import('/space/src/expedition/spacetime/catalog.ts')
   const {SpacetimeStage}=await import('/space/src/expedition/spacetime/stage.ts')
   const g=window.view,o=g.optics
   g.size(width,height,1)
   const stage=new SpacetimeStage(g)
   stage.attach(ship)
   let last='',model=ship
   window.shoot=async({id,u,yaw=0,pitch=0,zoom=1,visible=show,vehicle=ship,dt=.033})=>{
    const setup=[id,vehicle,visible].join('/')
    if(vehicle!==model){
     stage.attach(vehicle)
     model=vehicle
    }
    const entry=chapters.find(c=>c.id===id)
    const frame=()=>stage.render({entry,u,withShip:visible,yaw,pitch,zoom},dt)
    if(!gl&&setup!==last){
     const from=o.frames
     for(let i=0;i<60;i++){
      await o.warm(frame,240000)
      if(o.frames>from&&!o.holdingFrame)break
      await new Promise(resolve=>setTimeout(resolve,35))
     }
     if(!o.native||o.holdingFrame||o.frames<=from)throw Error('Missing native frame '+id)
     const name='spacetime-'+id
     if(!o.extra.draw.surfaces.includes(name))throw Error('Expected '+name+', got '+o.extra.draw.surfaces.join(' '))
    }
    const before=o.frames
    frame()
    if(!gl&&(!o.native||o.holdingFrame||o.frames<=before))throw Error('Missing output '+id+' / '+u)
    last=setup
    const canvas=gl?g.canvas:o.output
    if(canvas.width!==width||canvas.height!==height)throw Error('Canvas resolution changed')
    return canvas.toDataURL('image/png').split(',')[1]
   }
   return chapters
  },{width,height,gl,ship,show})
  await capture(entries,async spec=>Buffer.from(await p.evaluate(o=>window.shoot(o),spec),'base64'))
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
