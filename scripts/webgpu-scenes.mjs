import {pilot} from './browser.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import sharp from 'sharp'

// Render the real application at fixed simulation times. Native mode must
// remain independent of WebGL across the scene changes in this sweep.
process.env.OPTICS='ultra'
process.env.SILENT='1'
const root='checks/webgpu/'+(process.env.TAG||'flight')
const scenes=(process.env.SCENES||'earth moon:apollo io:starship jupiter jupiter-storm saturn trappiste lich cygnus quasar gargantua mw24w3 site-alps site-ocean site-io').split(' ')
const {p,errors,browser,base}=await pilot({width:+process.env.W||624,height:+process.env.H||390,touch:!!process.env.MOBILE,local:!process.env.TEST_BASE,quality:process.env.Q||'low'})
try{
 mkdirSync(root,{recursive:true})
 p.on('console',m=>{if(m.type()==='warning')console.log(m.text().slice(-800))})
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  const canvas=HTMLCanvasElement.prototype,ctx=canvas.getContext
  window.api=[]
  canvas.getContext=function(name,...args){
   if(['webgpu','webgl2','webgl'].includes(name))window.api.push(name)
   return ctx.call(this,name,...args)
  }
 })
 await p.goto(base+'?renderer=webgpu&start='+(process.env.START||'earth'),{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 await p.evaluate(async()=>{
  if(!view.optics.ultraReady)throw Error('Native renderer unavailable')
  const {placeSite}=await import('/space/src/expedition/sites.ts')
  const {SurfaceVehicle}=await import('/space/src/expedition/surface/vehicle.ts')
  const {Look}=await import('/space/src/expedition/eva/motion.ts')
  const {v}=await import('/space/src/sim/math.ts')
  const {slot}=await import('/space/src/sim/warp.ts')
  const {instruments}=await import('/space/src/sim/telemetry.ts')
  window.placeTestSite=placeSite
  const rider=new SurfaceVehicle(view.ground,flight),suit=v(),look=new Look()
  flight.course=undefined
  if(!hud.clean)hud.toggle()
  window.snapNative=async (label)=>{
   const [key,vehicle='pl01']=label.split(':')
   const g=view,f=flight
   let eye,now=performance.now()
   const draw=()=>key==='hangar'?g.inspect(now+=70):g.draw(f,.017,eye)
   if(controls.eva.active)controls.eva.close()
   if(g.hangar.open)controls.panels.close()
   rider.exit(suit)
   g.ground.observer=undefined
   g.cameraEffect=undefined
   if(key==='hangar'){
    controls.panels.show('hangar')
   }else if(key==='bridge'||key==='airlock'||key==='spacewalk'){
    f.reset('earth',key==='bridge'?'galactica':vehicle)
    eye=controls.eva
    eye.open(key!=='bridge')
    if(!eye.active)throw Error('Missing EVA')
    if(key==='spacewalk'){
     const tick=t=>{for(let i=0;i<t*30;i++)eye.frame(1/30)}
     const render=g.draw
     try{
      g.draw=()=>{}
      eye.command('use');tick(5);eye.command('use');tick(1)
     }finally{g.draw=render}
     if(!eye.outside)throw Error('EVA airlock closed')
    }
   }else if(key.startsWith('dive-')){
    const [,site,kind='sub']=key.split('-')
    if(!placeSite(f,site,vehicle))throw Error('Unknown site '+site)
    const ground=g.ground
    g.rig.update(f,.04)
    g.maps.focus(f.d.id,g.quality)
    ground.update(f,g.maps.tileFiltering)
    suit.copy(ground.group.position).negate().applyQuaternion(ground.group.quaternion.clone().invert())
    suit.x+=8.55;suit.z-=1.75
    suit.y=ground.surfaceHeight(suit.x,suit.z)+1.67
    ground.observer=suit
    if(!rider.deploy(kind,suit))throw Error('Missing vessel '+site)
    look.set(.1,.04)
    for(let i=0;i<60;i++){
     f.advance(.04)
     rider.drive(.04,{forward:kind==='fissure'?0:1,vertical:0,right:0,boost:true,brake:false},look)
     ground.update(f,g.maps.tileFiltering)
    }
    eye={interior:false,overlay(){},camera:cam=>rider.camera(cam)}
   }else if(key.startsWith('fall-')){
    if(!f.falling){
     f.reset('gargantua')
     g.rig.update(f,1)
     f.enterHorizon('gargantua')
     for(let i=0;i<100&&f.jump;i++)f.advance(.1)
    }
    if(!f.falling)throw Error('Missing horizon entry')
    const goal=Number(key.split('-')[1]),age=()=>f.falling.age+(f.tesseract?.age||0)
    for(let i=0;i<400&&age()+1e-8<goal;i++)f.advance(Math.min(.25,goal-age()))
    if(Math.abs(age()-goal)>.001)throw Error('Clock stalled on '+age())
    if(key.endsWith('-inside'))f.tesseract.toggleView(true)
   }else if(key.startsWith('jump-')){
    const [,to,age]=key.split('-')
    if(!f.jump)f.navigate('warp',to)
    let dt=Number(age)-(f.jump?.age??0)
    while(dt>1e-8){
     const n=Math.min(dt,.05);f.advance(n);dt-=n
    }
   }else if(key.startsWith('site-')){
    if(!placeTestSite(f,key.slice(5),vehicle))throw Error('Unknown site '+key)
   }else if(key==='rings'){
    f.reset('saturn',vehicle)
    const orbit=slot('saturn',65000e3,f.e,f.time,0)
    f.s.place('saturn',orbit.p,orbit.u,orbit.q)
    f.d=instruments(f.s,f.e)
   }else if(/^(cockpit|weather|aurora)-/.test(key))f.reset(key.slice(key.indexOf('-')+1),vehicle)
   else if(key!=='here')f.reset(key,vehicle)
   if(f.d.b.atmos>0&&f.d.alt<f.d.b.atmos*1.3)await g.maps.prepareClouds()
   // A newly selected ship resets its rig on the first flight update.
   if(key.startsWith('cockpit-'))g.rig.update(f,.017)
   g.rig.change(key.startsWith('cockpit-')?'cockpit':'chase')
   if(/^(weather|aurora)-/.test(key)){
    if(!g.rig.observe(f,f.d.id,key.startsWith('aurora-')))throw Error('Missing atmospheric view '+key)
    g.rig.weatherSpeed=43200
   }
   f.paused=false
   await g.optics.warm(draw)
   await new Promise(resolve=>setTimeout(resolve,300))
   await g.optics.warm(draw)
   const native=g.optics.extra
   if(!g.optics.native)throw Error('Unavailable '+label+' '+g.optics.status+' '+native?.status)
   if(key==='rings'&&!native.draw.surfaces.includes('ice'))throw Error('Missing Saturn ice field')
   if(key.startsWith('cockpit-')&&!g.rig.first)throw Error('Cockpit mode was not retained')
   draw()
   const png=g.optics.output.toDataURL()
   await native.device.queue.onSubmittedWorkDone()
   return {png,info:{id:f.s.primary,api:[...api],phase:f.jump?.fraction,draws:native.draw.draws,
    programs:native.draw.surfaces,frames:native.frames,reason:native.status,pipes:native.draw.shaders.count}}
  }
 })
 for(const scene of scenes){
  const before=Date.now()
  const {png,info}=await p.evaluate(scene=>window.snapNative(scene),scene)
  const name=scene.replace(/[^\w.-]/g,'-')
  const file=root+'/'+name+'.png'
  writeFileSync(file,Buffer.from(png.split(',')[1],'base64'))
  const {channels}=await sharp(file).stats()
  const means=channels.slice(0,3).map(c=>+c.mean.toFixed(2))
  console.log(scene,Math.round((Date.now()-before)/10)/100+'s',JSON.stringify({...info,means}))
  assert.deepEqual(info.api,['webgpu'])
  assert.ok(info.draws>0)
  assert.ok(channels.slice(0,3).some(c=>c.stdev>2&&c.mean<245),scene+' empty image')
  if(scene.startsWith('jump-'))assert.equal(info.programs.includes('jump'),Number(scene.split('-')[2])<3.45)
  if(scene.startsWith('fall-'))assert.equal(info.programs.includes('tesseract-film'),Number(scene.split('-')[1])>50.8)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
