// Confirm the four guide URLs and the default Earth flight with no simulator hooks.
import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'
const touch=!!process.env.MOBILE
const {browser,p,errors,action,base}=await pilot({width:touch?375:940,height:touch?812:592,touch,quality:'low'})
p.setDefaultTimeout(180000)
const media=[]
p.on('request',r=>{if(/\.(mp4|pdf)(?:\?|$)/i.test(r.url()))media.push(r.url())})
try{
 for(const [id,body,alt] of [['gargantua','Gargantua','73.04'],['miller','Miller','285.0'],['mann','Mann','260.0'],['edmunds','Edmunds','300.0'],['unknown','Earth','420.0']]){
  const r=await p.goto(new URL('?start='+id,base).href,{waitUntil:'domcontentloaded'})
  assert.equal(r.status(),200)
  await p.waitForSelector('#boot',{state:'detached'})
  await p.waitForFunction(()=>document.querySelector('#elapsed')?.textContent!=='00:00:00')
  await p.locator('#pause').click()
  assert.equal(await p.locator('#location-name').textContent(),body+' orbit')
  const h=Number((await p.locator('#alt').innerText()).replaceAll(',',''))
  assert.ok(Math.abs(h-Number(alt))<(id==='unknown'?2:.1),id+' height '+h)
  assert.equal(await p.locator('#route-label').textContent(),'Autopilot')
  assert.equal(await p.locator('#fall-hud').isVisible(),false)
  assert.equal(await p.locator('#target-img').evaluate(img=>img.complete&&img.naturalWidth>0),true)
  if(id==='gargantua'){
   await action('camera')
   assert.match(await p.locator('#panel').innerText(),/Field of view[\s\S]*° × [\d.]+°/i)
   await action('close')
   await action('settings')
   const link=p.locator('#panel a[href$="gargantua.mp4"]')
   assert.equal(new URL(await link.getAttribute('href'),base).href,new URL('gargantua.mp4',base).href)
   assert.match(await link.innerText(),/26 seconds/)
   await action('close')
  }
  console.log(id,body,h)
 }
 assert.deepEqual(media,[],'The pilot guide and both films should only load on demand')
 assert.deepEqual(errors,[])
 console.log('Direct orbit links and fallback passed.')
}finally{await browser.close()}
