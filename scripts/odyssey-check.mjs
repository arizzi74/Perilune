// Run against the local Vite server. Freeze only the animation loop, then
// advance the flight with the same integrator used by the interactive app.
import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'

const option=k=>process.argv.includes('--'+k),touch=option('touch'),quiet=option('reduced')
const late=option('late-ground')
if(late)assert.ok(option('swarm'),'Start in orbit with --swarm to test the first terrain download')
const native=!option('webgl')&&process.env.TEST_ENGINE!=='webkit'
const renderer=native?'webgpu':'webgl'
const width=+(process.env.WIDTH||(touch?390:1280)),height=+(process.env.HEIGHT||(touch?844:720))
const ship=process.env.SHIP||'pl01'
const dir='odyssey/'+(process.env.OUT||[renderer,ship,width,quiet?'quiet':'animation'].join('-'))
const ages=(process.env.AGES||'0,6,14,24,34,46,54,56,58,59.7,61.75,66.4,71,79,96').split(',').map(Number)
process.env.SILENT='1'
process.env.OPTICS=native?'ultra':'cinema'
const start=Date.now(),log=(...a)=>console.log(Math.round((Date.now()-start)/1000)+'s',...a)
await mkdir('checks/'+dir,{recursive:true})
const {p,errors,browser,base,shot}=await pilot({width,height,local:!process.env.TEST_BASE,quality:touch?'low':'high',touch})
const click=key=>p.locator('[data-action="'+key+'"]').filter({visible:true}).first()[touch?'tap':'click']()
async function chart(label,changed){
 const before=await p.evaluate(()=>flight.snapshot())
 const icon=await p.locator('#target-img').evaluate(async img=>{
  await img.decode()
  return {own:img.src.startsWith('data:image/'),width:img.naturalWidth}
 })
 assert.equal(icon.own,changed,'Stale target in '+label)
 assert.ok(icon.width>=64)
 await click('map')
 await p.locator('#map-panel').waitFor()
 const marker=await p.evaluate(async()=>{
  controls.exp.tick(0)
  await new Promise(resolve=>requestAnimationFrame(resolve))
  controls.map.draw(true)
  const j=controls.map.hit.find(point=>point.id==='jupiter')
  return j&&[j.x,j.y]
 })
 assert.ok(marker?.every(Number.isFinite),'Missing Jupiter marker')
 await shot(dir+'/map-'+label)
 await click('flight')
 await p.locator('#map-panel').waitFor({state:'hidden'})
 assert.deepEqual(await p.evaluate(()=>flight.snapshot()),before,'Map changed the active flight')
}
async function draw(label,age=0){
 const data=await p.evaluate(async({age,native})=>{
  const f=flight,rig=view.rig,o=view.optics,update=()=>view.draw(f,0)
  const since=f.odyssey?.since
  if(age>0){
   if(since===undefined)throw Error('Missing clock')
   let guard=0
   while(f.time-since<age-1e-6&&guard++<4000)f.advance(Math.min(1/10,age-(f.time-since)))
   if(Math.abs(f.time-since-age)>.001)throw Error('Timeline desynchronized')
  }
  controls.exp.tick(0)
  hud.update(true)
  await new Promise(resolve=>requestAnimationFrame(resolve))
  const prior=o.frames
  for(let i=0;i<32;i++){
   await o.warm(update,240000)
   update()
   if(!native||o.native&&o.frames>prior&&!o.waitingForFrame)break
   if(!o.native)throw Error('Renderer fallback '+JSON.stringify(o.diagnostics))
   await new Promise(resolve=>setTimeout(resolve,75))
  }
  if(native&&(!o.native||o.frames<=prior||o.waitingForFrame))throw Error(JSON.stringify(o.diagnostics))
  if(!native&&o.native)throw Error('Expected WebGL')
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  const root=document.querySelector('#odyssey')
  const bad=[...root.querySelectorAll('button,strong,small')].filter(el=>{
   const rect=el.getBoundingClientRect()
   return el.clientWidth&&(rect.left<-.5||rect.right>innerWidth+.5||rect.bottom>innerHeight+.15||rect.top<-.5||el.scrollWidth>el.clientWidth+3)
  }).map(el=>el.textContent||el.className)
  const monolith=view.ground.group.getObjectByName('Lunar monolith')
  const giant=view.sky.planets.get('jupiter')
  return {renderer:o.output?.dataset?.renderer,mode:rig.mode,stage:f.odyssey?.chapter,caption:root.innerText.trim().split('\n').slice(0,2).join(' '),
   primary:f.s.primary,ship:f.s.vehicle,detail:rig.odysseyDetail,landed:f.s.onGround,visible:!root.hidden,monolith:!!monolith?.visible,giant:giant?.visible,
   nova:!!view.sky.nova?.mesh.visible,shell:!!view.sky.swarm?.shell.visible,slabs:!!view.sky.swarm?.flight.visible,bad}
 },{age,native})
 assert.deepEqual(data.bad,[])
 if(!option('controls')){
  await shot(dir+'/'+label)
  const s=await sharp('checks/'+dir+'/'+label+'.png').removeAlpha().stats()
  const mean=s.channels.slice(0,3).reduce((a,c)=>a+c.mean/3,0)
  assert.ok(mean>1.6&&mean<252,label+' luminance '+mean)
  log(label,data.caption||data.mode,mean.toFixed(2),data.renderer)
 }else log(label,data.caption||data.mode)
 return data
}
try{
 p.setDefaultTimeout(300000)
 p.on('console',m=>{if(m.type()==='warning'&&/shader|render|webgpu|error|fallback/i.test(m.text()))log('warning',m.text().slice(-440))})
 if(quiet)await p.emulateMedia({reducedMotion:'reduce'})
 await p.addInitScript(()=>{const raf=requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?journey='+(option('swarm')?'swarm':'odyssey')+'&renderer='+renderer+'&vehicle='+ship,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'))
 await p.evaluate(()=>document.fonts.ready)
 log('ready',renderer,ship,width,height)
 if(!option('swarm')){
  const landing=await draw('landing')
  assert.ok(landing.landed&&landing.monolith&&landing.primary==='moon'&&landing.visible&&landing.stage==='landing')
  await click('odyssey/pulse')
  const signal=await draw('pulse',2.1)
  assert.equal(signal.stage,'moon')
  await click('odyssey/lens')
  assert.ok((await draw('detail',7.4)).detail)
  await click('odyssey/lens')
  assert.ok(!(await draw('message',8.4)).detail)
  if(option('clean')){
   await p.evaluate(()=>hud.toggle())
   await draw('message-clean',8.4)
   await p.evaluate(()=>hud.toggle())
   await draw('ready',8.5)
  }
  await click('odyssey/follow')
  await p.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect?.target?.tagName==='CANVAS').map(a=>a.finished)))
 }
 if(option('clean'))await p.evaluate(()=>hud.toggle())
 for(const age of ages){
  const scene=await draw('swarm-'+age,age)
  assert.equal(scene.primary,'jupiter')
  assert.equal(scene.stage,'jupiter')
  assert.equal(scene.ship,ship)
  // Settled plates become part of the mantle. Separate instances only
  // reappear as ejecta for the first moments of the ignition.
  assert.equal(scene.slabs,age<.94*56||age>58.2&&age<60.8)
  assert.equal(scene.shell,age>.11*56&&age<61)
  assert.equal(scene.giant,age<61)
  assert.equal(scene.nova,age>=51)
  if(option('chart')&&[0,24,55,59.7,96].includes(age)){
   await chart(age,age>=9)
   await draw('return-'+age,age)
  }
  if(!option('clean')&&(age>=20&&age<30||age>56&&age<61)){
   await click('odyssey/lens')
   assert.ok((await draw('detail-'+age)).detail)
   await click('odyssey/lens')
   assert.ok(!await p.evaluate(()=>view.rig.odysseyDetail))
  }
 }
 if(option('clean'))await p.evaluate(()=>hud.toggle())
 if(ages.at(-1)>=96){
  await draw('outcome')
  const state=()=>p.evaluate(()=>[...flight.s.p.toArray(),...flight.s.u.toArray(),flight.time])
  const before=await state()
  await click('odyssey/free')
  assert.equal((await draw('free')).visible,false)
  await click('roam')
  await click('odyssey/frame')
  assert.ok((await draw('reframed')).nova)
  await click('roam')
  await click('odyssey/restore')
  const restored=await draw('restored')
  assert.ok(!restored.nova&&!restored.shell&&!restored.slabs&&restored.stage===undefined)
  assert.deepEqual(await state(),before)
  if(option('chart'))await chart('restored',false)
  await p.evaluate(()=>controls.action('journey/second-sun'))
  const outcome=await draw('second-sun')
  assert.equal(outcome.primary,'jupiter')
  assert.ok(outcome.nova&&!outcome.slabs)
  // Keep the first view of Europa on neutral samplers for one complete
  // frame. The decoded maps must allocate full-size GPU storage on arrival.
  let release
  if(late){
   const pending=new Promise(done=>{release=done})
   await p.route(/\/maps\/(lunar|stone)\.webp$/,async route=>{await pending;await route.continue()})
  }
  await click('journey/europa-dawn')
  const ice=await draw('europa')
  assert.ok(ice.nova&&ice.primary==='europa'&&ice.visible&&ice.landed)
  if(late){
   const dimensions=()=>p.evaluate(()=>{
    const {lunar,stone}=view.ground.uniform
    return [lunar,stone].map(({value:t})=>[t.image.width,t.image.height])
   })
   const prior=await dimensions()
   release()
   assert.deepEqual(prior,[[1,1],[1,1]])
   await p.evaluate(()=>view.ground.preload())
   assert.ok((await dimensions()).flat().every(size=>size>1))
   assert.ok((await draw('europa-textured')).nova)
  }
  const ground=await state()
  await click('odyssey/restore')
  const home=await draw('ice-restored')
  assert.ok(home.primary==='europa'&&home.landed&&!home.nova&&!home.visible)
  assert.deepEqual(await state(),ground)
 }
 assert.deepEqual(errors,[])
 log('PASS',dir)
}finally{await browser.close()}
