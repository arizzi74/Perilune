import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'

const sizes=[[320,568],[360,640],[390,844],[740,960],[760,1024],[768,1024],
 [568,320],[667,375],[844,390],[915,412]]
const {p,browser,base,errors}=await pilot({width:320,height:568,local:true,touch:true,quality:'low'})
try{
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.emulateMedia({reducedMotion:'reduce'})
 await p.goto(base+'?vehicle=galactica&start=earth',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.hud&&window.controls&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 await p.evaluate(async()=>{
  // The HUD is real. Avoid resizing the idle WebGL framebuffer at every breakpoint.
  window.view.resize=()=>{}
  document.getElementById('space').style.visibility='hidden'
  await document.fonts.ready
 })
 async function check(){
  const failures=[]
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height})
   const result=await p.evaluate(()=>{
    const {flight:f,hud,controls}=window
    const pod=document.querySelector('#carrier-tools'),toast=document.querySelector('#toast')
    const issues=[]
    const bounds=el=>{
     const r=el.getBoundingClientRect()
     return [r.left,r.top,r.right,r.bottom].map(Math.round).join(',')
    }
    const visible=el=>el.offsetWidth&&el.offsetHeight&&getComputedStyle(el).visibility==='visible'
    const hit=el=>{
     const r=el.getBoundingClientRect()
     for(const x of [r.left+12,r.left+r.width/2,r.right-12])for(const y of [r.top+6,r.top+r.height/2,r.bottom-6]){
      const target=document.elementFromPoint(x,y)
      if(!el.contains(target))return 'blocked by '+(target?.id||target?.outerHTML.slice(0,32))
     }
    }
    function inspect(label,action){
     hud.update(true)
     const report=msg=>issues.push(label+' ['+bounds(pod)+'] '+msg)
     if(!visible(pod))return report('hidden')
     const r=pod.getBoundingClientRect()
     for(const el of document.querySelectorAll('#metrics, #throttle, #met, #rolls, #stick, #clock-link, #flight-program, #toast, #touch-thrust, #command')){
      const b=el.getBoundingClientRect()
      if(visible(el)&&r.left<b.right&&r.right>b.left&&r.bottom>b.top&&r.top<b.bottom)
       report('overlaps '+el.id+' ['+bounds(el)+']')
     }
     const blocked=hit(pod)
     if(blocked)report(blocked)
     if(action){
      pod.click()
      const button=document.querySelector('#panel .pod-controls [data-action="'+action+'"]')
      if(!button||button.disabled||!visible(button))report(action+' unavailable')
      else{
       button.scrollIntoView({block:'center',behavior:'instant'})
       const failed=hit(button)
       if(failed)report(action+' '+failed+' ['+bounds(button)+']')
      }
      controls.panels.close()
     }
    }
    f.reset('earth','galactica');toast.hidden=true
    inspect('coast','deploy-lander')
    f.paused=true;inspect('paused','deploy-lander')
    f.deployLander();inspect('paused deploy toast')
    toast.hidden=true;inspect('paused board','recover-lander')
    f.paused=false;toast.hidden=false;inspect('deploy toast')
    toast.hidden=true;inspect('board','recover-lander')
    f.s.p.x+=250000
    inspect('far','rendezvous')
    f.paused=true;inspect('paused far','rendezvous')
    f.reset('miller','galactica');toast.hidden=true
    inspect('compare clocks')
    return issues
   })
   if(result.length)failures.push([width+'x'+height,...result])
  }
  if(!failures.length)console.log('Passed '+sizes.length+' touch viewports')
  return failures
 }
 assert.deepEqual(await check(),[])
 const launchSizes=[...sizes,[375,667],[412,915],[1024,768],[1280,720],[1440,900]]
 await p.evaluate(()=>{flight.reset('earth','starship');controls.action('hangar')})
 const clipped=[]
 for(const [width,height] of launchSizes){
  await p.setViewportSize({width,height})
  const issues=await p.evaluate(async()=>{
   const warnings=[]
   for(const id of ['pl01','starship','galactica']){
    controls.panels.pickVehicle(id)
    const root=document.querySelector('#panel[data-kind=hangar]')
    await Promise.all([...root.querySelectorAll('img')].map(img=>img.decode()))
    const box=root.querySelector('.bay-details')
    if(box.scrollWidth>box.clientWidth+1)warnings.push(id+' horizontal overflow')
    for(const button of root.querySelectorAll('button')){
     if(!button.clientWidth&&(button.id==='panel-stop'||button.classList.contains('bay-specs')))continue
     const r=button.getBoundingClientRect()
     const hit=document.elementFromPoint(r.left+r.width*.5,r.top+r.height*.5)
     if(!button.contains(hit)||r.bottom>innerHeight+.5||r.top<-.5||r.left<-.5||r.right>innerWidth+.5){
      warnings.push(id+' '+button.dataset.action+' unreachable')
     }
    }
    if(root.querySelector('.bay-actions p').getBoundingClientRect().bottom>innerHeight+.5)warnings.push(id+' flight warning cut off')
    box.scrollTop=box.scrollHeight
    const last=box.querySelector('.bay-note').getBoundingClientRect()
    if(last.bottom>box.getBoundingClientRect().bottom+1)warnings.push(id+' final note unreachable')
    box.scrollTop=0
   }
   return warnings
  })
  if(issues.length)clipped.push([width+'x'+height,...issues])
  if(process.env.SHOTS&&[320,568,390,844,1280].includes(width))await p.screenshot({path:'checks/launch-'+width+'.png'})
 }
 assert.deepEqual(clipped,[])
 console.log('All three launch choices, ship controls and specifications accessible on '+launchSizes.length+' layouts')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
