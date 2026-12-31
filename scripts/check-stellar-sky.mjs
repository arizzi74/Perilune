// Run node scripts/check-stellar-sky.mjs against local Vite on port 5178.
// Optional --stills writes small frames for visual review. Use --cinema
// for a portrait HDR exposure check. Append scene IDs for a shorter run.
// Render only the sky so sampling differences on terrain or vehicles cannot mask
// an inertial pointing, exposure or clock regression.
import {chromium} from 'playwright'
import {existsSync} from 'node:fs'
import {mkdir,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {strict as assert} from 'node:assert'
const out='checks/environment/sky/'
const stills=process.argv.includes('--stills')
const cinema=process.argv.includes('--cinema')
const fixtures=['lich','quasar','mw51705241857w3','mw201a','mw100000000000a','mw1r1','kepler16b','cygnus']
const subset=process.argv.slice(2).filter(s=>!s.startsWith('--'))
for(const id of subset)assert.ok(fixtures.includes(id),'Unknown fixture '+id)
if(stills)await mkdir(out,{recursive:true})
const local=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux-arm64/chrome-headless-shell'
const executablePath=[process.env.CHROMIUM,chromium.executablePath(),local].find(p=>p&&existsSync(p))
const browser=await chromium.launch({executablePath,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
 const page=await browser.newPage({viewport:{width:384,height:216},deviceScaleFactor:1})
 const faults=[]
 page.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,2000))})
 page.on('pageerror',m=>faults.push(String(m.stack)))
 page.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url())})
 const url='http://127.0.0.1:5178/space/stellar-test.html'
 await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><canvas></canvas>'}))
 await page.goto(url)
 await page.evaluate(async ({stills,cinema})=>{
  const [T,{Flight},{Rig},{Stellar},{Textures},{B},{RAD,forward,right,up,orient,v,LIGHT}]=await Promise.all([
   import('./node_modules/three/build/three.module.js'),import('./src/sim/flight.ts'),import('./src/view/rig.ts'),
   import('./src/view/stellar.ts'),import('./src/view/assets.ts'),import('./src/sim/world.ts'),import('./src/sim/math.ts')
  ])
  const canvas=document.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:false,preserveDrawingBuffer:true})
  const Optics=cinema?(await import('./src/expedition/optics/index.ts')).Optics:undefined
  const gl=renderer.getContext(),maps=new Textures(renderer),scene=new T.Scene()
  await maps.load('milkyway',0)
  const u=value=>({value})
  const ref={uRight:u(v()),uUp:u(v()),uLook:u(v()),uSize:u(new T.Vector2()),uClip:u(new T.Vector4(0,0,1,1)),time:u(0)}
  const layer=new Stellar(scene,ref,maps)
  const diff=(a,b)=>{
   let sum=0,large=0,max=0
   for(let i=0;i<a.length;i+=4){
    const delta=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))
    if(delta>5)large++
    max=Math.max(max,delta);sum+=delta
   }
   return {mean:+(sum*4/a.length).toFixed(4),max,large}
  }
  const metrics=a=>{
   let total=0,black=0,bright=0,white=0
   for(let i=0;i<a.length;i+=4){
    const y=.213*a[i]+.715*a[i+1]+.072*a[i+2]
    total+=y
    if(y<2)black++
    if(y>=61)bright++
    if(y>248)white++
   }
   return {mean:+(total*4/a.length).toFixed(2),bright,white,black}
  }
  window.check=id=>{
   const f=new Flight(id)
   const rig=new Rig(),cam=rig.camera
   cam.aspect=cinema?9/16:16/9
   rig.update(f,1/60)
   const isQ=id==='quasar'
   const photos={},report={id}
   const read=(name='',w=384,h=216,controls={})=>{
    if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h)
    cam.aspect=w/h;cam.updateProjectionMatrix();cam.updateMatrixWorld()
    ref.uLook.value.copy(forward(cam.quaternion));ref.uRight.value.copy(right(cam.quaternion));ref.uUp.value.copy(up(cam.quaternion))
    ref.time.value=f.clock;ref.uSize.value.set(1/cam.projectionMatrix.elements[0],1/cam.projectionMatrix.elements[5])
    layer.update(f,f.s.absolute(f.e).add(cam.position),!!controls.quiet)
    // Hold the camera and lens map fixed to isolate fine gas motion.
    if(controls.elapsed){
     const dt=controls.elapsed*LIGHT/B.quasar.r
     layer.uniforms.diskCycle.value+=dt/Math.sqrt(54)
     layer.uniforms.jetTime.value+=dt
    }
    if(controls.unfiltered)layer.uniforms.diskRate.value=0
    const optics=controls.optics
    if(optics){
     renderer.autoClear=false
     optics.begin(f,'high',true)
     renderer.clear()
    }
    renderer.render(scene,cam)
    if(optics){
     optics.foreground()
     optics.finish(f,1/60)
     optics.display()
     renderer.autoClear=true
    }
    if(gl.isContextLost())throw Error('WebGL context lost')
    const data=new Uint8Array(w*h*4)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
    if(name&&stills)photos[name]=canvas.toDataURL('image/png').split(',')[1]
    return data
   }
   if(cinema){
    const optics=new Optics(renderer)
    optics.mode='cinema'
    report.phone=metrics(read('phone',216,384,{optics}))
    report.hdr=optics.active
    optics.release()
    return {photos,report}
   }
   const frame=read('chase')
   report.chase=metrics(frame);report.fov=cam.fov
   f.paused=true;f.advance(.25)
   report.pause=diff(frame,read())
   if(isQ||id==='lich'){
    if(id==='lich'){
     const at=read('',384,216,{quiet:true})
     f.clock+=9.45
     report.quiet=diff(at,read('',384,216,{quiet:true}));f.clock-=9.45
    }else{
     report.normal=diff(frame,read('',384,216,{unfiltered:true}))
     f.watchOrbit()
     report.rate=f.actualRate
     const filtered=read('fast')
     report.diskRate=layer.uniforms.diskRate.value
     report.fastPause=diff(filtered,read())
     const data=[[],[]]
     for(const unfiltered of [false,true]){
      let prior=read('',192,108,{unfiltered})
      for(let i=1;i<=5;i++){
       const next=read('',192,108,{unfiltered,elapsed:i*f.actualRate/24})
       data[+unfiltered].push(diff(prior,next).mean);prior=next
      }
     }
     report.change=data.map(list=>+(list.reduce((a,b)=>a+b)/list.length).toFixed(3))
     f.watchOrbit()
    }
    f.paused=false
    const n=f.d.n.clone(),q=cam.quaternion.clone(),t0=f.time,period=f.orbitPeriod
    f.advance(.25);rig.update(f,.25)
    report.orbit={elapsed:f.time-t0,physical:Math.atan2(n.clone().cross(f.d.n).length(),n.dot(f.d.n))/RAD,expected:360*(f.time-t0)/period,chase:q.angleTo(cam.quaternion)/RAD}
    rig.change('orbit');rig.update(f,.25)
    const hold=cam.quaternion.clone()
    f.advance(.25);rig.update(f,.25)
    report.free=hold.angleTo(cam.quaternion)/RAD
   }
   // The center half of the wide frame samples the same inertial rays
   // at the same angular pixel pitch as a half-sized, 2x telescope.
   const dir=isQ||id==='lich'||id==='cygnus'?f.d.n.clone():f.e.sunDir(id).negate()
   cam.position.setScalar(0)
   cam.quaternion.copy(orient(dir,B[id].pole))
   const w=384,h=216,half=w/2,k=h/2
   const scopes=id==='lich'?[1.5,.087]:[38,1.5]
   report.zoom=[]
   for(const fov of scopes){
    cam.fov=fov
    const wide=read(fov===1.5?'wide':'')
    const central=new Uint8Array(half*k*4)
    for(let i=0;i<k;i++){
     const j=(w*(h/4+i)+w/4)*4
     central.set(wide.subarray(j,j+half*4),i*half*4)
    }
    cam.fov=2*Math.atan(Math.tan(fov*RAD*.5)*.5)/RAD
    const zoom=read(fov===1.5?'zoom':'',half,k)
    report.zoom.push({fov,sky:metrics(central),...diff(central,zoom)})
   }
   return {photos,report}
  }
 },{stills,cinema})
 for(const id of subset.length?subset:fixtures){
  const {photos,report:r}=await page.evaluate(id=>window.check(id),id)
  assert.deepEqual(faults,[])
  console.log(JSON.stringify(r))
  for(const [name,data] of Object.entries(photos))await writeFile(out+id+'-'+name+'.png',Buffer.from(data,'base64'))
  if(cinema){
   assert.ok(r.hdr,id+' HDR unavailable')
   assert.ok(r.phone.mean>2&&r.phone.mean<200&&r.phone.white<.12*216*384,id+' HDR exposure')
   continue
  }
  assert.ok(r.chase.mean>2&&r.chase.mean<170&&r.chase.white<.12*384*216,id+' exposure')
  assert.equal(r.pause.max,0,id+' pause')
  for(const sample of r.zoom){
   // Dither changes with the viewport origin, and the narrowest field
   // is sensitive to rounding of unit vectors at single precision.
   assert.ok(sample.mean<1.2&&sample.large<12,id+' moving stars at '+sample.fov)
   assert.ok(sample.sky.bright>5&&sample.sky.black<.6*192*108,id+' dark sky at '+sample.fov)
  }
  if(r.orbit){
   assert.ok(Math.abs(r.orbit.physical-r.orbit.expected)<r.orbit.expected*1e-5,id+' angular rate')
   assert.ok(r.free<1e-5,id+' free camera drift')
  }
  if(id==='lich')assert.equal(r.quiet.max,0,'Reduced-motion magnetosphere drift')
  if(id==='quasar'){
   assert.equal(r.normal.max,0,'Unexpected 1x averaging')
   assert.equal(r.fastPause.max,0,'Paused time-lapse drift')
   assert.equal(r.rate,392000)
   assert.ok(r.diskRate>4&&r.diskRate<5)
   assert.ok(r.change[0]>0&&r.change[0]<r.change[1]*.95,'Unfiltered high-rate plasma')
  }
 }
}finally{await browser.close()}
