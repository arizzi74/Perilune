// Eight continuous camera takes from the actual simulator. The flight clock is
// independent of GPU latency. Rendered once per frame, without interpolation.
import {strict as assert} from 'node:assert'
import {existsSync,mkdirSync,renameSync,statSync,writeFileSync} from 'node:fs'
import sharp from 'sharp'
import {chapters,fps} from '../src/tour/beyond.ts'
import {pilot} from './browser.mjs'

const options=process.argv.slice(2)
const probe=options.includes('--preview')
const target='checks/atlas10/reel'
const values=options.filter(value=>!value.startsWith('-'))
const width=probe&&!options.includes('--high')?704:1920,height=width*9/16
const shot=(id,n)=>target+'/'+id+'/'+(probe?'probe-':'')+String(n).padStart(4,'0')+'.jpg'
const keep=(id,n)=>!options.includes('--force')&&!probe&&existsSync(shot(id,n))&&statSync(shot(id,n)).size>5000
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a)
const cuts=chapters.filter(c=>(!values.length||values.includes(c.clip))&&Array.from({length:c.length},(_,n)=>n).some(n=>!keep(c.clip,n)))
if(!cuts.length){log('No new frames requested');process.exit(0)}
process.env.OPTICS='ultra'
process.env.SILENT='1'
const {browser,p,base,errors}=await pilot({width,height,local:!process.env.TEST_BASE,quality:'high'})
try{
 p.setDefaultTimeout(280000)
 p.on('console',m=>{if(m.type()==='warning')log(m.text().slice(-445))})
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame,canvas=HTMLCanvasElement.prototype,ctx=canvas.getContext
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  window.api=[]
  canvas.getContext=function(name,...args){
   if(['webgpu','webgl2','webgl'].includes(name))window.api.push(name)
   return ctx.call(this,name,...args)
  }
 })
 log('Loading native WebGPU',width,height)
 await p.goto(base+'?renderer=webgpu&deep=andromeda&vehicle=aurora',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 log(await p.evaluate(()=>[view.optics.status,api,view.optics.output.width,view.optics.output.height]))
 for(const c of cuts){
  const id=c.clip,dir=target+'/'+id
  log('Shooting',id)
  mkdirSync(dir,{recursive:true})
  await p.evaluate(async ({id,count,fps,route})=>{
   const {deepPreset}=await import('/space/src/expedition/deep/model.ts')
   const {contactAxis,contactWorldPoint,contactLocalPoint}=await import('/space/src/expedition/deep/contact-geometry.ts')
   const {startDeep,flyDeep}=await import('/space/src/expedition/deep/flight.ts')
   const {instruments}=await import('/space/src/sim/telemetry.ts')
   const {v,Q,orient}=await import('/space/src/sim/math.ts')
   const {view:g,flight:f,hud:h}=window,rig=g.rig,dt=1/fps
   if(!h.clean)h.toggle()
   f.course=undefined
   g.cameraEffect=undefined
   const url=new URL(route,location.href).searchParams
   const bookmark=url.get('deep')
   f.reset(url.get('start')||'earth',url.get('vehicle'))
   if(bookmark&&!startDeep(f,deepPreset(bookmark,url.get('side'))))throw Error('Invalid bookmark '+bookmark)
   f.paused=false
   f.setRate(1)
   if(id==='city'){
    f.s.deep.answer=f.time+.6
    f.s.deep.pulse=f.time-2.55
    f.s.deep.entered=f.time-4
   }
   if(id==='transit'){
    const d=f.s.deep
    d.answer=f.time-22
    d.entered=f.time-18
    d.local=contactWorldPoint([3800,0,3500])
    f.s.u.copy(v(...contactAxis).multiplyScalar(-121))
    f.d=instruments(f.s,f.e)
   }
   if(id==='lyra'){
    f.s.q.multiply(new Q().setFromAxisAngle(v(0,1),-.19)).multiply(new Q().setFromAxisAngle(v(1),.68)).multiply(new Q().setFromAxisAngle(v(0,0,1),-.416))
    f.setThrottle(.78)
   }
   if(!bookmark)g.maps.focus(f.d.id,g.quality)
   let shotT=0
   if(id==='pelagos'){
    const {externalSystem}=await import('/space/src/expedition/deep/systems.ts')
    const {findGalaxy}=await import('/space/src/expedition/deep/model.ts')
    const {toInertial,lightYear}=await import('/space/src/expedition/galaxy/spatial.ts')
    const system=externalSystem('andromeda'),host=findGalaxy('andromeda')
    // Match the plane of the planet's orbit to the long axis of M31.
    const gaze=host.center.clone().sub(toInertial(system.pos).divideScalar(lightYear)).normalize()
    const right=gaze.clone().cross(v(0,1)).normalize(),up=right.clone().cross(gaze).normalize()
    const radial=up.clone().multiplyScalar(Math.sqrt(1-.13*.13)).addScaledVector(gaze,-.13)
    f.s.p.copy(radial).multiplyScalar(f.d.r)
    f.s.u.copy(right).addScaledVector(gaze,.26).addScaledVector(up,.03409).normalize().multiplyScalar(f.d.ve)
    f.s.q.copy(orient(f.s.u,radial)).multiply(new Q().setFromAxisAngle(v(0,0,1),-.40))
    f.s.control='hold'
    f.d=instruments(f.s,f.e)
    g.cameraEffect=cam=>{
     const k=shotT,range=484+123*k
     cam.quaternion.copy(orient(gaze,up))
     cam.rotateY(.32-.41*k)
     cam.rotateX(-.093+.136*k)
     cam.fov=52+7*k
     cam.position.set(132-67*k,66+23*k,range).applyQuaternion(cam.quaternion)
     cam.updateProjectionMatrix();cam.updateMatrixWorld()
    }
   }
   rig.change('chase')
   rig.update(f,1)
   if(id==='polar')rig.change('cockpit')
   if(id==='city')rig.change('target')
   let index=-1
   const move=()=>{
    ++index
    const t=index/(count-1),k=.55*t+.45*(.5-.5*Math.cos(t*Math.PI))
    shotT=k
    if(index)f.advance(dt*(id==='transit'?10:id==='city'?2.65:1))
    if(id==='andromeda'){
     rig.yaw=-.176+.212*k;rig.pitch=.012-.158*k;rig.zoom=.72+.384*k
    }else if(id==='polar'){
     rig.yaw=-.185+.26*k;rig.pitch=.182-.122*k;rig.zoom=1.218-.282*k
    }else if(id==='midpoint'){
     rig.yaw=.125-.272*k;rig.pitch=.066-.132*k;rig.zoom=1.245+.87*k
    }else if(id==='passage'){
     if(index===2)flyDeep(f,deepPreset('choir'),5)
     rig.pitch=0;rig.yaw=0;rig.zoom=1.04-.04*k
    }else if(id==='city'){
     rig.yaw=-.154+.17*k;rig.pitch=.093-.17*k;rig.zoom=.84-.348*k
    }else if(id==='transit'){
     rig.yaw=.603+2.057*k;rig.pitch=-.186+.32*k;rig.zoom=1.036+.22*k
    }else if(id==='lyra'){
     rig.yaw=-.15+.225*k;rig.pitch=.034-.114*k;rig.zoom=.82+.204*k
    }
   }
   window.shoot=async n=>{
    while(index<n)move()
    const old=g.optics.extra?.frames??0
    await g.optics.warm(()=>g.draw(f,n?dt:1),120000)
    const gpu=g.optics.extra
    if(!g.optics.native||gpu.frames<=old||api.length!==1||api[0]!=='webgpu')throw Error('Native frame missing '+JSON.stringify([n,api,g.optics.status,gpu?.status]))
    if(f.s.destroyed)throw Error('Lost vehicle '+id+' '+n)
    const image=g.optics.output.toDataURL('image/jpeg',.992)
    const deep=f.s.deep
    const details=[n,deep?.id??f.d.id,+(f.time.toFixed(3)),f.s.vehicle,+(f.s.throttle.toFixed(3)),id==='transit'?Math.round(contactLocalPoint(deep.local)[2]):Math.round((f.jump?.fraction??0)*100),g.optics.output.width,g.optics.output.height]
    return {image,details}
   }
   await window.shoot(0)
   await g.optics.extra.device.queue.onSubmittedWorkDone()
  },{id,count:c.length,fps,route:c.route})
  const indices=probe?[0,Math.round(c.length*.29),Math.round(c.length*.54),Math.round(c.length*.77),c.length-1]:Array.from({length:c.length},(_,i)=>i)
  const rows=[]
  for(const n of indices){
   if(keep(id,n))continue
   const {image,details}=await p.evaluate(n=>window.shoot(n),n)
   assert.deepEqual(details.slice(-2),[width,height])
   const jpeg=Buffer.from(image.split(',')[1],'base64')
   const file=shot(id,n)
   assert.ok(jpeg.length>5000,'Incomplete image at '+n)
   rows.push(details)
   if(probe||!(n%12)||n===c.length-1){
    const {channels}=await sharp(jpeg).stats()
    assert.ok(channels.slice(0,3).some(c=>c.stdev>3&&c.mean<245),'Empty plate '+file)
    log(id,JSON.stringify(details))
   }
   writeFileSync(file+'.new',jpeg)
   renameSync(file+'.new',file)
   assert.deepEqual(errors,[])
  }
  writeFileSync(dir+(probe?'/samples.json':'/frames.json'),JSON.stringify(rows))
  if(probe){
   const thumb=416,h=234
   const frames=await Promise.all(indices.map(async(n,i)=>({left:thumb*i,top:0,input:await sharp(shot(id,n)).resize(thumb,h).toBuffer()})))
   await sharp({create:{width:thumb*frames.length,height:h,channels:3,background:'#000'}}).composite(frames).jpeg({quality:93}).toFile(dir+'/strip.jpg')
  }
  if(id==='passage'&&rows.at(-1)?.[0]===c.length-1)assert.equal(rows.at(-1)[1],'choir')
  if(id==='transit'&&rows.at(-1)?.[0]===c.length-1)assert.ok(rows.at(-1)[5]<-3200)
  if(id==='pelagos')assert.equal(rows[0]?.[1],'mw900000000001w2')
 }
 assert.deepEqual(errors,[])
 log('Done')
}finally{await browser.close()}
