import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

// The development server exposes deterministic stepping. Use real page
// buttons and the real planning worker for every route and persistence test.
const touch=process.argv.includes('--touch'),engine=process.env.TEST_ENGINE||'chromium'
const sizes=touch?[[390,844],[320,568],[480,320],[844,390],[810,1080]]:[[1312,832],[1067,725],[928,620],[790,536]]
const [[width,height]]=sizes
const root='checks/roam/'+engine+(touch?'-mobile':'-desktop')
await mkdir(root,{recursive:true})
process.env.SILENT='1'
const {browser,p,base,errors}=await pilot({width,height,quality:'low',local:true,touch})
const tap=async selector=>{
 const el=p.locator(selector).filter({visible:true}).first()
 await el[touch?'tap':'click']({timeout:18000})
}
const act=name=>tap('#panel [data-action="'+name+'"]')
const verify=async label=>{
 for(const [w,h] of sizes){
  await p.setViewportSize({width:w,height:h})
  const defects=await p.evaluate(async()=>{
   await document.fonts.ready
   await new Promise(resolve=>requestAnimationFrame(resolve))
   const parts=[...document.querySelectorAll('#panel,.panel-body,.roam-hero,.roam-tools,.roam-neighbor,.drive-options,.drive-options button,.orbit-fields,.route-footer,#forecast,#forecast>div,.destination,.roam-tabs,.gate-plot,.imp-keys,.crew-route,.crew-portrait,.crew-options,.crew-options button,.crew-actions,.passage-strip,.passage-strip b')]
   const errors=parts.filter(e=>e.clientWidth&&e.scrollWidth-e.clientWidth>3).map(e=>[e.id||e.className,e.scrollWidth-e.clientWidth])
   // A narrow layout may replace the Target label with a crosshair.
   // Check both together so their independent breakpoints cannot hide both.
   for(const button of document.querySelectorAll('#panel .destination .target-only')){
    if(!button.clientWidth)continue
    const text=button.textContent.trim()&&parseFloat(getComputedStyle(button).fontSize)>0
    const icon=button.querySelector('svg')?.getBoundingClientRect()
    if(!text&&!(icon?.width&&icon.height))errors.push(['Target has no visible label or icon'])
   }
   const [brand,tabs,tools]=['#location','#view-switch','.top-tools'].map(key=>document.querySelector(key).getBoundingClientRect())
   const clash=(a,b)=>a.width&&b.width&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>1
   if(clash(brand,tabs)||clash(tabs,tools))errors.push(['header overlap',brand.right,tabs.left,tabs.right,tools.left])
   return errors
  })
  if(w===width||defects.length||w===320)await p.screenshot({path:root+'/'+label+'-'+w+'.png',animations:'disabled'})
  assert.deepEqual(defects,[],label+' '+w+'×'+h+' layout')
 }
 await p.setViewportSize({width,height})
 console.log(label,'passed')
}
const update=async(run=false)=>p.evaluate(run=>{
 const {flight:f}=window
 if(run)for(let i=0;i<9800&&f.ap;i++){f.advance(.143);controls.panels.book.observe(f)}
 view.rig.update(f,0)
 hud.update(true)
 controls.heighliner.update(true)
 controls.imperium.update(true)
 return {id:f.s.primary,auto:f.ap,gate:f.liners.links.earth,ship:f.s.vehicle,land:f.s.onGround,prop:f.s.prop,clock:f.time,status:f.events[0]?.text}
},run)
const forecast=async()=>{await p.waitForFunction(()=>document.querySelector('#forecast b,#forecast .alert'))
 console.log('forecast:',(await p.locator('#forecast').innerText()).replaceAll('\n',' '))}
const enter=async args=>{
 await p.goto(base+'?renderer=webgl&'+args,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.controls&&!document.querySelector('#boot'))
 await update()
}
try{
 await p.addInitScript(()=>{const raf=requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await enter('roam=1')
 await verify('nearby')
 await act('pin/moon')
 await act('neighbors/pins')
 assert.equal(await p.locator('.roam-neighbor b').first().innerText(),'Moon')
 await act('roam-save')
 await act('plot/moon')
 await forecast()
 await verify('jump')
 await act('propulsion/warp')
 await forecast()
 assert.equal(await p.locator('#panel [data-action=engage]').isDisabled(),true)
 assert.match(await p.locator('#forecast').innerText(),/Asterion/)
 await act('propulsion/heighliner')
 await forecast()
 assert.equal(await p.locator('#panel [data-action=engage]').isDisabled(),true)
 await act('propulsion/conventional')
 await forecast()
 assert.match(await p.locator('#forecast').innerText(),/3d/)
 await verify('powered')
 await act('engage')
 assert.equal(await p.evaluate(()=>flight.guidance?.mode),'transfer')
 const lunar=await update(true)
 assert.equal(lunar.id,'moon')
 assert.equal(lunar.auto,false)
 await tap('#location')
 await act('supply')
 assert.equal(await p.evaluate(()=>!!flight.tender),true)
 const full=await update(true)
 assert.ok(full.prop>lunar.prop)
 await tap('#location')
 await act('roam-save')
 await act('neighbors/pins')
 assert.equal(await p.locator('.roam-neighbor b').first().innerText(),'Moon')
 await enter('continue=1')
 assert.deepEqual(await p.evaluate(()=>[flight.s.primary,flight.paused,flight.s.prop,controls.panels.book.pins[0]?.id]),['moon',true,full.prop,'moon'])
 await tap('#location')
 await act('continue/1')
 assert.equal(await p.evaluate(()=>flight.s.primary),'earth')
 await tap('#course-buttons [data-action=route]')
 await act('propulsion/jump')
 await act('engage')
 assert.equal(await p.evaluate(()=>!!flight.jump),true)
 assert.equal((await update(true)).id,'moon')
 await p.evaluate(()=>{flight.reset('moon','pl01');controls.action('plot/io/orbit/heighliner')})
 await forecast()
 assert.equal(await p.locator('#panel [data-action=engage]').isDisabled(),true)
 assert.match(await p.locator('#forecast').innerText(),/fuel stop/)
 await act('fuel-stop')
 await forecast()
 assert.equal(await p.locator('#panel [data-action=engage]').isDisabled(),false)
 assert.deepEqual(await p.locator('.passage-strip b').allTextContents(),['Earth','Jupiter'])
 await verify('connections')
 await act('engage')
 assert.equal(await p.evaluate(()=>flight.pending?.refuel),true)
 const io=await update(true)
 assert.deepEqual([io.id,io.auto,io.ship],['io',false,'pl01'])
 await p.evaluate(()=>{flight.reset('earth','pl01');controls.action('plot/proximab/orbit/warp/487/32')})
 await forecast()
 await act('boarding')
 await verify('switch-drive')
 await act('board-pick/enterprise')
 await act('board-back')
 assert.deepEqual(await p.evaluate(()=>[controls.panels.course().target,controls.panels.course().km,controls.panels.course().inc,flight.s.vehicle]),['proximab',487,32,'pl01'])
 await act('boarding')
 await act('board-pick/enterprise')
 await act('board-ship/enterprise')
 assert.deepEqual(await p.evaluate(()=>[flight.handover?.to,flight.s.vehicle]),['enterprise','pl01'])
 await p.evaluate(()=>{for(let i=0;i<32;i++)flight.advance(.1);controls.action('abort');controls.frame(.1)})
 assert.deepEqual(await p.evaluate(()=>[flight.s.vehicle,!!flight.handover,!!controls.panels.open]),['pl01',false,false])
 await p.evaluate(()=>controls.action('plot/proximab/orbit/warp/487/32'))
 await act('boarding')
 await act('board-pick/enterprise')
 await act('board-ship/enterprise')
 const boarded=await update(true)
 assert.equal(boarded.ship,'enterprise')
 await p.evaluate(()=>controls.frame(.016))
 assert.deepEqual(await p.evaluate(()=>[controls.panels.name,controls.panels.course().target,controls.panels.course().km,controls.panels.course().inc,controls.panels.course().propulsion,flight.ap]),['route','proximab',487,32,'warp',false])
 await forecast()
 await verify('warp')
 await p.locator('#cruise-level').selectOption('7')
 await p.locator('#cruise-level').selectOption('8')
 await p.locator('#inclination').fill('32')
 await forecast()
 await act('engage')
 assert.deepEqual(await p.evaluate(()=>[!!flight.jump,flight.guidance?.cruise?.level,flight.guidance?.inc]),[false,8,32])
 const proxima=await update(true)
 assert.equal(proxima.id,'proximab')
 assert.equal(proxima.auto,false)
 await p.evaluate(()=>{flight.reset('caladan','asterion');controls.action('roam')})
 await act('boarding')
 await act('board-pick/ornithopter')
 await verify('crew')
 await act('board-ship/ornithopter')
 const kite=await update(true)
 assert.equal(kite.ship,'ornithopter')
 await p.evaluate(()=>controls.frame(.016))
 assert.equal(await p.evaluate(()=>controls.panels.open),false)
 assert.equal(await p.evaluate(()=>controls.panels.book.stops[0]?.state.body.vehicle),'ornithopter')
 await p.evaluate(()=>controls.action('plot/arrakis/land/heighliner'))
 await forecast()
 await verify('network')
 await act('engage')
 assert.deepEqual(await p.evaluate(()=>[!!flight.jump,flight.guidance?.target,flight.pending?.target]),[false,'caladan','arrakis'])
 const arrival=await update(true)
 assert.deepEqual([arrival.land,arrival.id,arrival.auto,arrival.ship],[true,'arrakis',false,'ornithopter'])
 await tap('#imp-hold')
 await p.evaluate(()=>{for(let i=0;i<80;i++)flight.advance(.1)})
 await update()
 await verify('local')
 await tap('#imp-field')
 assert.equal(await p.evaluate(()=>!!flight.port?.settling),true)
 await update(true)
 await tap('#location')
 await verify('landed')
 await act('supply')
 assert.equal(await p.evaluate(()=>flight.s.spec.propellant===flight.s.prop),true)
 assert.deepEqual(errors.filter(e=>!(engine==='webkit'&&e.endsWith(' Load request cancelled')&&e.includes('/space/src/'))),[])
 console.log('Free roam, pins, all four propulsion methods, changing ships, service, surface and recovery passed')
} catch(e){
 console.error('visible',await p.locator('body').innerText().then(s=>s.slice(-660)))
 await p.screenshot({path:root+'/failed.png'})
 throw e
} finally {await browser.close()}
