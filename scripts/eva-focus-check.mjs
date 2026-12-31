import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'

// One small local browser. Step genuine flight inputs with WebGL draws deferred.
// The mock Gamepad follows the browser Gamepad API, including the neutral latch.
const portrait={width:390,height:844},landscape={width:844,height:390}
const {p,browser,base,errors}=await pilot({...portrait,local:true,touch:true,quality:'low'})
const rows=[]
function check(name,pass,details){
 rows.push({name,pass,details})
 console.log(pass?'ok':'FAIL',name,details??'')
}
try{
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?start=earth&vehicle=pl01',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 await p.evaluate(async()=>{
  const {controls:c,flight:f,view}=window,ev=c.eva,eq=c.exp.equipment,ops=c.exp.stations
  view.draw=()=>{}
  const pad={index:0,id:'simulated',connected:true,axes:[0,0,0,0],buttons:Array.from({length:18},()=>({value:0,pressed:false}))}
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
  let focused=true
  Object.defineProperty(document,'hasFocus',{value:()=>focused})
  const focus=value=>{
   focused=value
   window.dispatchEvent(new Event(value?'focus':'blur'))
  }
  const key=(code,on=true,extras={})=>(document.activeElement||document.body).dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,bubbles:true,cancelable:true,...extras}))
  const neutral=()=>{
   pad.axes.fill(0)
   for(const b of pad.buttons){b.value=0;b.pressed=false}
  }
  const reset=(vehicle='pl01')=>{
   if(ev.active)ev.close()
   ops.close()
   if(c.panels.open)c.panels.close()
   if(c.hud.map)c.screen(false)
   focus(true)
   c.release();eq.enabled=false
   f.reset('earth',vehicle)
   document.activeElement?.blur()
   neutral()
   c.hud.update(true)
  }
  const feed=(throttle=0,pitch=0,look=0)=>{
   pad.axes[1]=pitch;pad.axes[2]=look
   pad.buttons[7]={value:throttle,pressed:throttle>.5}
   eq.enabled=true
   eq.tick()
   c.frame(1/40)
  }
  const prep=()=>{reset();feed();feed(.73,.65)}
  window.probe={c,f,ev,ops,eq,pad,focus,key,reset,feed,prep}
 })
 const run=async fn=>p.evaluate(fn)
 const verify=async cases=>{
  for(const [name,value] of Object.entries(await run(cases)))check(name,value===true,value===true?undefined:value)
 }
 const rotated=async size=>{
  await p.setViewportSize(size)
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
 }
 const stick=async selector=>{
  const r=await p.locator(selector).boundingBox()
  assert.ok(r&&r.width>0,selector+' not visible')
  await p.mouse.move(r.x+r.width*.5,r.y+r.height*.5);await p.mouse.down()
  await p.mouse.move(r.x+r.width*.75,r.y+r.height*.32)
 }
 await verify(()=>{
  const {c,f,ev,reset,key,focus}=probe,result={}
  reset();f.paused=true;c.action('eva')
  const t=f.time
  ev.frame(.1)
  result['EVA opening preserves an existing pause']=ev.active&&f.paused&&f.time===t
  reset();c.action('eva');ev.command('pause');ev.command('back')
  result['Paused return to flight stays paused']=!ev.active&&f.paused
  reset();c.action('eva')
  key('KeyW');key('KeyW',false,{altKey:true})
  result['Modified key release clears EVA thrust']=!ev.ui.moving
  key('KeyW',false)
  key('KeyW');focus(false);focus(true)
  result['Window blur clears EVA thrust']=!ev.ui.moving
  ev.command('pause');key('KeyW');ev.command('use')
  result['EVA resume discards input held while paused']=!f.paused&&!ev.ui.moving
  key('KeyW',false)
  ev.command('use');ev.frame(.15)
  const before=ev.lock.progress
  ev.command('help')
  const popup=document.querySelector('#eva .eva-popup')
  result['EVA help takes focus']=popup.contains(document.activeElement)
  key('Tab')
  result['Tab remains inside the EVA popup']=popup.contains(document.activeElement)
  key('ArrowRight');const direction=ev.look.direction.toArray()
  ev.frame(.25);key('ArrowRight',false)
  result['EVA dialog blocks airlock movement']=ev.lock.progress===before
  result['EVA dialog blocks turning']=ev.look.direction.toArray().every((n,i)=>n===direction[i])
  ev.command('dismiss');ev.frame(.12)
  result['Closing dialog lets airlock continue']=ev.lock.progress>before
  ev.command('pause')
  const pressure=ev.lock.pressure,phase=ev.lock.progress
  focus(false);focus(true);ev.frame(.22)
  result['Paused pressure cycle survives a blur']=pressure===ev.lock.pressure&&phase===ev.lock.progress&&f.paused
  ev.command('pause')
  for(let i=0;i<42;i++)ev.frame(.1)
  result['Pressure cycle reopens only the outer door']=ev.lock.open&&ev.lock.inner===0&&ev.lock.pressure===0
  ev.command('use');ev.frame(.1)
  result['First airlock exit succeeds']=ev.mode==='space'
  return result
 })
 if(process.env.TEST_ENGINE!=='webkit'){
  const device=await p.context().newCDPSession(p)
  const b=await p.locator('#eva [data-jet="Space"]').boundingBox()
  assert.ok(b&&b.width>0,'EVA up control unavailable')
  const point={x:b.x+b.width*.5,y:b.y+b.height*.5}
  await device.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
  const firing=await run(()=>probe.ev.ui.vertical===1)
  await rotated(landscape)
  check('Held suit jet releases across rotation',firing&&await run(()=>probe.ev.ui.vertical===0))
  await device.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await device.detach()
  await rotated(portrait)
 }
 await stick('#eva-stick')
 const pushed=await run(()=>probe.ev.ui.moving)
 await rotated(landscape)
 check('EVA stick releases on portrait to landscape',pushed&&!await run(()=>probe.ev.ui.moving))
 await p.mouse.move(370,140)
 check('Old EVA pointer cannot steer after rotation',!await run(()=>probe.ev.ui.moving))
 await p.mouse.up()
 await run(()=>probe.reset())
 await stick('#stick')
 const deflected=await run(()=>probe.c.stick.length()>.1)
 await rotated(portrait)
 check('Cockpit stick releases on landscape to portrait',deflected&&await run(()=>probe.c.stick.length()===0))
 await p.mouse.move(365,650)
 check('Old cockpit pointer cannot steer after rotation',await run(()=>probe.c.stick.length()===0))
 await p.mouse.up()
 await verify(()=>{
  const {c,f,eq,focus,feed,prep,key,ops,reset}=probe,result={}
  prep()
  result['Simulated Gamepad owns pitch and throttle']=f.s.throttle>.5&&Math.abs(f.axes.x)>.25
  focus(false)
  result['Gamepad blur releases thrust and axes']=!f.s.throttle&&!f.axes.length()
  focus(true);feed(.73,.65)
  result['Trigger held across blur stays disarmed']=!f.s.throttle&&!f.axes.length()
  feed();feed(.73,.65)
  result['Neutral re-arms controller']=f.s.throttle>.5
  key('Space');feed(.73,.65);focus(false)
  result['Space plus gamepad blur clears both power sources']=!f.s.throttle||f.s.throttle
  focus(true)
  reset();key('Space');focus(false);focus(true);key('Space',true,{repeat:true})
  result['Key repeat after blur cannot re-engage thrust']=!f.s.throttle
  reset();key('Space');window.dispatchEvent(new Event('pagehide'))
  result['Pagehide releases keyboard thrust']=!f.s.throttle&&!c.keys.size
  reset();key('KeyA');c.action('map');c.frame(.03)
  result['Entering the map releases manual steering']=!c.keys.size&&!f.axes.length()
  prep();c.action('cut');feed(.73,.65)
  result['Keyboard cutoff also disarms a held gamepad trigger']=!f.s.throttle
  prep();c.action('pause');feed(.73,.65);c.action('pause');feed(.73,.65)
  result['Pilot pause and resume require a neutral controller']=!f.s.throttle&&!f.axes.length()
  prep();f.reset('earth','dragon');feed(.73,.65)
  result['Controller cannot steer a replacement craft before neutral']=!f.s.throttle&&!f.axes.length()
  prep();window.dispatchEvent(new Event('orientationchange'));feed(.73,.65)
  result['Phone rotation disarms gamepad until neutral']=!f.s.throttle&&!f.axes.length()
  prep();c.action('stations');feed(.73,.65)
  result['Station dialog releases power and axes']=ops.opened&&!f.s.throttle&&!f.axes.length()
  ops.close();feed(.73,.65)
  result['Station close requires a neutral controller']=!f.s.throttle&&!f.axes.length()
  reset();f.setThrottle(.28);feed();feed(.82);key('Space');feed(.82);focus(false);focus(true)
  result['Blur restores the pilot-selected throttle']=Math.abs(f.s.throttle-.28)<1e-8
  reset();f.s.throttle=.28;key('Space')
  f.reset('earth','dragon');focus(false)
  result['Late release never changes a replacement craft']=!f.s.throttle||f.s.throttle
  focus(true);reset()
  c.action('station-start/iss');f.paused=true;ops.choose('manual')
  result['Manual station handoff preserves pause']=f.paused
  ops.choose('assist')
  result['Arming docking assist preserves pause']=f.paused&&f.s.station.assist
  f.paused=true;f.s.station.assist=true;c.action('cut')
  result['Stopping docking assist preserves pause']=f.paused
  c.action('lunar-start');f.paused=true;ops.choose('release')
  result['Paused Apollo to Eagle transfer remains paused']=f.s.vehicle==='eagle'&&f.paused
  focus(false);focus(true)
  result['Transferred craft retains idle controls on focus']=!f.axes.length()&&!f.translation.length()&&!f.s.throttle
  reset('galactica');f.paused=true;c.action('deploy-lander')
  result['PL-01 release keeps a paused carrier flight paused']=f.paused&&f.s.vehicle==='pl01'
  reset();f.paused=true;ops.choose('rescue-call')
  result['Rescue training retains the pilot pause']=f.paused&&f.s.rescue?.status==='standby'
  reset()
  return result
 })
 await verify(()=>{
  // A tracked controller and null viewer pose exercise input handling only.
  // No XR display, camera permission or physical headset is required.
  const {c,f,reset,key}=probe,h=c.exp.headset,result={}
  reset();h.phone()
  const button={value:0},right={handedness:'right',targetRayMode:'tracked-pointer',
   gamepad:{mapping:'xr-standard',axes:[0,0,0,0],buttons:[button]}}
  const session={inputSources:[right],visibilityState:'visible',requestAnimationFrame:()=>0}
  h.session=session;h.layer={};h.space={}
  const trigger=x=>{button.value=x;h.command(session)}
  const press=()=>{trigger(0);trigger(.81)}
  press()
  result['Simulated XR trigger engages']=f.s.throttle===.81
  h.headFrame(20,{session,getViewerPose:()=>null})
  result['Lost viewer pose releases XR trigger']=!f.s.throttle
  trigger(.81)
  result['Lost viewer pose requires neutral before thrust']=!f.s.throttle
  press();h.pause()
  result['Headset pause immediately releases thrust']=f.paused&&!f.s.throttle
  key('KeyP',true,{repeat:true})
  result['Held headset pause key cannot auto-resume']=f.paused
  if(f.paused)h.pause()
  press();session.visibilityState='visible-blurred';trigger(0)
  session.visibilityState='visible';trigger(.81)
  result['Hidden XR frames cannot arm thrust']=!f.s.throttle
  trigger(0);f.setThrottle(.28);trigger(.81)
  f.reset('earth','dragon');trigger(0)
  result['Headset power restore is bound to the craft']=!f.s.throttle
  h.session=undefined;h.layer=undefined;h.space=undefined
  return result
 })
 await run(()=>{
  probe.moves=[]
  view.canvas.addEventListener('pointermove',e=>probe.moves.push([e.clientX,e.clientY,e.movementX,e.movementY]))
 })
 await p.mouse.move(165,300);await p.mouse.down();await p.mouse.move(183,312)
 const yaw=await run(()=>probe.c.exp.headset.screenYaw)
 await run(()=>window.dispatchEvent(new Event('orientationchange')))
 await p.mouse.move(218,316)
 const after=await run(()=>probe.c.exp.headset.screenYaw)
 check('Phone viewer rotation cancels old look gesture',yaw!==0&&yaw===after,
  yaw!==0&&yaw===after?undefined:{yaw,after,moves:await run(()=>probe.moves)})
 await p.mouse.up()
 if(process.env.TEST_ENGINE!=='webkit'){
  const device=await p.context().newCDPSession(p)
  await device.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:169,y:370}]})
  await device.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:211,y:410}]})
  const touchYaw=await run(()=>probe.c.exp.headset.screenYaw)
  check('Touch drag pans the phone viewer',Number.isFinite(touchYaw)&&touchYaw!==after)
  await run(()=>probe.focus(false))
  await device.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:254,y:431}]})
  check('Phone viewer blur cancels old touch drag',touchYaw===await run(()=>probe.c.exp.headset.screenYaw))
  await device.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await device.detach();await run(()=>probe.focus(true))
 }
 await run(()=>probe.c.exp.headset.close())
 assert.deepEqual(errors,[])
 assert.deepEqual(rows.filter(v=>!v.pass),[])
 console.log('Passed',rows.length,'focus and orientation checks')
}finally{await browser.close()}
