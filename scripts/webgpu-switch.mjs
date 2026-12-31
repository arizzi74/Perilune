import {pilot} from './browser.mjs'
import {strict as assert} from 'node:assert'

const touch=!!process.env.MOBILE
process.env.OPTICS='ultra'
process.env.SILENT='1'
const {browser,p,base,errors,shot}=await pilot({width:touch?390:858,height:touch?774:550,local:!process.env.TEST_BASE,touch,quality:'low'})
try{
 p.setDefaultTimeout(200000)
 p.on('console',m=>{if(m.type()==='warning')console.log(m.text().slice(-440))})
 await p.addInitScript(()=>{
  const canvas=HTMLCanvasElement.prototype,ctx=canvas.getContext
  window.api=[]
  const adapter=navigator.gpu.requestAdapter.bind(navigator.gpu)
  navigator.gpu.requestAdapter=async options=>{
   const start=performance.now()
   const result=await adapter(options)
   console.warn('Adapter reply',Math.round(performance.now()-start),'ms',!!result)
   return result
  }
  canvas.getContext=function(name,...args){
   if(['webgpu','webgl2','webgl'].includes(name))window.api.push(name)
   return ctx.call(this,name,...args)
  }
 })
 await p.goto(base+'?renderer=webgpu&start=lich',{waitUntil:'domcontentloaded'})
 const open=async target=>p.locator(target).filter({visible:true}).first()[touch?'tap':'click']()
 await p.locator('#boot').waitFor({state:'detached'})
 await open('[data-action="settings"]')
 await open('#graphics-stats summary')
 await p.evaluate(()=>document.querySelector('#graphics-stats').scrollIntoView({block:'center'}))
 const read=async native=>{
  await p.waitForFunction(native=>{
   const text=id=>document.getElementById(id)?.textContent||''
   const gpu=!!document.querySelector('#optical-image:not([hidden])')
   return gpu===native&&text('render-api').includes(native?'WebGPU':'WebGL 2')&&text('render-size').includes('×')&&
    text('render-fps').includes('fps')&&(!native||document.querySelector('#render-time-row').hidden||text('render-time').endsWith(' ms'))
  },native).catch(async error=>{
   console.log('Renderer state',await p.evaluate(()=>({mode:document.querySelector('#optics')?.value,
    panel:document.querySelector('#graphics-stats')?.innerText,api,reason:window.view?.optics.reason,
    pipelines:window.view?.optics.extra?.draw.shaders.count,status:window.view?.optics.status})))
   throw error
  })
  const data=await p.evaluate(()=>({api:[...api],place:document.getElementById('location-name').innerText,
   panel:document.querySelector('#graphics-stats').innerText,elapsed:document.getElementById('elapsed').textContent,
   indicators:document.querySelectorAll('#optical-image').length}))
  assert.equal(data.indicators,native?1:0)
  assert.match(data.place,/Lich/)
  console.log(data)
  return data
 }
 const first=await read(true)
 assert.deepEqual(first.api,['webgpu'])
 await shot('webgpu/switch-'+(touch?'phone':'desktop'))
 await p.selectOption('#optics','cinema')
 const second=await read(false)
 assert.deepEqual(second.api,['webgpu','webgl2'])
 await p.selectOption('#optics','ultra')
 console.log('Selected WebGPU',await p.evaluate(()=>document.querySelector('#optics').value))
 const third=await read(true)
 assert.deepEqual(third.api,['webgpu','webgl2','webgpu'])
 assert.notEqual(first.elapsed,third.elapsed)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
