// Run with node scripts/launch-hull-check.mjs against the live stack geometry.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {pilot} from './browser.mjs'

const dir=process.env.AUDIT_DIR||'checks/launch-hulls'
const server=await createServer({cacheDir:'node_modules/.vite-launch-hull-check',
 server:{host:'127.0.0.1',port:0,strictPort:false,hmr:false},clearScreen:false,
 optimizeDeps:{include:['three-mesh-bvh','three']}})
let browser
try{
 await server.listen()
 const base=server.resolvedUrls.local[0]
 const client=await pilot({width:540,height:360})
 browser=client.browser
 const {p}=client
 await p.route(base+'launch-geometry.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Launch stack geometry audit</title>'}))
 await p.goto(base+'launch-geometry.html')
 await p.evaluate(async()=>{
  const [{LaunchStack},{LaunchPhysics},{LaunchCamera},{v},{inspectGeometry}]=await Promise.all([
   import('/space/src/expedition/ascent/stack.ts'),import('/space/src/expedition/ascent/physics.ts'),
   import('/space/src/expedition/ascent/camera.ts'),import('/space/src/sim/math.ts'),import('/space/scripts/mesh-contact.mjs')])
  window.buildAudit=mobile=>{
   const stack=new LaunchStack(mobile),f=new LaunchPhysics(),root=stack.ship.clone(false)
   const {camera}=new LaunchCamera(),sun=v(.3,.4,-.86).normalize()
   root.add(stack.ship,stack.booster)
   window.audit=state=>{
    if(state==='ascent'){
     f.advance(38-f.time)
     if(f.stage!=='booster'||!f.booster.throttle)throw Error('Expected powered booster ascent')
    }
    if(state==='hot'){
     while(f.time<170&&!Number.isFinite(f.hotAt))f.advance(.25)
     if(!Number.isFinite(f.hotAt))throw Error('Hot staging did not start')
     f.advance(f.hotAt+1.25-f.time)
     if(f.stage!=='hot'||!f.throttle||!f.booster.throttle)throw Error('Expected both stages firing at hot staging')
    }
    if(state==='release'||state==='separated'){
     while(f.time<175&&!f.separated)f.advance(.05)
     if(!f.separated)throw Error('Expected the upper stage to separate')
     f.advance(f.separatedAt+(state==='release'?.08:4)-f.time)
    }
    const inverse=f.q.clone().invert()
    stack.booster.position.copy(f.booster.p).sub(f.p).applyQuaternion(inverse)
    stack.booster.quaternion.copy(inverse).multiply(f.booster.q)
    stack.update({time:f.time,dt:.05,alt:f.alt,boosterAlt:f.booster.alt,
     throttle:f.throttle,boosterThrottle:f.booster.throttle,separated:f.separated,
     separationTime:f.separatedAt,hotAt:f.hotAt,camera,sun,mach:f.mach,dynamicPressure:f.dynamicPressure})
    return inspectGeometry(root,123)
   }
   window.disposeAudit=()=>stack.dispose()
  }
 })
 await mkdir(dir,{recursive:true})
 const profiles=process.env.MOBILE==='1'?['mobile']:process.env.MOBILE==='0'?['desktop']:['desktop','mobile']
 const phases=process.env.STOWED?['attached']:['attached','ascent','hot','release','separated']
 let coincident=0,exposed=0
 for(const profile of profiles){
  await p.evaluate(profile=>buildAudit(profile==='mobile'),profile)
  try{
   for(const phase of phases){
    const result=await p.evaluate(phase=>audit(phase),phase)
    const {triangles,coincident:overlaps,buried,visible,contrasting}=result
    await writeFile(dir+'/'+profile+'-'+phase+'.json',JSON.stringify(result))
    console.log(profile,phase,triangles,'triangles,',overlaps,'coplanar overlaps,',buried,'internal,',visible,'exposed,',contrasting,'contrasting')
    coincident+=overlaps
    exposed+=visible
   }
  }finally{await p.evaluate(()=>disposeAudit())}
 }
 assert.deepEqual(client.errors,[])
 if(process.env.STRICT)assert.equal(coincident,0)
 console.log(profiles.length*phases.length,'launch configurations,',coincident,'coplanar overlaps,',exposed,'exposed')
}finally{
 await browser?.close()
 await server.close()
}
