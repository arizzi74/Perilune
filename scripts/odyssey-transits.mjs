// Run against Vite after changing the sky shaders. Test the telescope's
// pixels during conjunctions as well as an unobstructed view at the same
// distance. Pass --webgl to repeat on the compatibility renderer.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const native=!process.argv.includes('--webgl'),renderer=native?'webgpu':'webgl'
process.env.OPTICS=native?'ultra':'cinema'
process.env.SILENT='1'
const root=process.env.SHOTS||'checks/odyssey/transits-'+renderer
await mkdir(root,{recursive:true})
const {browser,p,base,errors}=await pilot({width:512,height:320,quality:'low',local:!process.env.TEST_BASE})
const now=Date.now(),log=(...s)=>console.log(Math.round((Date.now()-now)/1000)+'s',...s)
try{
 p.setDefaultTimeout(480000)
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?journey=second-sun&renderer='+renderer,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'))
 await p.evaluate(async native=>{
  const {B}=await import('/space/src/sim/world.ts')
  const f=flight,o=view.optics,rig=view.rig
  // Hold exposure fixed. Automatic metering legitimately brightens the
  // foreground when the swarm covers the much larger background planet.
  o.metering=false
  o.glow=false
  f.paused=true
  f.target='jupiter'
  if(!hud.clean)hud.toggle()
  const expose=async ()=>{
   const draw=()=>{
    const before=o.frames
    view.draw(f,0)
    return native?o.native&&o.frames>before&&!o.waitingForFrame:!o.native
   }
   let ready=draw()
   for(let i=0;i<16&&!ready;i++){
    await o.warm(()=>view.draw(f,0),360000)
    ready=draw()
   }
   if(!ready)throw Error('Incorrect renderer '+o.status)
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  }
  window.takeTransit=async (id,age,clear)=>{
   const fore=f.e.get(id).p.clone(),j=f.e.get('jupiter').p.clone()
   const axis=j.clone().sub(fore).normalize(),side=axis.clone().cross(B[id].pole).normalize()
   const observer=fore.clone().addScaledVector(axis,-120e9)
   if(clear)observer.addScaledVector(side,4e9)
   const aim=j.clone().sub(observer)
   const angle=B.jupiter.r/aim.length()
   f.s.place('sun',observer.clone().sub(f.e.get('sun').p),side.multiplyScalar(28000))
   f.rebaseOrbit()
   f.odyssey=age<0?undefined:{chapter:'jupiter',since:f.time-age,guided:false}
   rig.update(f,0)
   rig.change('target')
   view.cameraEffect=cam=>{
    cam.position.setScalar(0)
    cam.up.copy(B.jupiter.pole)
    cam.lookAt(aim)
    cam.fov=2*Math.atan(angle*1.35)*180/Math.PI
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
   }
   await expose()
   const earth=view.sky.planets.get('earth'),nova=view.sky.nova?.mesh
   return {fore:earth.visible,order:earth.renderOrder,nova:nova?.visible,z:nova?.renderOrder,
    mantle:view.sky.swarm?.shell.visible,renderer:o.native?'webgpu':'webgl'}
  }
  // 3,000 km altitude at a pole is still inside a sphere with the
  // equatorial radius. The photo of the outward sky should stay dark.
  window.polarPass=async (pole,direction)=>{
   const b=B.jupiter,h=3e6,n=b.pole.clone().multiplyScalar(pole),x=f.e.axes('jupiter').x
   const aim=direction==='limb'
    ?x.clone().addScaledVector(n,-Math.sqrt(h*(2*b.b+h))/b.r)
    :n.clone().multiplyScalar(direction==='out'?1:-1)
   f.s.place('jupiter',n.clone().multiplyScalar(b.b+h),x.clone().multiplyScalar(41000))
   f.rebaseOrbit()
   f.odyssey={chapter:'jupiter',since:f.time-110,guided:false}
   rig.update(f,0)
   rig.change('target')
   view.cameraEffect=cam=>{
    cam.position.setScalar(0)
    cam.up.copy(direction==='limb'?n:x)
    cam.lookAt(aim)
    cam.fov=38
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
   }
   await expose()
   return {alt:f.d.alt,visible:view.sky.nova.mesh.visible,renderer:o.native?'webgpu':'webgl'}
  }
 },native)
 const samples=[]
 for(const id of ['earth','sun']){
  let reference
  for(const [name,age,clear] of [['reference',-1,false],['mantle',49,false],['star',110,false],['offset',110,true]]){
   const data=await p.evaluate(args=>window.takeTransit(...args),[id,age,clear])
   assert.equal(data.renderer,renderer)
   if(id==='earth'&&!clear)assert.ok(data.fore)
   if(age>56)assert.ok(data.nova)
   if(name==='mantle')assert.ok(data.mantle)
   const path=root+'/'+id+'-'+name+'.png'
   await p.screenshot({path})
   const core=await sharp(path).extract({left:232,top:136,width:48,height:48}).removeAlpha().raw().toBuffer()
   reference??=core
   let difference=0
   for(let i=0;i<core.length;i++)difference+=Math.abs(core[i]-reference[i])/core.length
   samples.push({id,name,difference})
   log(id,name,renderer,'mean absolute change',difference.toFixed(2))
  }
 }
 for(const pole of [1,-1]){
  for(const direction of ['out','in','limb']){
   const {visible,alt,renderer:active}=await p.evaluate(args=>window.polarPass(...args),[pole,direction])
   assert.equal(active,renderer)
   assert.ok(visible&&Math.abs(alt-3e6)<1)
   const path=root+'/polar-'+(pole>0?'north':'south')+'-'+direction+'.png'
   await p.screenshot({path})
   const data=await sharp(path).removeAlpha().greyscale().raw().toBuffer()
   const mean=(y,h)=>data.subarray(y*512,(y+h)*512).reduce((a,b)=>a+b,0)/(512*h)
   const top=mean(0,48),bottom=mean(272,48)
   log('pole',pole,direction,'sky and disc luminance',top.toFixed(2),bottom.toFixed(2))
   if(direction==='out')assert.ok(mean(0,320)<55,'Outside the pole, the remnant engulfed the camera')
   if(direction==='in')assert.ok(mean(0,320)>95,'Missing remnant below the pilot')
   if(direction==='limb'){
    assert.ok(bottom-top>30,'Missing polar horizon')
    // A hard cutoff at dot(view,radial) == 0 looks like a straight bar
    // spanning the image, well above the curved photosphere.
    let seam=0
    for(let i=4;i<72;i++)seam=Math.max(seam,Math.abs(mean(i,1)-mean(i-1,1)))
    log('maximum step in upper corona',seam.toFixed(2))
    assert.ok(seam<18,'Abrupt cutoff in the corona')
   }
  }
 }
 assert.deepEqual(errors,[])
 for(const {id,name,difference} of samples){
  if(name==='offset')assert.ok(difference>8,'Expected a visible remnant beside '+id)
  else assert.ok(difference<4,id+' leaked the '+name+' through the foreground disc')
 }
 log('Foreground transit checks passed')
}finally{await browser.close()}
