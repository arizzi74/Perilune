import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

// Local dev only. Project the live hangar meshes through every yaw angle
// without asking software WebGL to draw several thousand nearly equal views.
// SHOTS=1 also captures the real WebGL preview of each hull at phone size.
const sizes=[[390,844],[320,568],[360,740],[412,915],[768,1024],[900,1000],
 [1150,690],[1366,768],[1920,1080],[1024,768],[844,390],[568,320]]
const shots=process.env.SHOTS==='1'
const folder='checks/eva/finish/fit'
const {browser,p,base,errors}=await pilot({width:390,height:844,local:true,quality:'low',touch:true})
try{
 if(shots)await mkdir(folder,{recursive:true})
 await p.emulateMedia({reducedMotion:'reduce'})
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?hangar=1&vehicle=pl01',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 const ids=await p.evaluate(async()=>{
  await document.fonts.ready
  const profiles=new Map()
  window.measureBay=(gear,under,render)=>{
   const w=view,b=w.hangar,id=b.flight.seleneLander?'selene':b.vehicle,cam=b.camera
   b.reset();b.rotate(false);b.last=0;b.legs=gear;b.flight.s.gear=gear?1:0
   b.inverted=under;b.roll=under?Math.PI:0
   if(render)w.inspect(performance.now())
   else b.update(w.canvas,performance.now())
   const key=id+Number(gear)
   if(!profiles.has(key)){
    b.scene.updateMatrixWorld(true)
    const points=new Map(),unmount=b.mount.matrixWorld.clone().invert()
    w.fleet.model(b.vehicle,b.flight.seleneLander).group.traverseVisible(mesh=>{
     if(!mesh.isMesh||mesh.material.transparent)return
     const m=unmount.clone().multiply(mesh.matrixWorld),pos=mesh.geometry.attributes.position
     const pt=mesh.position.clone()
     for(let i=0;i<pos.count;++i){
      pt.fromBufferAttribute(pos,i).applyMatrix4(m).multiplyScalar(b.mount.scale.x)
      const y=Math.round(pt.y*1000)
      points.set(y,Math.max(points.get(y)||0,Math.hypot(pt.x,pt.z)))
     }
    })
    profiles.set(key,Array.from(points,([y,r])=>[y*.001,r]))
   }
   cam.updateMatrixWorld(true)
   const centre=cam.position.clone().setScalar(0).project(cam)
   const ox=(1+centre.x)*innerWidth/2,oy=(1-centre.y)*innerHeight/2
   const frame=b.stage.getBoundingClientRect()
   const title=b.stage.querySelector('.bay-label').getBoundingClientRect().bottom
   const tools=b.stage.querySelector('.bay-tools').getBoundingClientRect().top
   const d=cam.position.length(),scale=innerHeight*cam.zoom/(2*Math.tan(cam.fov*Math.PI/360))
   const sin=Math.sin(b.tilt),cos=Math.cos(b.tilt)
   let top=Infinity,bottom=-Infinity,radius=0
   // A vertex rotates on a circle of radius r. Its screen height has
   // extrema at the near and far points, and width at a tangent.
   for(const [h,r] of profiles.get(key)){
    const y=under?-h:h,depth=d-y*sin
    const a=oy-scale*(y*cos+r*sin)/(depth+r*cos)
    const z=oy-scale*(y*cos-r*sin)/(depth-r*cos)
    top=Math.min(top,a,z);bottom=Math.max(bottom,a,z)
    radius=Math.max(radius,scale*r/Math.sqrt(depth*depth-r*r*cos*cos))
   }
   return {id,gear,under,top:top-title,bottom:tools-bottom,side:Math.min(ox-frame.left,frame.right-ox)-radius}
  }
  return Array.from(document.querySelectorAll('#fleet-select option'),o=>o.value)
 })
 const fleet=await p.evaluate(async()=>Array.from((await import('/space/src/sim/vehicles.ts')).vehicleIds))
 assert.deepEqual(ids.slice().sort(),[...fleet,'selene'].sort())
 const bad=[]
 let total=0
 for(const [width,height] of sizes){
  await p.setViewportSize({width,height})
  const rows=[]
  for(const id of ids){
   await p.locator('#fleet-select').selectOption(id)
   const render=shots&&width===390
   const state=await p.evaluate(async render=>{
    if(render)await Promise.all([...document.querySelectorAll('.fleet-options img')].map(img=>img.decode()))
    const configurations=[[false,false],[false,true]]
    if(document.querySelector('#hangar-stage [data-action=inspect-gear]'))configurations.push([true,false],[true,true])
    return configurations.reverse().map(([gear,under])=>measureBay(gear,under,render&&!gear&&!under))
   },render)
   for(const row of state){
    assert.equal(row.id,id);total++
    if(!(row.top>1&&row.bottom>1&&row.side>1))bad.push({width,height,...row})
    rows.push(row)
   }
   if(render)await p.screenshot({path:folder+'/'+id+'.png'})
  }
  console.log(width+'×'+height,rows.length,'fits, minimum clearance',Math.min(...rows.flatMap(r=>[r.top,r.bottom,r.side])).toFixed(2),'px')
 }
 assert.deepEqual(bad,[])
 assert.deepEqual(errors,[])
 console.log('Passed',total,'turntable configurations')
}finally{await browser.close()}
