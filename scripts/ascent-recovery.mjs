import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

// TEST_ENGINE=webkit node scripts/ascent-recovery.mjs
const {browser,p,base,errors,shot}=await pilot({width:390,height:844,local:true,touch:true,quality:'low'})
const url=new URL('?start=mars&launch=dawn&step=separation',base)
const name='ascent-recovery-'+browser.browserType().name()
const panel=p.locator('#ascent'),clock=panel.locator('time'),stage=panel.locator('#as-stage')
const review=panel.getByRole('region',{name:'Flight recorder'}),graph=review.getByRole('slider')
const alert=p.getByRole('alertdialog',{name:'Display interrupted'})
const button=key=>panel.locator(`[data-pad="${key}"]`)
const advance=dt=>p.evaluate(dt=>window.ascentRecovery.advance(dt),dt)
const state=()=>p.evaluate(()=>window.ascentRecovery.state())
const history=()=>p.evaluate(()=>{
 const {recording}=controls.exp.launch.bridge
 return Array.from({length:recording.length},(_,index)=>recording.sample(index))
})

async function lose(){
 await p.evaluate(()=>{
  const test=window.ascentRecovery
  test.renderer=view.renderer
  const gl=view.renderer.getContext()
  test.extension=gl.getExtension('WEBGL_lose_context')
  if(!test.extension)throw Error('WEBGL_lose_context is unavailable')
  test.extension.loseContext()
 })
 await alert.waitFor()
 assert.ok(await alert.evaluate(dialog=>dialog.matches(':modal')))
 assert.equal(await p.evaluate(()=>document.activeElement?.id),'display-title')
 assert.ok(await p.evaluate(()=>view.renderer.getContext().isContextLost()))
 for(const key of ['p','Space','Escape'])await p.keyboard.press(key)
 await advance(.2)
 assert.ok(await alert.isVisible())
}

async function restore(label){
 await p.evaluate(()=>window.ascentRecovery.extension.restoreContext())
 await p.locator('#display-error').waitFor({state:'detached'})
 assert.ok(await panel.isVisible())
 assert.deepEqual(await p.evaluate(()=>[
  view.renderer!==window.ascentRecovery.renderer,view.renderer.getContext().isContextLost(),
  view.quality,view.optics.mode,flight.paused
 ]),[true,false,'low','standard',true])

 const {frame,shown,hidden,error}=await p.evaluate(()=>{
  const test=window.ascentRecovery
  const bridge=controls.exp.launch.bridge
  const hull=bridge.scene.scene.getObjectByName('Starship')
  if(!hull?.visible)throw Error('Starship hull is unavailable')
  // Capture the first restored animation frame and locate the upper stage
  // with two otherwise identical draws of the paused scene.
  test.advance(.5)
  const frame=view.canvas.toDataURL()
  const run=bridge.review?.flight??bridge.run
  const draw=()=>{
   bridge.scene.draw(run.state,0,bridge.waiting+run.state.time)
   return view.canvas.toDataURL()
  }
  hull.visible=false
  let hidden
  try{
   hidden=draw()
  }finally{
   hull.visible=true
  }
  return {frame,shown:draw(),hidden,error:view.renderer.getContext().getError()}
 })
 assert.equal(error,0)
 const decode=uri=>Buffer.from(uri.split(',')[1],'base64')
 const png=decode(frame)
 const stats=await sharp(png).stats()
 assert.ok(stats.channels.some(channel=>channel.stdev>10),`${label} restored to a blank canvas`)
 const [restored,visible,background]=await Promise.all([png,decode(shown),decode(hidden)]
  .map(buffer=>sharp(buffer).removeAlpha().raw().toBuffer({resolveWithObject:true})))
 const {width,height,channels}=visible.info
 assert.deepEqual(restored.info,visible.info)
 assert.deepEqual(background.info,visible.info)
 const differs=(buffer,offset)=>Math.abs(buffer[offset]-background.data[offset])>20&&
  Math.abs(buffer[offset+1]-background.data[offset+1])>20&&
  Math.abs(buffer[offset+2]-background.data[offset+2])>20
 let changed=0
 for(let offset=0;offset<visible.data.length;offset+=channels){
  if(differs(visible.data,offset)&&differs(restored.data,offset))changed++
 }
 assert.ok(changed>width*height*.001,`${label} Starship hull changed only ${changed} pixels`)
 await writeFile(`checks/${name}-${label}.png`,png)
 console.log(`${label} restored with ${changed} visible Starship pixels`)
}

try{
 const blocked=[]
 const blockedUrl=address=>address.host!==url.host||/^\/space\/api(?:\/|$)/.test(address.pathname)
 await p.route(blockedUrl,route=>{
  blocked.push(route.request().url())
  return route.abort()
 })
 await p.routeWebSocket(blockedUrl,socket=>{
  blocked.push(socket.url())
  return socket.close()
 })
 p.on('crash',()=>errors.push('Page crashed'))
 p.on('console',message=>{
  if(message.type()==='warning'&&/launch view unavailable|shader (?:error|compilation failed)/i.test(message.text()))errors.push(message.text())
 })
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame.bind(window)
  let animation,now
  window.requestAnimationFrame=callback=>{
   if(callback.name!=='animate')return raf(callback)
   animation=callback
   now??=performance.now()
   return 0
  }
  window.ascentRecovery={
   advance(dt){now+=dt*1000;animation(now)},
   state(){
    const bridge=controls.exp.launch.bridge
    const read=({state:s})=>({time:s.time,stage:s.stage,prop:s.prop,alt:s.alt,
     p:s.p.toArray(),u:s.u.toArray(),q:s.q.toArray(),boosterProp:s.booster.prop})
    return {prior:flight.snapshot(),priorSerial:flight.startCount,priorPaused:flight.paused,live:read(bridge.run),
     livePaused:bridge.run.paused,replay:bridge.review&&read(bridge.review.flight),
     replayPaused:bridge.review?.flight.paused,index:bridge.review?.index}
   }
  }
 })
 const response=await p.goto(url.href,{waitUntil:'domcontentloaded'})
 assert.equal(response.status(),200)
 await button('review').waitFor()
 await p.locator('#boot').waitFor({state:'detached'})
 assert.equal(await stage.textContent(),'Paused · Stage separation')
 const camera=panel.getByLabel('Launch camera')
 await camera.selectOption('chase')
 await panel.getByLabel('Simulation speed').selectOption('1')
 const checkpoint=await state()
 assert.equal(checkpoint.prior.scenario,'mars')
 await button('pause').tap()
 await advance(.12)
 await advance(.12)
 const flying=await state(),recorded=await history()
 assert.equal(flying.livePaused,false)
 assert.ok(flying.live.time>checkpoint.live.time)
 assert.ok(recorded.length>1400)
 console.log('Interrupting live ascent at',await clock.textContent())
 await lose()
 const stopped={...flying,livePaused:true,priorPaused:true}
 assert.deepEqual(await state(),stopped)
 await restore('live')
 assert.deepEqual(await state(),stopped)
 assert.deepEqual(await history(),recorded)
 assert.equal(await stage.textContent(),'Paused · Stage separation')

 await button('review').tap()
 await review.waitFor()
 assert.deepEqual((await history()).slice(0,recorded.length),recorded)
 await review.getByLabel('Go to a flight event').selectOption({label:await review.locator('option').filter({hasText:/^Max Q · /}).textContent()})
 await review.getByLabel('Telemetry channel').selectOption({label:'Dynamic pressure'})
 await review.getByLabel('Replay speed').selectOption('1')
 await camera.selectOption('chase')
 const selected=(await state()).index,replayHistory=await history()
 const next=replayHistory[selected+1],following=replayHistory[selected+2]
 const fraction=(next.time-replayHistory[selected].time)*.75
 await review.getByRole('button',{name:'Play replay',exact:true}).tap()
 await advance(fraction)
 const playing=await state()
 assert.equal(playing.replayPaused,false)
 assert.equal(playing.index,selected)
 assert.ok(replayHistory[selected].time<playing.replay.time&&playing.replay.time<next.time)
 console.log('Interrupting playing replay between samples',selected,'and',selected+1)
 await lose()
 const frozen=await state()
 assert.equal(frozen.index,selected+1)
 assert.equal(frozen.replay.time,next.time)
 assert.equal(frozen.replay.alt,next.alt)
 assert.equal(frozen.replay.prop,next.prop)
 assert.equal(frozen.replayPaused,true)
 assert.equal(frozen.livePaused,true)
 assert.equal(frozen.priorPaused,true)
 assert.deepEqual(frozen.live,stopped.live)
 assert.deepEqual(frozen.prior,stopped.prior)
 assert.equal(frozen.priorSerial,stopped.priorSerial)
 await restore('replay')
 assert.deepEqual(await state(),frozen)
 await review.getByRole('button',{name:'Play replay',exact:true}).waitFor()
 assert.equal(Number(await graph.getAttribute('aria-valuenow')),next.time)
 assert.match(await graph.getAttribute('aria-valuetext'),/Dynamic pressure, [\d.,]+ kPa$/)
 await graph.press('ArrowRight')
 await advance(.1)
 assert.equal((await state()).replay.time,following.time)
 assert.equal(Number(await graph.getAttribute('aria-valuenow')),following.time)
 assert.equal(await clock.textContent(),(await graph.getAttribute('aria-valuetext')).split(',')[0])
 await graph.press('ArrowLeft')
 await advance(.1)
 assert.deepEqual(await state(),frozen)
 assert.deepEqual(await history(),replayHistory)

 await button('back').tap()
 await review.waitFor({state:'detached'})
 assert.deepEqual(await state(),stopped)
 assert.deepEqual(await history(),replayHistory)

 await button('exit').tap()
 await panel.getByRole('dialog',{name:'Leave this launch?'}).getByRole('button',{name:'Leave launch',exact:true}).tap()
 await panel.waitFor({state:'hidden'})
 assert.equal(await p.locator('#location-name').textContent(),'Mars orbit')
 assert.deepEqual(await p.evaluate(()=>[flight.snapshot(),flight.startCount,flight.paused]),
  [stopped.prior,stopped.priorSerial,true])
 assert.deepEqual(blocked,[])
 assert.deepEqual(errors.filter(error=>!/webgl context lost/i.test(error)),[])
 console.log('PASS Live ascent, replay samples, and prior Mars flight survived both context losses')
}catch(error){
 await shot(`${name}-failure`).catch(()=>{})
 throw error
}finally{
 await browser.close()
}
