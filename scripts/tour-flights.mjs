// Confirm that each interactive flight link launches the documented real
// simulator state. No input interception, scene shortcuts or model sign-in.
import {pilot} from './browser.mjs'
import {chapters as expedition} from '../src/tour/program.ts'
import {chapters as voyages} from '../src/tour/beyond.ts'
import {chapters as crossings} from '../src/tour/spacetime.ts'
import {chapters as dune} from '../src/tour/imperium.ts'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const mobile=process.env.MOBILE!=='0',local=process.env.LOCAL==='1'
const beyond=process.env.LESSON==='beyond'
const spacetime=process.env.LESSON==='spacetime'
const imperium=process.env.LESSON==='imperium'
const chapters=imperium?dune:spacetime?crossings:beyond?voyages:expedition
const renderer=process.env.RENDERER
if(renderer==='webgpu')process.env.OPTICS='ultra'
const output='tour/routes-'+(beyond||spacetime||imperium?process.env.LESSON+'-'+(renderer??'auto')+'-':'')+(local?'dev':process.env.TEST_BASE?'stage':'live')+(mobile?'-mobile':'-desktop')
mkdirSync('checks/'+output,{recursive:true})
const {p,browser,base,errors,shot}=await pilot({width:mobile?390:980,height:mobile?844:640,touch:mobile,local,quality:'low'})
const subset=process.env.SCENES?.split(/[, ]/g).map(Number)
const media=[],failures=[]
const watches=imperium?[
 ['#hx-flight[data-route="caladan/arrakis"] #hx-to',/^Arrakis$/],
 ...['Arrakis','Caladan','Giedi Prime','Salusa Secundus','Ix','Arrakis'].map(world=>['#imperium-port:not([hidden]) #imp-local strong',new RegExp('^'+world+'$')])
]:spacetime?crossings.map(c=>['#spacetime[open].stx-pilot #stx-title',new RegExp('^'+c.title+'$','i')]):beyond?[
 ['#location-name',/^andromeda$/i],
 ['#alt-label',/m51 range/i],
 ['#location-name',/local group midpoint/i],
 ['#beyond[open] #by-title',/choir gate/i],
 ['#deep-deck [data-deck=signal]',/send beacon/i],
 ['#location-name',/choir · passage/i],
 ['#location-name',/sombrero/i],
 ['#location-name',/pelagos orbit/i]
]:[
 ['#map-detail b',/sunrise/i],
 ['#eva-zone',/observation bridge/i],
 ['[data-ex="begin/dock"]',/start new flight/i],
 ['#eva-zone',/airlock/i],
 ['#map-detail b',/aurora/i],
 ['[data-ex="begin/eagle"]',/start new flight/i],
 ['#location-name',/earth surface/i],
 ['#panel[data-kind=route]',/Saturn/i],
 ['#location-name',/Enceladus surface/i],
 ['#location-name',/Titan surface/i],
 ['[data-ex="begin/rift"]',/start new flight/i],
 ['#location-name',/Io surface/i],
 ['.ev-title h2',/67P/i],
 ['.ev-title h2',/coronal mass ejection/i],
 ['.ev-title h2',/pillars of creation/i],
 ['.ev-title h2',/neutron star merger/i],
 ['#gravity-target',/gargantua/i],
 ['#location-name',/Cygnus X-1 orbit/i]
]
const origin=base.replace(/\/?$/,'/')
try{
 p.setDefaultTimeout(120000)
 p.on('request',r=>{if(/\.(mp4|pdf)(?:\?|$)|\/api\/voice\/login/.test(r.url()))media.push(r.url())})
 const time=Date.now()
 for(const c of chapters){
  const n=c.i+1
  if(subset&&!subset.includes(n))continue
  const destination=new URL(c.route,origin)
  if(renderer)destination.searchParams.set('renderer',renderer)
  const url=destination.href
  const [selector,re]=watches[c.i]
  try{
   const status=await p.goto(url,{waitUntil:'domcontentloaded'})
   assert.equal(status.status(),200)
   await p.locator('#boot').waitFor({state:'detached'})
   await p.waitForFunction(([selector,pattern])=>{
    const v=document.querySelector(selector)
    return v&&new RegExp(pattern,'i').test(v instanceof HTMLSelectElement?v.value:v.textContent)
   },[selector,re.source],{timeout:45000,polling:150})
   assert.equal(await p.locator('#voice-access').isVisible(),false)
   assert.equal(await p.locator('#display-error').count(),0)
   if(spacetime){
    const root=p.locator('#spacetime[data-ready=true]')
    await root.waitFor()
    assert.equal(await root.getAttribute('data-journey'),c.clip)
    if(renderer==='webgpu')await p.locator('#spacetime[data-renderer=webgpu]').waitFor()
    if(renderer==='webgl'||renderer==='cinema')assert.equal(await root.getAttribute('data-renderer'),'webgl')
    assert.equal(await root.locator('.stx-pilot-data strong').textContent(),'0%')
    assert.equal(await root.locator('.stx-axis').isVisible(),['hypercube','branes'].includes(c.clip))
    assert.equal(await root.locator('.stx-percent').textContent(),Math.floor(100*Number(destination.searchParams.get('at')))+'%')
   }
   if(beyond){
    if(c.clip==='polar')assert.equal(await p.locator('#data-btn').getAttribute('aria-describedby'),'alt-label alt alt-unit')
    if(c.clip==='passage')await p.locator('#beyond [data-by="jump"]').waitFor()
    if(c.clip==='city')await p.locator('#deep-deck [data-deck=signal]').waitFor()
    if(renderer==='webgpu')await p.locator('#optical-image:not([hidden])').waitFor()
    if(renderer==='webgl')assert.equal(await p.locator('#optical-image:not([hidden])').count(),0)
   }
   if(!beyond&&c.i===7)assert.equal(await p.locator('#route-label').innerText(),'Autopilot')
   if(c.i===17)assert.equal(await p.locator('#fall-hud').isVisible(),false)
   await p.evaluate(()=>document.fonts.ready)
   await shot(output+'/'+String(n).padStart(2,'0'))
   console.log(Math.round((Date.now()-time)/1000)+'s',n,c.title,'ok')
  }catch(e){
   const info=(await p.locator('body').innerText().catch(()=>'' )).slice(0,460)
   console.log('FAILED',n,c.title,e.message.slice(0,120),info)
   failures.push([n,c.title])
   await shot(output+'/'+n+'-failed').catch(()=>{})
  }
 }
 assert.deepEqual(failures,[])
 assert.deepEqual(media,[])
 assert.deepEqual(errors,[])
 console.log('PASS scene launches, public access and media isolation')
}finally{await browser.close()}
