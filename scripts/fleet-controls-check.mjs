import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'

// One touch context, no animation loop. Exercise actual RCS and mission
// actions, then inspect the centers of the visible touch controls.
const {browser,p,base,errors}=await pilot({width:390,height:844,local:true,touch:true,quality:'low'})
try{
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?station=iss&vehicle=dragon',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 await p.evaluate(async()=>{
  const {controls:c,flight:f,view}=window
  await document.fonts.ready
  window.ops=c.exp.stations
  window.paint=()=>{c.hud.update(true);ops.next=0;ops.tick()}
  window.ev=c.eva
  window.stepEva=n=>{
   const draw=view.draw
   try{
    view.draw=()=>{}
    for(let i=0;i<Math.round(n*20);i++)ev.frame(.05)
   }finally{view.draw=draw}
  }
  window.sites=await import('/space/src/expedition/sites.ts')
  window.incidents=await import('/space/src/expedition/survival.ts')
  window.startStation=(await import('/space/src/expedition/fleet/orbit.ts')).startStation
  window.samples=()=>{
   const fails=[]
   const inspect=(name,selector,modal=false)=>{
    if(!ev.active)paint()
    for(const el of document.querySelectorAll(selector)){
     if(!el.getBoundingClientRect().width||getComputedStyle(el).visibility!=='visible'||el.disabled)continue
     if(modal)el.scrollIntoView({block:'center',behavior:'instant'})
     const r=el.getBoundingClientRect(),at=document.elementFromPoint(r.left+r.width*.5,r.top+r.height*.5)
     const label=el.dataset.eva||el.dataset.jet||el.dataset.station||el.dataset.hold||el.id||el.tagName
     if(!el.contains(at)||r.left<-.5||r.right>innerWidth+.5)
      fails.push([name,label,at?.closest('button')?.outerHTML.slice(0,115)??at?.className,Math.round(r.left),Math.round(r.top)])
    }
   }
   const strip=name=>inspect(name,'#station-strip button')
   const panel=name=>inspect(name,'#station-console button,#station-console select',true)
   const visor=name=>inspect(name,'#eva button,#eva-stick')
   if(ev.active)ev.close()
   ops.close()
   c.action('station-start/iss')
   strip('ISS')
   view.rig.update(f,.017)
   ops.choose('camera');strip('Port camera');inspect('Port stick','#port-camera .port-stick')
   if(!view.rig.portScope||document.querySelector('#port-camera').hidden)fails.push(['Missing sight'])
   for(const cue of document.querySelectorAll('.port-leader,.port-data')){
    const a=cue.getBoundingClientRect()
    for(const fixed of document.querySelectorAll('#command,#stick,#rolls,#instrument,#station-strip,#systems')){
     if(getComputedStyle(fixed).visibility==='hidden')continue
     const b=fixed.getBoundingClientRect()
     if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
      fails.push(['Camera overlap',cue.className,fixed.id,[a.x,a.y,a.width,a.height],[b.x,b.y,b.width,b.height]])
    }
   }
   ops.choose('assist');strip('Camera assist')
   ops.choose('speed');strip('Camera 5x')
   ops.choose('assist');ops.choose('camera')
   if(view.rig.portScope||!document.querySelector('#port-camera').hidden)fails.push(['Sight left on'])
   inspect('RCS','#rolls button,#stick')
   ops.choose('active');panel('ISS approach')
   ops.choose('select');panel('stations')
   ops.choose('lunar');panel('sortie')
   ops.choose('lunar-start');strip('joined')
   ops.choose('release');strip('release')
   f.reset('earth','galactica')
   c.action('rescue');panel('rescue')
   ops.choose('rescue-call');strip('rescue ready')
   ops.choose('rescue-dock');strip('inbound')
   for(let i=0;i<72;i++)f.advance(.5)
   strip('latched');ops.choose('rescue');panel('evacuation')
   ops.choose('rescue-stop')
   c.action('eva');visor('bridge')
   ev.command('routes');inspect('routes','#eva .eva-popup button',true)
   ev.command('dismiss');ev.close()
   f.reset('earth','pl01')
   incidents.configure(f.s,true);incidents.emergency(f,'engine')
   c.action('spacewalk');visor('airlock')
   ev.command('use');stepEva(4.5);visor('outer hatch')
   ev.command('use');stepEva(.4);visor('space')
   ev.command('visor');visor('hidden')
   ev.command('restore');ev.close()
   sites.placeSite(f,'mars','starship')
   c.action('spacewalk')
   ev.command('use');stepEva(4.5);ev.command('use');stepEva(.4);visor('surface')
   ev.command('vehicle');inspect('deploy','#eva .eva-popup button',true)
   ev.command('dismiss');ev.close()
   return fails
  }
  paint()
 })
 const tap=key=>p.locator('#station-strip [data-station="'+key+'"]').last().tap({timeout:120000})
 await tap('camera')
 await p.locator('#port-camera .port-stick').tap({timeout:120000})
 assert.equal(await p.evaluate(()=>controls.hud.translationMode),false)
 await p.locator('#port-camera .port-stick').tap({timeout:120000})
 assert.equal(await p.evaluate(()=>controls.hud.translationMode),true)
 await tap('assist')
 assert.ok(await p.evaluate(()=>view.rig.portScope))
 assert.ok(await p.evaluate(()=>flight.s.station.assist))
 const r=await p.locator('#rolls [data-hold="KeyU"]').boundingBox()
 const touch=await p.context().newCDPSession(p)
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}]})
 const handoff=await p.evaluate(()=>{controls.frame(.1);return {active:flight.s.station.assist,t:flight.translation.z}})
 await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 await touch.detach()
 assert.ok(!handoff.active&&handoff.t<0,JSON.stringify(handoff))
 const fails=[]
 for(const [width,height] of [[320,568],[360,740],[390,844],[430,932],[740,960],[768,1024],[568,320],[667,375],[844,390],[915,412]]){
  await p.setViewportSize({width,height})
  const bad=await p.evaluate(()=>samples())
  if(bad.length){console.log(width,bad.slice(0,10));fails.push(...bad)}
  else console.log('Touch controls passed',width,height)
 }
 assert.equal(fails.length,0)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
