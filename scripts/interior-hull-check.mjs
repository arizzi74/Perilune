// Audit walkable rooms and the rendered states of their moving hatches.
// Run without arguments for Galactica and the shared airlock, or pass vehicle IDs.
import {pilot} from './browser.mjs'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const directory=process.env.AUDIT_DIR||'checks/interiors'
const server=await createServer({cacheDir:'node_modules/.vite-interior-check',
 server:{host:'127.0.0.1',port:0,strictPort:false,hmr:false},clearScreen:false,
 optimizeDeps:{noDiscovery:true,include:['three','three-mesh-bvh',
  'three/examples/jsm/utils/BufferGeometryUtils.js','three/examples/jsm/geometries/RoundedBoxGeometry.js']}})
const carrierStates={
 bridge:[0,0], 'bridge-door-moving':[3,0], 'bridge-door-open':[5.4,0],
 corridor:[11,0], 'hangar-door-moving':[14.8,0], 'hangar-door-open':[17,0], hangar:[25,0],
 'airlock-inner-moving':[43,.1], 'airlock-inner-open':[44,0], airlock:[46.6,0],
}
const sharedStates={
 airlock:[46.6,0], 'airlock-outer-moving':[46.6,.89], 'airlock-open':[46.6,1],
}
let browser
try{
 await server.listen()
 const base=server.resolvedUrls.local[0]
 const client=await pilot({width:540,height:360})
 browser=client.browser
 const page=client.p
 await page.route(base+'geometry.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Walkable interior geometry</title>'}))
 await page.goto(base+'geometry.html')
 const vehicles=await page.evaluate(async()=>{
  const [{Interior},{Shuttle},{Textures},{Flight},{vehicleIds},{Airlock},{inspectGeometry},{eyeHeight},{v,Q},T]=await Promise.all([
   import('/space/src/expedition/eva/interior.ts'),import('/space/src/view/shuttle.ts'),import('/space/src/view/assets.ts'),
   import('/space/src/sim/flight.ts'),import('/space/src/sim/vehicles.ts'),import('/space/src/expedition/eva/airlock.ts'),
   import('/space/scripts/mesh-contact.mjs'),import('/space/src/expedition/eva/motion.ts'),
   import('/space/src/sim/math.ts'),import('/space/node_modules/three/build/three.module.js'),
  ])
  const room=new Interior(null),camera=new T.PerspectiveCamera(65,1.5)
  let assembled=false
  window.auditInterior=(id,z,cycle)=>{
   const flight=new Flight('earth',id)
   if(flight.s.vehicle!==id)throw Error('Incorrect interior '+id)
   if(id==='galactica'&&!assembled){
    room.assemble(new Shuttle(),new Textures({capabilities:{maxTextureSize:4096,getMaxAnisotropy:()=>1}}))
    assembled=true
   }
   const lock=new Airlock()
   if(cycle){lock.vent();lock.update(cycle*3.65)}
   const inner=lock.inner*Math.min(1,Math.max(0,(3.96-Math.abs(z-44))*.55))
   const {scene}=room.layout(flight,camera,v(0,eyeHeight,z),new Q(),lock.pressure,inner,lock.outer,lock.busy)
   return inspectGeometry(scene,50)
  }
  return vehicleIds
 })
 await mkdir(directory,{recursive:true})
 const ids=process.argv.length>2?process.argv.slice(2):['galactica','pl01']
 for(const id of ids)assert.ok(vehicles.includes(id),'Unknown vehicle '+id)
 const shared=ids.find(id=>id!=='galactica')
 let configurations=0,coincident=0,visible=0,contrasting=0,triangles=0
 for(const id of new Set(ids)){
  const carrier=id==='galactica'
  if(!carrier&&id!==shared)continue
  const states=carrier?(shared?carrierStates:{...carrierStates,
   'airlock-sealed':[46.6,.5],'airlock-outer-moving':[46.6,.89],'airlock-open':[46.6,1]}):sharedStates
  for(const [state,[z,cycle]] of Object.entries(states)){
   const result=await page.evaluate(([id,z,cycle])=>auditInterior(id,z,cycle),[id,z,cycle])
   await writeFile(directory+'/'+id+'-'+state+'.json',JSON.stringify(result))
   console.log(id,state,result.triangles,'triangles,',result.coincident,'coplanar overlaps,',
    result.buried,'internal,',result.visible,'exposed,',result.contrasting,'contrasting')
   configurations++;coincident+=result.coincident;visible+=result.visible;contrasting+=result.contrasting;triangles+=result.triangles
  }
 }
 console.log(configurations,'interior configurations,',triangles,'triangles,',coincident,'coplanar overlaps,',
  visible,'exposed,',contrasting,'contrasting')
 assert.deepEqual(client.errors,[])
 if(process.env.STRICT)assert.equal(coincident,0,'Coplanar surfaces remain. See '+directory+' for the per-face reports.')
}finally{
 await browser?.close()
 await server.close()
}
