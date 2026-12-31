import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'

const mobile=process.env.MOBILE==='1'
const {p,errors,browser,base,shot}=await pilot({width:mobile?390:1376,height:mobile?844:840,touch:mobile,local:true,quality:'low'})
const path='expedition/'+(mobile?'phone':'desktop')
mkdirSync('checks/expedition',{recursive:true})
const click=selector=>p.locator(selector).first()[mobile?'tap':'click']({timeout:16000})
const pick=key=>click('[data-ex="'+key+'"]')
const act=key=>click('[data-action="'+key+'"]')
const wait=async()=>p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?start=earth')
 await wait()
 await p.evaluate(()=>{controls.exp.tick(.01);hud.update(true)})
 await p.evaluate(()=>document.fonts.ready)
 const failures=[]
 for(const [width,height] of [[320,568],[352,745],[360,780],[375,812],[390,844],[412,900],[430,916],[475,820],[565,320],[640,340],[768,1024],[820,390],[935,482],[963,722],[1161,760],[1220,860],[1260,810],[1380,870],[1490,1090]]){
  await p.setViewportSize({width,height})
  const mismatches=await p.evaluate(()=>{
   const errors=[]
   const a=document.querySelector('.brand-set').getBoundingClientRect(),b=document.querySelector('#view-switch').getBoundingClientRect(),c=document.querySelector('.top-tools').getBoundingClientRect()
   if(a.right>b.left+1||b.right>c.left+1)errors.push(['nav overlap',Math.round(a.right-b.left),Math.round(b.right-c.left)])
   const logo=document.querySelector('#home img').getBoundingClientRect(),place=document.querySelector('#location-name').getBoundingClientRect()
   if(logo.right>place.left&&logo.bottom>place.top+.5)errors.push(['logo over location',Math.round(logo.bottom-place.top)])
   for(const target of document.querySelectorAll('#view-switch button,#top button')){
    const r=target.getBoundingClientRect()
    if(!r.width||!r.height)continue
    if(!target.contains(document.elementFromPoint(r.left+r.width*.5,r.top+r.height*.5)))errors.push('blocked '+target.id+' by '+document.elementFromPoint(r.left+r.width*.5,r.top+r.height*.5)?.closest('button')?.id)
   }
   for(const tab of ['home','surface','crew','lab','director','journal']){
    controls.exp.open(tab)
    const panel=document.querySelector('#expedition'),main=panel.querySelector('main')
    if(main.scrollWidth>main.clientWidth+1||panel.scrollWidth>panel.clientWidth+1)errors.push('overflow in '+tab)
    for(const el of panel.querySelectorAll('button')){
     const r=el.getBoundingClientRect()
     if(!r.width||!r.height||el.closest('.ex-filters'))continue
     if(r.left< -2||r.right>innerWidth+2||el.scrollWidth>el.clientWidth+3)errors.push('overflow '+el.dataset.ex)
    }
   }
   controls.exp.close()
   return [...new Set(errors)]
  })
  if(mismatches.length)failures.push([width,...mismatches])
 }
 console.log('Layout',JSON.stringify(failures))
 await p.setViewportSize(mobile?{width:390,height:844}:{width:1376,height:840})
 await act('expedition')
 await shot(path+'-home')
 await pick('tab/journal')
 await p.locator('#ex-entry input').fill('<b>Rendezvous</b> & orbit')
 await click('#ex-entry button')
 await pick('save')
 await pick('tab/crew')
 await pick('survival')
 await pick('incident/hull')
 await pick('service/isolate')
 await shot(path+'-isolation')
 await pick('close')
 await p.evaluate(()=>{flight.advance(.1);controls.exp.tick(.1);hud.update(true)})
 assert.equal(await p.evaluate(()=>flight.s.services.isolated),true)
 await act('expedition')
 await pick('tab/surface')
 await pick('site/ocean')
 assert.ok(await p.evaluate(()=>flight.s.onGround&&flight.d.water&&Math.abs(flight.d.height)<.01))
 await p.evaluate(()=>controls.exp.tick(.1))
 await act('expedition')
 await pick('tab/director')
 await pick('cue/1')
 await p.waitForFunction(()=>{controls.exp.tick(.02);return controls.exp.score.now==='Traces'},null,{timeout:16000,polling:150})
 assert.equal(await p.evaluate(()=>controls.sound.ctx.state),'running')
 await pick('cue/3')
 await p.waitForFunction(()=>{controls.exp.tick(.02);return controls.exp.score.now==='Redshift'},null,{timeout:16000,polling:150})
 await shot(path+'-director')
 await pick('music')
 await p.reload()
 await wait()
 await act('expedition')
 await pick('tab/journal')
 assert.equal(await p.locator('#ex-content article p').filter({hasText:'Rendezvous'}).textContent(),'<b>Rendezvous</b> & orbit')
 await shot(path+'-log')
 await click('[data-ex^="restore/"]')
 await click('[data-ex^="restore/"]')
 assert.ok(await p.evaluate(()=>flight.s.primary==='earth'&&flight.paused&&!flight.s.onGround&&!flight.s.services))
 console.log('Saved position, persisted text, hull isolation, ocean and music OK')
 assert.deepEqual(errors,[])
 assert.deepEqual(failures,[])
}finally{await browser.close()}
