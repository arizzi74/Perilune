// Run against the local Vite server. --webgl exercises the compatibility
// renderer, --touch uses a phone viewport, --short skips the other planets.
// Freeze the flight clock but render normal orbital skies and geometry.
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const webgpu=!process.argv.includes('--webgl'),renderer=webgpu?'webgpu':'webgl'
const touch=process.argv.includes('--touch'),quick=process.argv.includes('--short')
let width=touch?390:quick?896:1280,height=touch?844:quick?504:720
const dir='hx/render-'+renderer+(touch?'-mobile':'')
process.env.SILENT='1'
process.env.OPTICS=webgpu?'ultra':'cinema'
await mkdir('checks/'+dir,{recursive:true})
const {p,browser,base,errors,shot}=await pilot({width,height,quality:touch?'low':'high',local:true,touch})
const started=Date.now()
const url=base+'?renderer='+renderer+'&start=earth&vehicle=asterion&heighliner=saturn&linerAt=0.36'
const warnings=[]
const ms=()=>Math.round((Date.now()-started)/1000)+'s'
p.on('console',m=>{
 if(m.type()==='warning'&&/validation|layout mismatch|wgsl|shader error|webgpu fallback/i.test(m.text()))warnings.push(m.text().slice(-300))
})
async function capture(name,options={}){
 const row=await p.evaluate(async({name,options,width,height,webgpu})=>{
  const {rig,optics}=view,f=flight,{angle='forward',z,world,roll=0,offset=0,ui=false}=options
  if(world){
   f.reset(world==='earth'?'saturn':'earth','asterion')
   controls.heighliner.start(new URLSearchParams({heighliner:world,linerAt:'.36'}))
  }
  const pilot=f.liners.pilot
  if(z!==undefined){
   pilot.p.set(offset,0,z)
   pilot.crossed=z<0
   pilot.attitude.setFromAxisAngle(pilot.spin.clone().set(0,0,1),roll)
   pilot.write(f.s,f.time);f.d=sim.instruments(f.s,f.e)
   f.liners.beacon=pilot.here
  }
  rig.setLinerAngle(f,angle==='cockpit'?'forward':angle,options.anchor)
  if(angle==='cockpit')rig.change('cockpit')
  if(ui===hud.clean)hud.toggle()
  rig.update(f,0)
  hud.update(true)
  controls.heighliner.update(true)
  const camera=bore.toBore(bore.linerFrame(f.s.primary,f.time),f.s.p.clone().add(rig.camera.position))
  const frame=()=>view.draw(f,0)
  const first=optics.frames
  if(webgpu){
   for(let i=0;i<80;i++){
    await optics.warm(frame,180000)
    if(optics.frames>first&&optics.native&&!optics.waitingForFrame)break
    await new Promise(resolve=>setTimeout(resolve,30))
   }
  }else frame()
  // Allow async planet textures to arrive before reading the frame.
  if(world||ui)await new Promise(r=>setTimeout(r,350))
  frame()
  if(webgpu&&(!optics.native||optics.frames<=first||optics.waitingForFrame||
   view.liner?.active&&!optics.extra.draw.surfaces.includes('heighliner')))throw Error(name+' '+JSON.stringify(optics.diagnostics))
  if(!webgpu&&optics.native)throw Error('Missing WebGL test')
  return {
   cameraZ:camera.z*(pilot.crossed?-1:1),z:pilot.p.z,primary:f.s.primary,active:view.liner?.active,
   image:ui?'':optics.output.toDataURL('image/png').split(',')[1],
  }
 },{name,options,width,height,webgpu})
 const file=dir+'/'+name
 if(options.ui)await shot(file)
 else await writeFile('checks/'+file+'.png',Buffer.from(row.image,'base64'))
 const frame=sharp('checks/'+file+'.png')
 const {data,info}=await frame.removeAlpha().raw().toBuffer({resolveWithObject:true})
 assert.deepEqual([info.width,info.height],[width,height],name)
 let sum=0,core=0,n=0
 const edge=Math.round(Math.min(width,height)*.052)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=3*(y*width+x)
  const pixel=(data[i]+data[i+1]+data[i+2])/3
  sum+=pixel
  if(Math.abs(x-width/2)<edge&&Math.abs(y-height/2)<edge){core+=pixel;n++}
 }
 const avg=sum/(width*height)
 console.log(ms(),name,row.primary,'ship',Math.round(row.z),'eye',Math.round(row.cameraZ),'portal',row.active,'mean',avg.toFixed(1),'centre',(core/n).toFixed(1))
 assert.ok(avg>2,'Empty frame '+name)
 if(options.world||name==='aft')assert.ok(core/n>10,'No planet through the tunnel '+name)
 return {data,...row,image:undefined}
}
function compare(a,b,name){
 let diff=0,large=0
 for(let i=0;i<a.data.length;i++){
  const value=Math.abs(a.data[i]-b.data[i])
  diff+=value
  if(value>48)large++
 }
 const mae=diff/a.data.length,peak=large/a.data.length
 console.log(name,'mean channel difference',mae.toFixed(4),'large changes',(100*peak).toFixed(3)+'%')
 assert.ok(mae<.65&&peak<.004,'Discontinuity at '+name)
}
try{
 p.setDefaultTimeout(360000)
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=cb=>cb.name==='animate'?0:raf(cb)
 })
 await p.goto(url,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 const worlds=await p.evaluate(async({width,height})=>{
  const f=flight
  if(!f.liners.pilot||f.liners.pilot.auto||f.liners.pilot.p.z>12000||f.s.throttle!==0)throw Error('Missing stationary mid-flight bookmark')
  window.sim=await import('/space/src/sim/telemetry.ts')
  window.bore=await import('/space/src/sim/heighliner.ts')
  await document.fonts.ready
  view.size(width,height,1)
  return bore.ports
 },{width,height})
 await capture('controls',{ui:true})
 await capture('exterior',{angle:'exterior',z:22000})
 const before=await capture('ship-before',{z:.0001})
 const after=await capture('ship-after',{z:-.0001})
 assert.equal(before.primary,'earth')
 assert.equal(after.primary,'saturn')
 compare(before,after,'hull crossing')
 const eye=before.cameraZ-before.z
 assert.ok(eye>0&&eye<5000)
 const left=await capture('eye-before',{z:-eye+.0001})
 const right=await capture('eye-after',{z:-eye-.0001})
 assert.ok(left.cameraZ>0&&right.cameraZ<0)
 compare(left,right,'eye crossing')
 await capture('saturn-orbit',{z:-21600})
 await capture('aft',{z:-21600,angle:'aft'})
 await capture('cockpit',{z:3850,angle:'cockpit'})
 if(touch&&process.argv.includes('--rotate')){
  width=1280;height=720
  await p.setViewportSize({width,height})
  await p.evaluate(({width,height})=>{
   view.size(width,height,1)
   flight.liners.pilot.auto=true
   flight.advance(.5)
  },{width,height})
  await capture('cockpit-landscape',{angle:'cockpit'})
 }
 if(!quick){
  const first=await capture('bank-before',{z:.0001,roll:.85,offset:2200})
  const second=await capture('bank-after',{z:-.0001,roll:.85,offset:2200})
  compare(first,second,'offset banked crossing')
  for(const anchor of ['earth','saturn']){
   const extA=await capture('exterior-'+anchor+'-before',{angle:'exterior',anchor,z:.0001})
   const extB=await capture('exterior-'+anchor+'-after',{angle:'exterior',anchor,z:-.0001})
   compare(extA,extB,anchor+' exterior crossing')
  }
  for(const world of worlds)await capture('through-'+world,{world,z:4620})
 }
 assert.deepEqual(errors,[])
 assert.deepEqual(warnings,[])
 console.log(ms(),renderer,touch?'mobile':'desktop','Heighliner render checks passed')
}finally{await browser.close()}
