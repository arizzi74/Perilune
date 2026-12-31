// Run with the local Vite server on port 5178. Pass --stills for clean
// 1280 × 720 sky-only postcards, --quick for previews and --phone for a
// touch device's lower memory tier. Use TEST_ENGINE=webkit for WebKit.
// Stationary cameras point in Galactic
// coordinates so that orientation and extinction can be checked directly.
import {chromium,webkit} from 'playwright'
import {existsSync} from 'node:fs'
import {mkdir,writeFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {strict as assert} from 'node:assert'
const phone=process.argv.includes('--phone'),quick=process.argv.includes('--quick')
const stills=process.argv.includes('--stills')||quick
const out='checks/environment/galaxy-sky/'+(phone?'phone/':quick?'preview/':'')
const local=homedir()+'/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux-arm64/chrome-headless-shell'
const executablePath=[process.env.CHROMIUM,chromium.executablePath(),local].find(p=>p&&existsSync(p))
if(stills)await mkdir(out,{recursive:true})
const apple=process.env.TEST_ENGINE==='webkit'
const webkitPath=[process.env.WEBKIT,webkit.executablePath(),process.cwd()+'/checks/browsers/webkit-2413/pw_run.sh',homedir()+'/.cache/ms-playwright/webkit-2359/pw_run.sh'].find(p=>p&&existsSync(p))
const env={...process.env}
delete env.API_KEY
delete env.OPENAI_API_KEY
const browser=apple?
 await webkit.launch({executablePath:webkitPath,env:{...env,LIBGL_ALWAYS_SOFTWARE:'1',WEBKIT_DISABLE_DMABUF_RENDERER:'1'}}):
 await chromium.launch({env,executablePath,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:720},hasTouch:phone,deviceScaleFactor:1})
 const faults=[]
 page.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,2000))})
 page.on('pageerror',m=>faults.push(String(m.stack)))
 page.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url())})
 const url='http://127.0.0.1:5178/space/galactic-test.html'
 await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><canvas></canvas>'}))
 await page.goto(url)
 await page.evaluate(async ({w,h})=>{
  const [T,{Flight},{Stellar},{Textures},{RAD,forward,right,up,orient,v},{inertialDirection,position},{systemAt}]=await Promise.all([
   import('./node_modules/three/build/three.module.js'),import('./src/sim/flight.ts'),import('./src/view/stellar.ts'),
   import('./src/view/assets.ts'),import('./src/sim/math.ts'),import('./src/expedition/galaxy/spatial.ts'),
   import('./src/expedition/galaxy/model.ts')
  ])
  const canvas=document.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:false,preserveDrawingBuffer:true})
  const gl=renderer.getContext(),maps=new Textures(renderer),scene=new T.Scene()
  await maps.load('milkyway',0)
  const u=value=>({value})
  const ref={uRight:u(v()),uUp:u(v()),uLook:u(v()),uSize:u(new T.Vector2()),uClip:u(new T.Vector4(0,0,1,1)),time:u(0)}
  const layer=new Stellar(scene,ref,maps)
  renderer.setSize(w,h)
  if(layer.chart)throw new Error('Panorama allocated before a generated system was visited')
  window.postcard=({address,axis='center',fov=62,roll=0,name,stills})=>{
   const f=new Flight(systemAt(address).main.id),pos=position(address),center=pos.clone().normalize().negate()
   const radial=center.clone().setY(0).normalize(),north=v(0,1)
   const direction=axis==='outward'?radial.clone().negate():axis==='south'?north.clone().negate():axis==='north'?north:axis==='disk'?radial:center
   const vertical=Math.abs(direction.y)>.999?radial:north
   const cam=new T.PerspectiveCamera(fov,w/h,.1,1e6)
   cam.quaternion.copy(orient(inertialDirection(direction),inertialDirection(vertical)))
   cam.rotateZ(roll*RAD)
   cam.updateMatrixWorld()
   ref.uLook.value.copy(forward(cam.quaternion));ref.uRight.value.copy(right(cam.quaternion));ref.uUp.value.copy(up(cam.quaternion))
   ref.time.value=f.clock;ref.uSize.value.set(1/cam.projectionMatrix.elements[0],1/cam.projectionMatrix.elements[5])
   const before=performance.now()
   layer.update(f,f.s.absolute(f.e),false)
   const setup=+(performance.now()-before).toFixed(2)
   const ray=ref.uLook.value.clone().applyMatrix3(layer.uniforms.toChart.value)
   if(ray.distanceTo(direction)>1e-6)throw new Error('Map and inertial coordinates disagree')
   const begin=performance.now()
   renderer.render(scene,cam)
   const rgba=new Uint8Array(w*h*4)
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
   const target=layer.chart.cache.get(address),elapsed=Math.round(performance.now()-begin)
   if(renderer.getRenderTarget()!==null)throw new Error('Preview did not restore its render target')
   const sample=look=>{
    const lon=Math.atan2(look.z,-look.x),lat=Math.asin(look.y)/Math.PI
    const u=.5-lon/(2*Math.PI),t=.5+Math.sign(lat)*(Math.sqrt(.0625+6*Math.abs(lat))-.25)/3
    const x=Math.floor(u*target.width),y=Math.floor(t*target.height)
    const n=7,data=new Uint8Array(n*n*4)
    renderer.readRenderTargetPixels(target,Math.min(target.width-n,Math.max(0,x-3)),Math.min(target.height-n,Math.max(0,y-3)),n,n,data)
    let e=0,d=0
    for(let i=0;i<data.length;i+=4){e+=.213*data[i]**2+.715*data[i+1]**2+.072*data[i+2]**2;d+=data[i+3]}
    return [+(e/(255*n*n)).toFixed(2),+(d/(255*n*n)).toFixed(3)]
   }
   let total=0,bright=0,white=0,checksum=0
   for(let i=0;i<rgba.length;i+=4){
    const val=.213*rgba[i]+.715*rgba[i+1]+.072*rgba[i+2]
    total+=val
    if(val>80)bright++
    if(val>248)white++
    checksum=Math.imul(checksum,31)+rgba[i]+rgba[i+1]*256+rgba[i+2]*65536|0
   }
   const detail={name,id:f.d.id,pos:pos.toArray().map(Math.round),center:sample(center),out:sample(radial.clone().negate()),north:sample(north),south:sample(north.clone().negate()),
    w:target.width,cache:layer.chart.cache.size,textures:renderer.info.memory.textures,objects:renderer.info.memory.geometries,setup,
    mean:+(total/w/h).toFixed(2),bright,white,checksum,ms:elapsed}
   return {detail,png:stills?canvas.toDataURL('image/png').split(',')[1]:null}
  }
 },phone?{w:390,h:844}:stills?quick?{w:800,h:450}:{w:1280,h:720}:{w:320,h:180})
 const fixtures=[
  {name:'elevated',address:65154744332,fov:92,roll:-16},
  {name:'rim',address:58333647884,fov:31,roll:12},
  {name:'elevated-return',address:65154744332,fov:92,roll:-16},
  {name:'local',address:51705241857,fov:54,roll:-24},
  {name:'inner',address:30149651658,fov:73,roll:23},
  {name:'spur',address:20250774991,fov:48,roll:-13},
  {name:'below',address:1,fov:32,roll:14},
  {name:'north',address:65154744332,fov:68,axis:'north'},
  {name:'elevated-after-eviction',address:65154744332,fov:92,roll:-16},
  {name:'local-after-eviction',address:51705241857,fov:54,roll:-24}
 ]
 const selected=process.argv.slice(2).filter(s=>!s.startsWith('--')),data={}
 for(const row of fixtures){
  if(selected.length&&!selected.includes(row.name))continue
  const {detail,png}=await page.evaluate(a=>window.postcard(a),{...row,stills:stills&&!row.name.includes('-')})
  assert.deepEqual(faults,[])
  console.log(JSON.stringify(detail))
  data[row.name]=detail
  if(png)await writeFile(out+row.name+'.png',Buffer.from(png,'base64'))
  assert.ok(detail.cache<=2)
  assert.equal(detail.w,phone?512:1024)
 }
 if(!selected.length){
  const {elevated:e,rim:r,local:l,north:n}=data
  for(const sample of [e,r,l]){
   assert.ok(sample.center[0]>sample.north[0]+4,'missing Galactic center')
   assert.ok(sample.center[1]>sample.north[1]+.1,'missing stellar density')
  }
  assert.ok(e.center[0]>e.out[0]+15&&e.south[0]>e.north[0]+1)
  assert.ok(r.center[0]>r.out[0]+4)
  assert.ok(e.mean>n.mean+2)
  assert.equal(data['elevated-return'].checksum,e.checksum)
  assert.equal(data['elevated-after-eviction'].checksum,e.checksum)
  assert.equal(data['local-after-eviction'].checksum,l.checksum)
  for(const sample of Object.values(data)){
   assert.ok(sample.textures<=r.textures)
   assert.ok(sample.objects<=l.objects)
  }
 }
}finally{await browser.close()}
