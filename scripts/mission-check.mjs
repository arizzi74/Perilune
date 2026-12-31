import {pilot} from './browser.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const mobile=process.env.MOBILE==='1'
const output='missions/'+(mobile?'phone':'desktop')+(process.env.TEST_ENGINE==='webkit'?'-webkit':'')
mkdirSync('checks/missions',{recursive:true})
const size=mobile?{width:390,height:844}:{width:1400,height:910}
const {p,errors,browser,base,shot}=await pilot({...size,touch:mobile,local:true,quality:'low'})
const tap=s=>p.locator(s).first()[mobile?'tap':'click']({timeout:30000})
const pick=key=>tap('[data-ex="'+key+'"]')
const desk=()=>tap('#view-switch [data-action=expedition]')
const flight=async()=>{
 const v=await p.evaluate(()=>{
  let count=0
  for(;count<11000&&window.flight.ap;count++){
   window.flight.advance(.143)
   controls.exp.missions.tick()
  }
  controls.exp.tick(.01);hud.update(true)
  return [window.flight.d.id,count,window.flight.s.destroyed,controls.exp.missions.status()]
 })
 assert.ok(v[1]&&v[1]<11000,v.join(' '));assert.ok(!v[2],v[2]);console.log(...v)
}
const say=msg=>p.evaluate(async msg=>{
 await controls.computer.type(msg)
 return controls.computer.log.at(-1)?.content||''
},msg)
const load=async path=>{
 await p.goto(base+'?'+path,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 await p.evaluate(()=>{controls.exp.tick(.01);hud.update(true)})
 await p.evaluate(()=>document.fonts.ready)
}
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await load('mission=')
 const plans=await p.locator('.ms-catalog button').evaluateAll(all=>all.map(x=>x.dataset.ex.split('/')[1]))
 assert.equal(plans.length,13)
 assert.ok(plans.includes('passage'))
 await p.evaluate(()=>Promise.all([...document.querySelectorAll('.ms-catalog img')].map(img=>{img.loading='eager';return img.decode()})))
 await shot(output+'-all')
 const issues=[]
 for(const [width,height] of [[320,568],[375,812],[390,844],[430,916],[568,320],[844,390],[768,1024],[970,600],[1360,820],[1600,900]]){
  await p.setViewportSize({width,height})
  const list=await p.evaluate(plans=>{
   const problems=[]
   for(const name of ['home','',...plans]){
    controls.exp.open(name==='home'?'home':'missions',name)
    const panel=document.querySelector('#expedition'),main=panel.querySelector('main')
    if(main.scrollWidth>main.clientWidth+1||panel.scrollWidth>panel.clientWidth+1)problems.push(name+' overflow')
    for(const b of panel.querySelectorAll('button')){
     const r=b.getBoundingClientRect()
     if(!r.width||!r.height)continue
     if(r.left< -2||r.right>innerWidth+2||b.scrollWidth>b.clientWidth+3)problems.push(name+' button '+b.dataset.ex)
    }
   }
   controls.exp.open('missions')
   return problems
  },plans)
  if(list.length)issues.push([width,...list])
 }
 console.log('Sizing',JSON.stringify(issues))
 await p.setViewportSize(size)
 await pick('mission/moonshot');await shot(output+'-brief')
 await pick('begin/moonshot')
 assert.equal(await p.locator('[data-progress]').getAttribute('data-progress'),'1/4')
 await desk();await shot(output+'-active');await pick('next-objective')
 await flight()
 assert.match(await say('What is my next objective?'),/Return through the atmosphere/)
 await p.evaluate(()=>controls.prepareOverlay(false))
 await desk();await shot(output+'-mid')
 await pick('tab/journal');await pick('save')
 await pick('close')
 await p.evaluate(()=>{flight.reset('jupiter');controls.exp.tick(.01);hud.update(true)})
 assert.equal(await p.locator('[data-progress]').count(),0)
 await p.evaluate(()=>controls.action('expedition/journal'))
 const restore=await p.locator('[data-ex^="restore/"]').first().getAttribute('data-ex')
 await pick(restore);await pick(restore)
 await p.evaluate(()=>{controls.exp.tick(.01);hud.update(true)})
 assert.equal(await p.locator('[data-progress]').getAttribute('data-progress'),'3/4')
 await desk();await pick('next-objective')
 await flight()
 await desk();await shot(output+'-success')
 const download=p.waitForEvent('download')
 await pick('log-card/moonshot')
 const file='checks/'+output+'-record.png'
 await (await download).saveAs(file)
 const meta=await sharp(file).metadata()
 assert.deepEqual([meta.width,meta.height],[1400,1540])
 await pick('close')
 await load('start=io')
 assert.match(await say('Open guided missions'),/Guided missions/)
 await pick('mission/moonshot')
 await p.waitForSelector('[data-ex="log-card/moonshot"]')
 await pick('discard/moonshot');await pick('discard/moonshot')
 assert.equal(await p.locator('.ms-complete').count(),0)
 await pick('mission/repair');await pick('begin/repair')
 await desk();await pick('next-objective');await pick('service/isolate')
 await p.evaluate(()=>{controls.exp.tick(.01);hud.update(true)})
 assert.equal(await p.locator('[data-progress]').getAttribute('data-progress'),'2/4')
 await pick('close');await desk()
 await pick('stand-down');await pick('stand-down')
 assert.equal(await p.locator('[data-progress]').count(),0)
 assert.deepEqual(errors,[]);assert.deepEqual(issues,[])
 console.log('PASS guided flight, command, restoration, card download, stored records, crew, safety control')
}finally{await browser.close()}
