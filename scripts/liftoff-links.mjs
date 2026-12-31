// Follow each lesson link with browser input, including a direct chapter
// bookmark. Uses photo mode so entering a practice never requires video.
import {pilot} from './browser.mjs'
import {chapters} from '../src/tour/liftoff.ts'
import {checkpoints} from '../src/expedition/ascent/mission.ts'
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'

const mobile=process.env.MOBILE!=='0'
const {p,browser,base,errors,shot}=await pilot({width:mobile?390:1190,height:mobile?844:736,touch:mobile,quality:'low'})
const target=process.env.TEST_BASE?'stage':'public'
const out='tour/launch-'+target+'-'+browser.browserType().name()+(mobile?'-mobile':'-desktop')
mkdirSync('checks/'+out,{recursive:true})
const url=base.replace(/\/?$/,'/')+'tour.html?lesson=launch&quality=photo'
const events=[]
const t0=Date.now()
const hit=el=>mobile?el.tap():el.click()
const selected=process.env.SCENES?.split(/[, ]+/).map(Number)
try{
 p.setDefaultTimeout(155000)
 p.on('request',r=>{if(/\.mp4\b|\/api\/voice\//.test(r.url()))events.push(r.url())})
 p.on('websocket',s=>{if(s.url().includes('/api/'))events.push(s.url())})
 const header=p.locator('#ascent time')
 for(const {i,route,clip,title,action:label} of chapters){
  const n=i+1
  if(selected&&!selected.includes(n))continue
  const visit=await p.goto(url+'#'+n,{waitUntil:'domcontentloaded'})
  // WebKit can surface a revalidated cached copy on a later bookmark.
  assert.ok(visit.status()===200||visit.status()===304,'Lesson HTTP '+visit.status())
  const action=p.locator('a.action')
  await p.locator('[aria-current=true]').waitFor()
  assert.equal(await p.locator('#edition').inputValue(),'photo')
  assert.equal(await p.locator('#title').textContent(),title)
  assert.equal(await action.getAttribute('href'),route)
  assert.equal(await action.locator('span').textContent(),label)
  await hit(action)
  await p.locator('#ascent [data-pad=sound]').waitFor()
  await p.locator('#boot').waitFor({state:'detached'})
  assert.equal(new URL(p.url()).search,new URL(route,url).search)
  assert.equal(await p.locator('#voice-access').isVisible(),false)
  const text=await header.textContent()
  const m=/^T([−+])(\d+):(\d+\.\d)$/.exec(text)
  assert.ok(m,'Missing launch clock '+text)
  const t=(m[1]==='−'?-1:1)*(Number(m[2])*60+Number(m[3]))
  assert.ok(Math.abs((i?checkpoints[clip][0]:-10)-t)<.055,title+' opens at '+text)
  if(i){
   await p.getByRole('button',{name:'Resume launch (P)',exact:true}).waitFor()
   assert.match(await p.locator('#as-stage').textContent(),/^Paused · /)
   await p.getByRole('button',{name:'Review flight',exact:true}).waitFor()
  }else await p.getByRole('button',{name:'Start countdown',exact:true}).waitFor()
  await p.evaluate(()=>document.fonts.ready)
  await shot(out+'/0'+n+'-'+clip)
  assert.equal(await header.textContent(),text)
  console.log(Math.round((Date.now()-t0)/1e3)+'s',n,title,text)
 }
 assert.deepEqual(errors,[])
 assert.deepEqual(events,[])
 console.log('PASS player to flight. No movie or voice traffic in Photos only.')
}finally{await browser.close()}
