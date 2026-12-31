// Take measurements and stills from the actual planner at 2× density so
// that the lesson can focus on the controls without enlarging the type.
import {pilot} from './browser.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const out='checks/burn/movie'
mkdirSync(out,{recursive:true})
const {p,errors,browser,base}=await pilot({width:1280,height:720,local:true,quality:'low',pixelRatio:2})
p.setDefaultTimeout(180000)
const pick=k=>p.locator('[data-burn="'+k+'"]')
const windowshot=async name=>{
 await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
 await p.mouse.move(0,0)
 await p.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
}
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?burn=raise',{waitUntil:'domcontentloaded'})
 await p.locator('#boot').waitFor({state:'detached'})
 await p.locator('#burn-planner[data-state=ready]').waitFor()
 await p.evaluate(()=>document.fonts.ready)
 await p.evaluate(()=>document.activeElement?.blur())
 await windowshot('plan')
 const entry=pick('preset/entry'),submit=pick('execute'),guide=p.locator('#bn-entry input')
 const m={entry:await entry.boundingBox()}
 await entry.click()
 await p.locator('#burn-planner[data-state=warning]').waitFor()
 assert.equal(await p.locator('#bn-along').inputValue(),'-135')
 assert.equal(await p.locator('#bn-delay').inputValue(),'60')
 assert.match(await p.locator('#bn-status').innerText(),/atmospher/i)
 m.along=await p.locator('#bn-along').boundingBox()
 m.pe=await p.locator('[data-value=post-pe]').boundingBox()
 m.box=await guide.boundingBox()
 m.guide=await p.locator('#bn-entry').boundingBox()
 m.plot=await p.locator('.bn-left').boundingBox()
 await windowshot('entry')
 await p.locator('.bn-left').screenshot({path:out+'/graph.png'})
 await guide.check()
 m.submit=await submit.boundingBox()
 await windowshot('guide')
 assert.equal(await submit.innerText(),'Review risk')
 await submit.click()
 assert.equal(await submit.innerText(),'Confirm burn')
 assert.deepEqual(await p.evaluate(()=>[flight.ap,flight.time,flight.s.throttle]),[false,0,0])
 await submit.filter({visible:true}).waitFor()
 await p.waitForFunction(()=>!document.querySelector('[data-burn=execute]').hasAttribute('aria-disabled'))
 m.commit=await submit.boundingBox()
 await windowshot('commit')
 await submit.click()
 await p.locator('#burn-planner').waitFor({state:'hidden'})
 assert.deepEqual(await p.evaluate(()=>[flight.ap,flight.guidance?.burnPlan?.order?.delay,flight.s.throttle]),[true,60,0])
 assert.deepEqual(errors,[])
 writeFileSync(out+'/targets.json',JSON.stringify(m,null,2))
 console.log(m)
}finally{await browser.close()}
