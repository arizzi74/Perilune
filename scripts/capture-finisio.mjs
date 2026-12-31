// With Vite running on port 5178, use node scripts/capture-finisio.mjs
// to photograph the two stars from Finisio d and its orbit. --preview
// writes 640x360 samples. --verify checks stellar transmission in WebGL.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {strict as assert} from 'node:assert'

const args=process.argv.slice(2)
const preview=args.includes('--preview'),verify=args.includes('--verify')
const width=preview?640:1600,height=width*9/16
const poses={
 finisio:{t:26000,lat:-81.1,lon:-72.41451613465694,fov:3.07,scale:.49,x:.644,y:.562,sky:.301,suns:.389},
 'finisio-orbit':{orbit:true,t:32000,sky:.255,suns:.375,fov:3.37,x:.644,y:.557,scale:.562,
  distance:2.4,tilt:.13,roll:-.39,course:-.58},
 'finisio-g0':{t:26000,lat:-81.1,lon:-72.41451613465694,fov:3.02,scale:.54,x:.649,y:.543,sky:.31,suns:.385}
}
const names=args.filter(s=>!s.startsWith('--'))
const selected=names.length?names:Object.keys(poses)
for(const name of selected)assert.ok(Object.hasOwn(poses,name),'Unknown shot '+name)
await mkdir('checks/environment',{recursive:true})
const local=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux-arm64/chrome-headless-shell'
const executablePath=[process.env.CHROMIUM,chromium.executablePath(),local].find(p=>p&&existsSync(p))
const browser=await chromium.launch({executablePath,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
 const faults=[]
 page.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,2000))})
 page.on('pageerror',m=>faults.push(String(m.stack)))
 page.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url())})
 const url='http://127.0.0.1:5178/space/finisio-session.html'
 await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>*{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>'}))
 await page.goto(url,{waitUntil:'domcontentloaded'})
 await page.evaluate(async opts=>{
  const [{View},{Flight},{placeSurface},{B,circular},{instruments},{Q,orient,v,RAD,tangent,right,up,cross}]=await Promise.all([
   import('./src/view/view.ts'),import('./src/sim/flight.ts'),import('./src/expedition/sites.ts'),
   import('./src/sim/world.ts'),import('./src/sim/telemetry.ts'),import('./src/sim/math.ts')
  ])
  const id='mw51705241857w3'
  const f=new Flight(id)
  const canvas=document.querySelector('canvas'),view=new View(canvas)
  view.quality='high';view.optics.mode='cinema'
  await Promise.all([view.init(),view.maps.prepareClouds()])
  if(canvas.width!==innerWidth||canvas.height!==innerHeight)throw Error('Incorrect capture size')
  window.frame=s=>{
   if(s.orbit)f.reset(id,'pl01')
   else if(!placeSurface(f,id,s.lat,s.lon,'pl01'))throw Error('Site unavailable')
   f.e.at(s.t)
   const {s:ship,e}=f,p=e.get(id).p.clone()
   const starIds=['mw51705241857a','mw51705241857b']
   const [a,b]=starIds.map(key=>e.get(key).p.clone().sub(p).normalize())
   const c=a.clone().add(b).normalize(),world=B[id]
   if(!s.orbit){
    // Keep the landing site fixed in the world’s rotating frame.
    const roll=new Q().setFromAxisAngle(world.pole,world.spin*s.t)
    ship.p.applyQuaternion(roll);ship.u.applyQuaternion(roll)
    ship.q.premultiply(roll)
   }else{
    const r=world.r*s.distance
    const elevation=(1.87-.71*(s.distance-1)/s.distance)*RAD-Math.acos(world.r/r)
    const z=tangent(world.pole,c).applyAxisAngle(c,s.tilt)
    const vertical=z.multiplyScalar(Math.cos(elevation)).addScaledVector(c,Math.sin(elevation))
    const vel=tangent(c,vertical).applyAxisAngle(vertical,s.course)
    ship.place(id,vertical.clone().multiplyScalar(r),vel.clone().multiplyScalar(circular(world,r)),orient(vel,vertical))
   }
   f.d=instruments(ship,e);f.paused=true;f.clock=s.t
   if(!s.orbit&&Math.abs(f.d.height)>.1)throw Error('Incorrect site '+f.d.height)
   const n=f.d.n,screenWidth=Math.tan(s.fov*RAD*.5),aspect=16/9
   const H=tangent(c,n),L=cross(H,n).normalize()
   const h=Math.asin(n.dot(c))-Math.atan(screenWidth*(1-2*s.sky))
   const center=H.clone().addScaledVector(L,screenWidth*aspect*(1-2*s.suns)).normalize()
   const F=center.multiplyScalar(Math.cos(h)).addScaledVector(n,Math.sin(h))
   const q=orient(F,n)
   if(s.roll)q.multiply(new Q().setFromAxisAngle(v(0,0,1),s.roll))
   const R=right(q),U=up(q),d=ship.spec.length/(2*s.scale*screenWidth)
   const offset=F.clone().addScaledVector(R,screenWidth*aspect*(2*s.x-1)).addScaledVector(U,screenWidth*(1-2*s.y)).multiplyScalar(-d)
   view.cameraEffect=cam=>{
    cam.position.copy(offset)
    cam.quaternion.copy(q);cam.near=d*.43;cam.far=230000
    cam.fov=s.fov;cam.updateProjectionMatrix();cam.updateMatrixWorld()
   }
   view.draw(f,0)
   const gl=canvas.getContext('webgl2')
   if(gl.isContextLost())throw Error('Context lost')
   const png=canvas.toDataURL('image/png').split(',')[1]
   const cam=view.rig.camera
   const project=k=>{
    const location=e.get(k).p.clone().sub(ship.absolute(e))
    const r=B[k].r/location.distanceTo(cam.position)
    const ndc=location.project(cam)
    return {x:(.5+.5*ndc.x)*innerWidth,y:(.5+.5*ndc.y)*innerHeight,r:r*cam.projectionMatrix.elements[5]*innerHeight*.5}
   }
   const stars=starIds.map(project)
   const meta={stars,site:s.orbit?'orbit':[s.lat,s.lon],rise:cam.position.distanceTo(offset),alt:f.d.alt,storm:view.ground.storm,mode:view.optics.status}
   if(opts.verify&&!s.orbit){
    const un=view.sky.planets.get(id).material.uniforms
    if(un.climate.value!==7||un.shadowCount.value!==0)throw Error('Unexpected survey or eclipse geometry')
    const capture=()=>{
     const r=view.renderer
     r.setRenderTarget(null);r.clear();r.render(view.sky.scene,cam)
     const data=new Uint8Array(innerWidth*innerHeight*4)
     gl.readPixels(0,0,innerWidth,innerHeight,gl.RGBA,gl.UNSIGNED_BYTE,data)
     return data
    }
    // Disable only the aperture over each photosphere. The sky outside
    // the two projected disks must retain the same cloud and haze field.
    const pass=capture(),source=un.shadowSource.value
    const before=source.clone()
    source.x=source.z=0
    const blocked=capture()
    source.copy(before)
    const change=[0,0,0]
    for(let i=0;i<pass.length;i+=4){
     const x=(i/4)%innerWidth+.5,y=Math.floor(i/(4*innerWidth))+.5
     const d=Math.max(Math.abs(pass[i]-blocked[i]),Math.abs(pass[i+1]-blocked[i+1]),Math.abs(pass[i+2]-blocked[i+2]))
     if(!d)continue
     const key=stars.findIndex(p=>Math.hypot(p.x-x,p.y-y)<p.r*1.07+1.6)
     const k=key<0?2:key
     change[k]=Math.max(change[k],d)
    }
    meta.diskChange=change
   }
   return {png,meta}
  }
 },{verify})
 for(const key of selected){
  const settings=poses[key]
  console.log(new Date().toISOString(),'capturing',key)
  const {png,meta}=await page.evaluate(s=>window.frame(s),settings)
  assert.deepEqual(faults,[])
  const image=Buffer.from(png,'base64')
  assert.equal(image.readUInt32BE(16),width)
  assert.equal(image.readUInt32BE(20),height)
  const path='checks/environment/'+key+(preview?'-preview':'')+'.png'
  await writeFile(path,image)
  console.log(key,JSON.stringify(meta))
  if(verify&&!settings.orbit){
   const [a,b,other]=meta.diskChange
   assert.ok(a>5&&b>5&&other<2,JSON.stringify(meta))
  }
 }
}finally{await browser.close()}
