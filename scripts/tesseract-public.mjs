// Exercise a real published flight with browser input. No authenticated API
// requests, test globals or simulator clock changes are needed.
import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'
const touch=!!process.env.MOBILE
const width=+process.env.W||(touch?390:980),height=+process.env.H||(touch?844:640)
const {browser,p,errors,shot,base}=await pilot({width,height,touch,quality:process.env.Q||'low'})
const title='live-tesseract-'+(process.env.TEST_ENGINE||'chromium')+'-'+width
const url=new URL(base)
url.searchParams.set('start','gargantua')
p.setDefaultTimeout(180000)
const hit=async selector=>{
 const el=p.locator(selector).filter({visible:true}).first()
 await (touch?el.tap():el.click())
}
const cmd=a=>hit('#panel [data-action="'+a+'"]')
const deck=a=>hit('#fall-deck .fall-actions [data-action="'+a+'"]')
const text=sel=>p.locator(sel).innerText()
// Let the GPU present the changed projection after a paused HUD update.
const present=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))))
const calls=[]
p.on('request',req=>{
 if(new URL(req.url()).pathname.includes('/api/voice'))calls.push(req.method())
})
p.on('websocket',()=>calls.push('WebSocket'))
try{
 const res=await p.goto(url.href,{waitUntil:'domcontentloaded'})
 assert.equal(res.status(),200)
 await p.waitForSelector('#boot',{state:'detached'})
 assert.ok(await p.evaluate(()=>!window.flight&&!window.controls?.action))
 assert.equal(await text('#location-name'),'Gargantua orbit')
 await hit('#hole-route')
 await p.waitForSelector('#panel[data-kind="horizon"]')
 assert.match(await text('#panel'),/tesseract/i)
 await cmd('begin-fall')
 await p.waitForSelector('#fall-hud')
 await p.waitForFunction(()=>document.querySelector('#rate').innerText==='1×')
 console.log('Free fall',await text('#fall-radius'))
 await deck('time')
 if(process.env.FULL_FALL){
  await cmd('playback/4')
  await p.waitForSelector('#fall-hud.inside')
  console.log('Crossed',await text('#fall-radius'))
 }else await cmd('skip-tesseract')
 await p.waitForSelector('#echo-tools')
 await p.waitForFunction(()=>parseFloat(document.querySelector('#echo-range').value)>3)
 console.log('Projection',await text('#fall-observer'))
 await hit('#pause')
 await hit('#echo-stops [data-action="echo/2"]')
 await p.waitForFunction(()=>document.querySelector('#echo-angle').innerText==='180°')
 assert.match(await text('#fall-observer'),/^Mann\b/i)
 await present()
 await shot(title+'-exterior')
 await hit('#fall-camera')
 await p.waitForFunction(()=>document.querySelector('#fall-camera span').textContent==='Outside')
 await p.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>/echoes\.webp/.test(r.name)&&r.responseEnd>0))
 await present()
 await shot(title+'-interior')
 await deck('fall-info')
 await cmd('computer')
 await p.locator('#chat-input').fill('Show Earth')
 await hit('#chat-send')
 await p.waitForFunction(()=>document.querySelector('#echo-angle').innerText==='0°')
 assert.match(await text('#fall-observer'),/^Earth\b/i)
 await deck('fall-info')
 await cmd('computer')
 await cmd('sample/Go outside')
 await p.waitForFunction(()=>document.querySelector('#fall-camera span').textContent==='Inside')
 await deck('scenario')
 await cmd('start/mann')
 await p.waitForFunction(()=>document.querySelector('#location-name').textContent==='Mann orbit')
 assert.ok(!await p.locator('#fall-hud').isVisible())
 assert.deepEqual(errors,[])
 assert.deepEqual(calls,[])
 console.log('PASS',title,'tesseract, cameras, local computer and restart at Mann with no voice calls')
}catch(e){
 await shot(title+'-failure').catch(()=>{})
 throw e
}finally{await browser.close()}
