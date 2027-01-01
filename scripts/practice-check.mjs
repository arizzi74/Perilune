// Exercise all five links from the lesson like an ordinary pilot, including
// startup, playback controls, keyboard shortcuts and entry trace access.
import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {pilot} from './browser.mjs'
import {chapters} from '../src/tour/lesson.ts'
const local=process.env.LOCAL==='1',phone=process.env.MOBILE!=='0',engine=process.env.TEST_ENGINE||'chromium'
const env=local?'dev':process.env.TEST_BASE?'stage':'public'
const {browser,p,base,errors,shot}=await pilot({width:phone?390:1310,height:phone?844:788,touch:phone,local,quality:'low'})
const path='practice/'+env+'-'+engine+(phone?'-touch':'-desktop')
mkdirSync('checks/practice',{recursive:true})
const times=['00:00:55','00:27:57','00:32:39','00:38:13','00:42:08']
const labels=['Retrograde burn','Atmospheric entry','Peak heating','Main parachutes','Pacific splashdown']
const start=Date.now(),log=(...a)=>console.log(Math.round((Date.now()-start)/100)/10+' s',...a)
const action=s=>p.locator(s)[phone?'tap':'click']()
const only=process.env.PHASES?.split(' ')||[]
const api=[],soil=[]
try{
 p.setDefaultTimeout(155000)
 p.on('request',r=>{if(/\/api\//.test(new URL(r.url()).pathname))api.push(r.url());if(/\/maps\/(?:lunar|stone)\.webp/.test(r.url()))soil.push(r.url())})
 for(const [index,c] of chapters.slice(3).entries()){
  const phase=c.route.split('=')[1]
  if(only.length&&!only.includes(phase))continue
  const prefix=path+'-'+phase
  await p.goto(base+'?practice='+phase,{waitUntil:'domcontentloaded'})
  await p.locator('#boot').waitFor({state:'detached'})
  await p.locator('#practice-start').waitFor()
  const state=await p.evaluate(()=>{
   const el=s=>document.querySelector(s),button=el('#practice-start')
   const rect=button.getBoundingClientRect()
   return {
    active:button.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)),
    paused:el('#pause').dataset.status,name:el('#program-stage').textContent,
    arrived:el('#elapsed').textContent,stop:el('#stop-ap').hidden,
    width:el('#flight-program').scrollWidth-el('#flight-program').clientWidth
   }
  })
  log(phase,state.arrived,state.name,state.width+'px overflow')
  assert.equal(state.name,labels[index]);assert.equal(state.paused,'true')
  assert.ok(state.active&&state.stop&&state.width<=1,JSON.stringify(state))
  const seconds=s=>s.split(':').reduce((n,k)=>Number(k)+60*n,0)
  assert.ok(Math.abs(seconds(state.arrived)-seconds(times[index]))<=1)
  await shot(prefix)
  assert.equal(await p.locator('#elapsed').textContent(),state.arrived)
  if(!phone&&index===1)await p.keyboard.press('p')
  else await action('#practice-start')
  await p.locator('#stop-ap').waitFor()
  await p.locator('#practice-start').waitFor({state:'hidden'})
  await p.waitForFunction(t=>document.querySelector('#elapsed').textContent!==t,state.arrived)
  if(phase==='landing'){
   await p.locator('#program-stage').filter({hasText:/splashdown/i}).waitFor({timeout:520000})
   await shot(prefix+'-sea')
   await action('#entry-record')
   await p.locator('#plot-line').waitFor({state:'attached'})
   await action('#plot-hottest')
   const heat=await p.locator('#plot-reading').textContent()
   assert.match(heat,/kW/)
   assert.ok(Math.abs(parseFloat(heat)-455)<4,heat)
   await action('#plot-heaviest')
   const load=await p.locator('#plot-reading').textContent()
   assert.ok(Math.abs(parseFloat(load)-4.35)<.2,load)
   await shot(prefix+'-trace')
   const [file]=await Promise.all([p.waitForEvent('download'),action('#plot-export')])
   await file.saveAs('checks/'+prefix+'.csv')
   log('Recovered and reviewed the entry record',heat,load)
  }else{
   await action('#pause')
   await p.locator('#pause[data-status="true"]').waitFor()
   assert.equal(await p.locator('#practice-start').isVisible(),false)
   // Allow the background forecast worker to finish loading before
   // navigating away, particularly under WebKit's software renderer.
   await p.waitForLoadState('networkidle')
  }
 }
 assert.deepEqual(errors,[]);assert.deepEqual(api,[]);assert.deepEqual(soil,[])
 log('PASS lesson flight links')
}catch(e){
 await shot(path+'-issue').catch(()=>{})
 throw e
}finally{await browser.close()}
