// The cockpit scenes have their own transforms, gauges and mobile layouts.
// Run next to hull-check and launch-hull-check, optionally passing vehicle IDs.
import {pilot} from './browser.mjs'
import {createServer} from 'vite'
import {mkdir, writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir=process.env.AUDIT_DIR||'checks/cabins'
const server=await createServer({cacheDir:'node_modules/.vite-cabin-check',server:{host:'127.0.0.1',port:0,strictPort:false,hmr:false},clearScreen:false,
 optimizeDeps:{include:['three-mesh-bvh','three']}})
let browser
try{
 await server.listen()
 const base=server.resolvedUrls.local[0]
 const client=await pilot({width:540,height:360})
 browser=client.browser
 const p=client.p
 await p.route(base+'geometry.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Cockpit geometry</title>'}))
 await p.goto(base+'geometry.html')
 const all=await p.evaluate(async()=>{
  const [{Cabin},{Flight},{vehicleIds},{inspectGeometry},{v}]=await Promise.all([
   import('/space/src/view/cabin.ts'),import('/space/src/sim/flight.ts'),import('/space/src/sim/vehicles.ts'),
   import('/space/scripts/mesh-contact.mjs'),import('/space/src/sim/math.ts')])
  const cockpit=new Cabin()
  window.audit=(id,state)=>{
   const f=new Flight('earth',id)
   if(f.s.vehicle!==id)throw Error('Incorrect cockpit '+id)
   f.s.q.identity()
   const phone=state==='portrait'
   f.s.burn=f.s.throttle=phone?.75:0
   cockpit.update(f,v(),phone?390/844:16/9)
   return inspectGeometry(cockpit.group,10)
  }
  return vehicleIds
 })
 await mkdir(dir,{recursive:true})
 const ids=process.argv.length>2?process.argv.slice(2):all
 let sum=0,count=0,exposed=0,contrasting=0,coincident=0
 for(const id of ids){
  assert(all.includes(id),'Unknown cockpit '+id)
  for(const state of ['landscape','portrait']){
   const result=await p.evaluate(([id,state])=>audit(id,state),[id,state])
   await writeFile(dir+'/'+id+'-'+state+'.json',JSON.stringify(result))
   console.log(id,state,result.triangles,'triangles,',result.coincident,'coplanar overlaps,',result.buried,'internal,',result.visible,'exposed,',result.contrasting,'contrasting')
   count++;sum+=result.triangles;coincident+=result.coincident;exposed+=result.visible;contrasting+=result.contrasting
  }
 }
 console.log(ids.length,'cockpits,',count,'configurations,',sum,'triangles,',exposed,'exposed overlaps,',contrasting,'contrasting')
 assert.deepEqual(client.errors,[])
 if(process.env.STRICT)assert.equal(coincident,0,'Coplanar surfaces remain. See '+dir+' for the per-face reports.')
}finally{
 await browser?.close()
 await server.close()
}
