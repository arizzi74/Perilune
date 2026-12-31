import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {pilot} from './browser.mjs'

const mobile=process.env.MOBILE!=='0'
const {browser,p,base,errors,shot}=await pilot({width:mobile?390:1236,height:mobile?844:730,touch:mobile,quality:'low'})
const url=new URL(base)
url.searchParams.set('start','mars')
url.searchParams.set('launch','dawn')
url.searchParams.set('step','separation')
const target=['localhost','127.0.0.1','[::1]'].includes(url.hostname)?'dev':process.env.TEST_BASE?'stage':'public'
const name=['replay',target,browser.browserType().name(),mobile?'mobile':'desktop'].join('-')
const started=Date.now()
const log=(...message)=>console.log(`${Math.round((Date.now()-started)/1000)} s`,...message)

const panel=p.locator('#ascent'),clock=panel.locator('time'),stage=panel.locator('#as-stage')
const review=panel.getByRole('region',{name:'Flight recorder'})
const graph=review.getByRole('slider'),camera=panel.getByLabel('Launch camera')
const channel=review.getByLabel('Telemetry channel'),events=review.getByLabel('Go to a flight event')
const button=(name,scope=panel)=>scope.getByRole('button',{name,exact:true})
const hit=(locator,options)=>mobile?locator.tap(options):locator.click(options)
const selectedTime=async()=>Number(await graph.getAttribute('aria-valuenow'))
const replayStamp=async()=>(await graph.getAttribute('aria-valuetext')).split(',')[0]
const shownTime=text=>{
 const match=text.match(/^T([+−])(\d+):(\d{2}\.\d)$/)
 assert.ok(match,text)
 const [,sign,minutes,seconds]=match
 return (sign==='−'?-1:1)*(Number(minutes)*60+Number(seconds))
}
const seekEvent=async event=>{
 const label=await events.locator('option').filter({hasText:new RegExp(`^${event} · `)}).textContent()
 await events.selectOption({label})
 const time=await replayStamp()
 assert.equal(time,label.split(' · ')[1])
 await clock.filter({hasText:time}).waitFor()
 return time
}

try{
 const voiceCalls=[],isVoice=address=>/\/api\/voice(?:\/|$)/.test(address.pathname)
 p.on('crash',()=>errors.push('Page crashed'))
 p.on('console',message=>{
  if(message.type()==='warning'&&/launch view unavailable|context (?:was )?lost|shader (?:error|compilation failed)/i.test(message.text()))errors.push(message.text())
 })
 await p.route(isVoice,route=>{
  voiceCalls.push(`${route.request().method()} ${route.request().url()}`)
  return route.abort()
 })
 await p.routeWebSocket(isVoice,socket=>{
  voiceCalls.push(`WebSocket ${socket.url()}`)
  return socket.close()
 })

 const response=await p.goto(url.href,{waitUntil:'domcontentloaded'})
 assert.equal(response.status(),200)
 await p.locator('#boot').waitFor({state:'detached'})
 await button('Review flight').waitFor()
 assert.equal(await stage.textContent(),'Paused · Stage separation')
 const separationClock=await clock.textContent()
 assert.ok(shownTime(separationClock)>140)
 await camera.selectOption({label:'Ship camera'})
 await hit(button('Review flight'))
 await review.waitFor()
 assert.equal(await camera.inputValue(),'director')

 const peakClock=await seekEvent('Max Q')
 const peakTime=await selectedTime()
 assert.ok(peakTime>50&&peakTime<65,peakClock)
 await channel.selectOption({label:'Dynamic pressure'})
 assert.match(await graph.getAttribute('aria-valuetext'),/Dynamic pressure, [\d.,]+ kPa$/)
 await camera.selectOption({label:'Chase'})
 assert.equal(await camera.inputValue(),'chase')
 await shot(`${name}-max-q`)

 const [download]=await Promise.all([
  p.waitForEvent('download'),hit(button('Save flight data as CSV',review))
 ])
 assert.equal(download.suggestedFilename(),'Perilune-Starship-dawn.csv')
 const csvPath=`checks/${name}.csv`
 await download.saveAs(csvPath)
 const [header,...rows]=(await readFile(csvPath,'utf8')).trimEnd().split(/\r?\n/)
 assert.match(header,/^mission_time_s,stage,mode,altitude_m_asl,/)
 assert.ok(rows.length>1000,`Downloaded ${rows.length} telemetry samples`)
 assert.match(rows[0],/^-10\.000,countdown,AUTO,/)
 assert.match(rows.at(-1),/^144\.6\d{2},upper,AUTO,/)
 const pressure=header.split(',').indexOf('dynamic_pressure_pa')
 assert.ok(pressure>=0)
 const samples=rows.map(row=>row.split(','))
 const peak=samples.reduce((best,row)=>Number(row[pressure])>Number(best[pressure])?row:best)
 assert.ok(Math.abs(Number(peak[0])-peakTime)<.2,`CSV peak at ${peak[0]} s; graph peak at ${peakTime} s`)
 log('Max Q and CSV download',peakClock,`${rows.length} samples`)

 const stagingClock=await seekEvent('Hot staging')
 await channel.selectOption({label:'Altitude'})
 assert.match(await graph.getAttribute('aria-valuetext'),/Altitude, [\d.,]+ km$/)
 await camera.selectOption({label:'Director'})
 await shot(`${name}-staging`)
 const releasedClock=await seekEvent('Separation')
 assert.ok(shownTime(releasedClock)>shownTime(stagingClock))
 await camera.selectOption({label:'Stage camera'})
 assert.equal(await camera.inputValue(),'interstage')
 await shot(`${name}-separation`)
 // Seek to the precise end of a practice hold, between regular samples.
 // This remains a flyable position with the two stages already apart.
 await graph.press('End')
 await clock.filter({hasText:separationClock}).waitFor()
 assert.equal(await replayStamp(),separationClock)
 assert.equal(await button('Fly from here',review).isEnabled(),true)
 await channel.selectOption({label:'Ship propellant'})
 assert.match(await graph.getAttribute('aria-valuetext'),/Ship propellant, [\d.,]+ t$/)
 await shot(`${name}-booster-view`)

 await hit(button('Close replay'))
 await review.waitFor({state:'detached'})
 assert.equal(await clock.textContent(),separationClock)
 assert.equal(await stage.textContent(),'Paused · Stage separation')
 assert.equal(await camera.inputValue(),'down')

 await hit(button('Review flight'))
 const bounds=await graph.boundingBox()
 assert.ok(bounds,'Flight chart is visible')
 await hit(graph,{position:{x:Math.round(bounds.width*.49),y:Math.round(bounds.height*.5)}})
 const tappedTime=await selectedTime()
 assert.ok(tappedTime>30&&tappedTime<80,`Scrubbed to ${tappedTime} s`)
 await graph.press('ArrowRight')
 const branchTime=await selectedTime(),branchClock=await replayStamp()
 assert.ok(branchTime>tappedTime&&branchTime-tappedTime<1)
 await clock.filter({hasText:branchClock}).waitFor()
 await hit(button('Fly from here',review))
 const confirm=panel.getByRole('dialog',{name:`Fly from ${branchClock}?`})
 await confirm.waitFor()
 await hit(button('Fly from here',confirm))
 await review.waitFor({state:'detached'})
 assert.equal(await clock.textContent(),branchClock)
 assert.match(await stage.textContent(),/^Paused · /)
 assert.ok(shownTime(branchClock)<shownTime(separationClock))

 await panel.getByLabel('Simulation speed').selectOption({label:'1×'})
 await hit(button('Resume launch (P)'))
 await p.waitForFunction(before=>document.querySelector('#ascent time')?.textContent!==before,branchClock,{polling:200})
 const resumedClock=await clock.textContent()
 assert.ok(shownTime(resumedClock)>shownTime(branchClock))
 log('Branched and resumed ascent',branchClock,resumedClock)

 await hit(button('Leave launch and return to flight'))
 const exit=panel.getByRole('dialog',{name:'Leave this launch?'})
 const flightClock=p.locator('#elapsed'),savedClock=await flightClock.textContent()
 await hit(button('Leave launch',exit))
 await panel.waitFor({state:'hidden'})
 await p.locator('#location-name').filter({hasText:'Mars orbit'}).waitFor()
 await p.waitForFunction(before=>document.querySelector('#elapsed')?.textContent!==before,savedClock,{polling:200})
 assert.equal(await p.locator('#location-name').textContent(),'Mars orbit')
 assert.deepEqual(voiceCalls,[])
 assert.deepEqual(errors,[])
 log('PASS',name,'prior Mars flight resumed')
}catch(error){
 await shot(`${name}-failure`).catch(()=>{})
 throw error
}finally{
 await browser.close()
}
