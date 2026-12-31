// Fly a complete descent and ascent with the deployed controls and the normal flight clock.
import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'

const world=process.env.WORLD||'mann'
const name={miller:'Miller',mann:'Mann',edmunds:'Edmunds'}[world]
assert.ok(name)
const touch=!!process.env.MOBILE
const width=+process.env.W||(touch?390:980),height=+process.env.H||(touch?844:630)
const {browser,p,errors,shot}=await pilot({width,height,touch,quality:process.env.Q||'low'})
p.setDefaultTimeout(180000)
const hit=async selector=>{
 const el=p.locator(selector).filter({visible:true}).first()
 await (touch?el.tap():el.click())
}
const cmd=a=>hit('[data-action="'+a+'"]')
const until=(phase,timeout=900000)=>p.waitForFunction(label=>document.querySelector('#location-name')?.textContent===label,name+' '+phase,{timeout})
const capture=async step=>{
 await shot('surface-'+world+'-'+width+'-'+step)
 console.log(step,await p.locator('#location-name').innerText(),await p.locator('#alt').innerText(),await p.locator('#alt-unit').innerText())
}
const plan=async()=>{
 await p.waitForSelector('#forecast b')
 assert.match(await p.locator('#forecast').innerText(),/km\/s/)
}
try{
 const response=await p.goto('https://iaiabox.modo2.org/space?start='+world,{waitUntil:'domcontentloaded'})
 assert.equal(response.status(),200)
 await p.waitForSelector('#boot',{state:'detached'})
 await until('orbit')
 assert.ok(await p.evaluate(()=>!window.flight&&!window.controls?.action))
 await hit('#target')
 await cmd('maneuver/land')
 await plan()
 await cmd('engage')
 await p.waitForFunction(()=>document.querySelector('#route-label')?.textContent==='Disengage')
 await until('entry')
 await p.waitForSelector('#approach:visible')
 await capture('entry')
 await p.waitForSelector('#approach.under-chute:visible',{timeout:1500000})
 await capture('drogues')
 await p.waitForFunction(()=>{
  const h=Number(document.querySelector('#alt')?.textContent.replaceAll(',',''))
  const unit=document.querySelector('#alt-unit')?.textContent
  return h*(unit==='km'?1000:1)<2100
 },null,{timeout:300000})
 await capture('mains')
 await until('surface')
 assert.equal(await p.locator('#route-label').textContent(),'Launch')
 if(world==='miller')assert.match(await p.locator('#program-stage').innerText(),/Next crest in /)
 await capture('surface')
 if(world==='mann'){
  await hit('#ice-look')
  await p.waitForSelector('#restore')
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
  await capture('frozen-sky')
  await hit('#restore')
  await p.waitForSelector('#ice-look')
 }
 await hit('#entry-record')
 await p.waitForSelector('#plot-reading')
 await capture('chart')
 await cmd('close')
 await hit('#target')
 await plan()
 await cmd('launch')
 await until('entry')
 await capture('lift')
 await until('orbit')
 await p.waitForFunction(()=>document.querySelector('#route-label')?.textContent==='Autopilot',null,{timeout:900000})
 await capture('orbit')
 assert.deepEqual(errors,[])
 console.log(name+' surface round trip passed.')
}finally{await browser.close()}
