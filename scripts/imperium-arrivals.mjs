import assert from 'node:assert/strict'

// From a local Vite server run node scripts/imperium-controls.mjs --arrivals
// to check gate and map landings without drawing the whole flight in real time.
export async function arrivals({p,press,step,finishGuidance,check,kind,sizes,touch}){
 console.log(kind,'testing orbital arrivals')
 const dimensions=touch?[...sizes,[320,480],[414,320],[430,932],[915,412],[1024,512]]:sizes
 const checkHelm=stage=>check(stage,'#imperium-port button,#imp-hop select,#touch-thrust button,#stick',
  '.imp-instruments,.imp-keys,.imp-arrival .imp-keys button',dimensions)
 const resize=([width,height])=>p.setViewportSize({width,height})
 const map='#view-switch [data-action="map"]'
 const state=()=>p.evaluate(()=>{
  const {s,d,startCount,port,guidance,time,liners}=flight
  return {ship:s.vehicle,id:d.id,startCount,time,site:port?.id,auto:port?.auto,ground:s.onGround,
   prop:s.prop,failed:s.destroyed,ap:guidance?.mode,gate:liners.arrived,links:liners.links}
 })
 const start=async ship=>{
  await p.evaluate(ship=>{
   flight.reset('earth',ship)
   flight.s.prop*=.96
   controls.heighliner.update(true)
   controls.imperium.update(true)
   hud.update(true)
  },ship)
  await press(map)
 }
 const power=async(ship,id,button,layout=false)=>{
  const before=await state()
  assert.equal(before.id,id)
  assert.equal(before.ship,ship)
  assert.ok(!before.site&&!before.ap&&!before.ground)
  await press(button)
  const burn=await state()
  assert.equal(burn.ap,'land',JSON.stringify(burn))
  assert.ok(!burn.gate&&!burn.site)
  assert.ok(await p.locator('#hx-flight').isHidden())
  assert.ok(await p.locator('#imperium-here').isHidden())
  await p.evaluate(()=>{
   for(let n=0;n<1500&&flight.ap&&!flight.port;n++)controls.frame(.2)
   controls.imperium.update(true);hud.update(true)
  })
  const captured=await state()
  assert.ok(captured.site===id&&captured.auto&&!captured.ground,JSON.stringify(captured))
  console.log(kind,ship,id,'acquired local approach')
  assert.ok(await p.locator('#imp-walk').isHidden())
  if(layout&&id==='arrakis')await checkHelm('gate-capture')
  assert.ok(await finishGuidance())
  const landed=await state()
  assert.equal(landed.ship,ship)
  assert.equal(landed.site,id)
  assert.equal(landed.startCount,before.startCount)
  assert.deepEqual(landed.links,before.links)
  assert.ok(landed.ground&&!landed.failed&&landed.prop<before.prop&&landed.time>before.time+100,JSON.stringify(landed))
  assert.ok(await p.locator('#imp-walk').isVisible())
  if(layout){
   if(id==='arrakis')await checkHelm('gate-landed')
   if(touch)await resize(id==='arrakis'?[320,568]:id==='caladan'?[480,320]:[844,390])
   assert.ok(await p.locator('#imp-walk span').isVisible(),'Missing airlock caption')
   await press('#imp-walk')
   assert.equal(await p.evaluate(()=>controls.eva.mode),'airlock')
   await press('[data-eva="back"]')
   assert.equal(await p.evaluate(()=>controls.eva.active),false)
   assert.deepEqual(await state(),landed)
   if(touch)await resize(sizes[0])
  }
  console.log(kind,ship,id,button,'powered landing passed',layout?'including airlock':'')
 }
 const pairs=[['ornithopter','arrakis'],['ixian','ix'],['lighter','caladan']]
 for(const [ship,id] of pairs){
  await start(ship)
  await press('#map-heighliner')
  const search=p.locator('.hx-lookup input')
  await search.fill(id)
  await search.press('Enter')
  await press('[data-hx-action="auto"]')
  await step(12)
  assert.ok(await p.locator('#hx-land').isHidden())
  await step(13)
  assert.equal((await state()).gate,id)
  console.log(kind,ship,id,'cleared gate')
  assert.ok(await p.locator('.hx-arrival #hx-land').isVisible())
  assert.match(await p.locator('#hx-land').getAttribute('title'),/Powered landing/)
  if(id==='arrakis')await check('gate-arrival','#hx-flight button,#touch-thrust button,#rolls button,#stick','.hx-helm,.hx-readings,.hx-readouts',dimensions)
  if(touch&&id==='arrakis'){
   await resize([414,320])
   assert.ok(await p.locator('#hx-land span').isVisible(),'Land caption missing in compact landscape')
   await resize(sizes[0])
  }
  if(id==='ix')await press('.hx-path')
  await power(ship,id,id==='ix'?'.hx-land':'#hx-land',id==='arrakis')
 }
 for(const [ship,id] of pairs){
  await start(ship)
  const search=p.locator('#map-search')
  await search.fill(id)
  await search.press('Enter')
  await press('#map-go')
  assert.ok(await finishGuidance())
  assert.ok(await p.locator('#imperium-here').isVisible())
  if(id==='caladan')await check('map-orbit','#imperium-here,#target,.flight-shortcuts button','.flight-shortcuts',dimensions)
  await power(ship,id,'#imperium-here',id==='caladan')
 }
 // A stationary approach in front of the bore can also land locally.
 await p.evaluate(()=>{
  flight.reset('ix','ixian')
  controls.heighliner.start(new URLSearchParams('from=ix&heighliner=arrakis'))
 })
 await power('ixian','ix','#hx-land',true)
}
