import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'

// Exercise the public flight controls under a live render loop. The counters
// track application-created WebGL objects without retaining the objects.
const {browser,p,base,errors}=await pilot({width:390,height:844,quality:process.env.Q||'auto',touch:true,local:!!process.env.LOCAL})
const url=new URL(base)
url.searchParams.set('vehicle','galactica')
url.searchParams.set('start','moon')
const tap=async selector=>p.locator(selector).filter({visible:true}).first().tap()
const menu=()=>tap('#carrier-tools')
const action=a=>tap('#panel [data-action="'+a+'"]')
async function settle(){
 await p.waitForFunction(()=>document.querySelector('#toast').hidden)
 await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
}
async function status(loop,landing){
 const d=await p.evaluate(()=>({type:document.querySelector('#carrier-label').textContent,live:window.objects,loss:window.loss,gl:!!window.WebGL2RenderingContext}))
 console.log(loop,d.type,JSON.stringify(d.live))
 assert.equal(d.gl,true)
 assert.equal(d.loss,0)
 assert.equal(d.type==='Flight pod',!landing)
 return d.live
}
try{
 await p.addInitScript(()=>{
  window.loss=0;window.objects={}
  document.addEventListener('webglcontextlost',()=>window.loss++,true)
  const proto=WebGL2RenderingContext.prototype
  for(const kind of ['Texture','Program','Buffer','VertexArray','Renderbuffer','Framebuffer']){
   const set=new WeakSet()
   window.objects[kind]=0
   const c=proto['create'+kind],d=proto['delete'+kind]
   proto['create'+kind]=function(...args){
    const object=c.call(this,...args)
    if(object&&!set.has(object)){set.add(object);window.objects[kind]++}
    return object
   }
   proto['delete'+kind]=function(object){
    if(set.delete(object))window.objects[kind]--
    return d.call(this,object)
   }
  }
 })
 await p.goto(url.href,{waitUntil:'domcontentloaded'})
 await p.waitForSelector('#carrier-tools')
 await p.waitForSelector('#boot',{state:'detached'})
 await settle()
 let start
 for(let cycle=1;cycle<=6;cycle++){
  await status(cycle,false)
  await menu()
  await action('deploy-lander')
  await settle()
  await status(cycle,true)
  await menu()
  await action('dock-guide')
  await settle()
  assert.equal(await p.locator('#attitude-mode').textContent(),'Docking')
  assert.equal(await p.locator('#carrier-label').textContent(),'Ready to board')
  await tap('.nav-globe')
  await action('recover-lander')
  await settle()
  if(cycle===2)start=await status('baseline',false)
 }
 const final=await status('final',false)
 for(const name in final)assert.ok(final[name]<=start[name]+2,name)
 assert.deepEqual(errors,[])
 console.log('Six consecutive transfers through the docking display passed without cumulative GPU resource growth')
}finally{await browser.close()}
