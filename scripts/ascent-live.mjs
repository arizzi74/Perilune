import assert from 'node:assert/strict'
import {pilot} from './browser.mjs'

const mobile=process.env.MOBILE!=='0',returning=process.argv.includes('--return')
const {browser,p,base,errors,shot}=await pilot({width:mobile?390:1236,height:mobile?844:730,touch:mobile,quality:'low'})
const url=new URL(base)
url.searchParams.set('launch','starship')
const target=['localhost','127.0.0.1','[::1]'].includes(url.hostname)?'dev':process.env.TEST_BASE?'stage':'public'
const name=['ascent',target,browser.browserType().name(),mobile?'mobile':'desktop',returning?'return':'orbit'].join('-')
const panel=p.locator('#ascent'),clock=panel.locator('time'),stage=panel.locator('#as-stage')
const button=key=>panel.locator(`[data-pad="${key}"]`)
const hit=locator=>mobile?locator.tap():locator.click()
const read=selector=>p.locator(selector).textContent()
const number=text=>Number(text.replaceAll(',',''))
const started=Date.now()
const log=(...message)=>console.log(`${Math.round((Date.now()-started)/1000)} s`,...message)
const stepTimeout=180_000,flightTimeout=600_000
const clockMoves=previous=>p.waitForFunction(before=>{
 const next=document.querySelector('#ascent time')?.textContent
 return next&&next!==before
},previous,{polling:200})

try{
 p.setDefaultTimeout(stepTimeout)
 p.on('crash',()=>errors.push('Page crashed'))
 p.on('console',message=>{
  if(message.type()==='warning'&&/launch view unavailable|context (?:was )?lost|shader (?:error|compilation failed)|\bGPUDevice\b.*lost/i.test(message.text()))errors.push(message.text())
 })
 await p.addInitScript(()=>{
  document.addEventListener('webglcontextlost',()=>console.error('WebGL context lost'),true)
 })
 const voiceCalls=[],voice=address=>/\/api\/voice(?:\/|$)/.test(address.pathname)
 await p.route(voice,route=>{
  voiceCalls.push(`${route.request().method()} ${route.request().url()}`)
  return route.abort()
 })
 await p.routeWebSocket(voice,socket=>{
  voiceCalls.push(`WebSocket ${socket.url()}`)
  return socket.close()
 })

 const response=await p.goto(url.href,{waitUntil:'domcontentloaded'})
 assert.equal(response.status(),200)
 assert.equal(new URL(p.url()).searchParams.get('launch'),'starship')
 await p.locator('#boot').waitFor({state:'detached'})
 await button('launch').waitFor({state:'visible'})
 assert.equal(await panel.locator('h1').innerText(),'Starship')
 assert.equal(await stage.textContent(),'Ready on the pad')
 const initialClock=await clock.textContent()
 assert.equal(initialClock,'T−00:10.0')
 await shot(`${name}-pad`)
 log('Starship ready on the pad')

 const sound=button('sound'),camera=panel.getByLabel('Launch camera'),pace=panel.getByLabel('Simulation speed')
 if(await sound.getAttribute('aria-pressed')==='true')await hit(sound)
 await hit(sound)
 assert.equal(await sound.getAttribute('aria-pressed'),'true')
 assert.equal(await camera.inputValue(),'director')
 await pace.selectOption('1')
 await hit(button('launch'))
 await stage.filter({hasText:/^Countdown$/}).waitFor()
 await clockMoves(initialClock)
 await hit(button('pause'))
 assert.equal(await stage.innerText(),'Paused · Countdown')
 const pausedClock=await clock.innerText()
 assert.match(pausedClock,/^T−00:\d{2}\.\d$/)
 assert.notEqual(pausedClock,initialClock)
 await camera.selectOption('chase')
 await shot(`${name}-paused-chase`)
 assert.equal(await camera.inputValue(),'chase')
 assert.equal(await clock.innerText(),pausedClock)
 await camera.selectOption('director')
 await hit(button('pause'))
 await clockMoves(pausedClock)
 assert.equal(await button('pause').getAttribute('aria-label'),'Pause launch (P)')
 await pace.selectOption('60')
 assert.equal(await pace.inputValue(),'60')
 log('Countdown resumed at 60×')

 // The software renderer can spend seconds per frame while compiling shaders.
 // Observe the live instruments as the application advances the ascent.
 await p.waitForFunction(()=>{
  const launch=document.querySelector('#ascent')
  return launch?.dataset.phase==='done'||(launch?.open&&
   launch.querySelector('#as-alt-unit')?.textContent==='km'&&
   Number(launch.querySelector('#as-alt').textContent)>=100&&
   Number(launch.querySelector('#as-speed').textContent)>=2)
 },null,{polling:250,timeout:flightTimeout})
 if(await panel.getAttribute('data-phase')==='flying'){
  assert.equal(await panel.locator('#as-booster').textContent(),'Released')
  log(await stage.innerText(),await panel.locator('#as-alt').innerText(),'km',await panel.locator('#as-speed').innerText(),'km/s')
  await shot(`${name}-ascent`)
 }
 const report=panel.locator('.as-report')
 await report.waitFor({timeout:flightTimeout})
 const orbit=await report.locator('p').innerText()
 assert.equal(await report.locator('h2').innerText(),'Orbit achieved',orbit)
 assert.equal(await read('#as-result'),'Earth orbit · Starship')
 const ellipse=orbit.match(/^([\d.,]+) × ([\d.,]+) km\s+·\s+[\d.]+° inclination$/)
 assert.ok(ellipse,orbit)
 const [,low,high]=ellipse,periapsis=number(low),apoapsis=number(high)
 assert.ok(periapsis>=280&&apoapsis>=periapsis&&apoapsis<=340,orbit)
 assert.match(await panel.locator('#as-outcome').innerText(),/\d[\d.,]* t remaining\s+·\s+Peak load [\d.]+ g/)
 assert.ok(await button('orbit').isVisible())
 assert.ok(await button('entry').isVisible())
 await shot(`${name}-report`)
 log('Orbit achieved',orbit)

 await hit(button(returning?'entry':'orbit'))
 await panel.waitFor({state:'hidden'})
 await p.locator('#data-btn').waitFor()
 assert.equal(await read('#location-name'),'Earth orbit')
 assert.equal(await read('#speed-label'),'Orbital speed')
 assert.equal(await read('#speed-unit'),'km/s')
 assert.equal(await read('#alt-unit'),'km')
 const speed=number(await read('#speed')),altitude=number(await read('#alt'))
 assert.ok(speed>=7.5&&speed<=8,`Orbital speed ${speed} km/s`)
 assert.ok(altitude>=periapsis-3&&altitude<=apoapsis+3,`Altitude ${altitude} km for ${orbit}`)
 if(returning){
  await p.locator('#stop-ap').waitFor()
  assert.equal(await read('#program-info'),'Autopilot · Earth')
  assert.match(await read('#program-stage'),/Deorbit|Entry coast|Atmospheric entry/i)
 }else assert.equal(await p.locator('#flight-program').isVisible(),false)
 await shot(`${name}-handoff`)
 await hit(p.locator('#data-btn'))
 await p.locator('#data-expanded').getByText('SpaceX Starship',{exact:true}).waitFor()

 assert.deepEqual(voiceCalls,[])
 assert.deepEqual(errors,[])
 log('PASS',name,`${altitude} km`,`${speed} km/s`)
}catch(error){
 await shot(`${name}-failure`).catch(()=>{})
 throw error
}finally{
 await browser.close()
}
