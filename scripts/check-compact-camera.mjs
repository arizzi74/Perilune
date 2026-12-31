// Start the local server with npm run dev -- --port 5178
// Then run node scripts/check-compact-camera.mjs
// Append --stills to keep the 18 rendered frames in checks/physical-review/.
import {studio} from './studio.mjs'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
process.env.STUDIO_URL='http://127.0.0.1:5178/space/?start=cygnus'
process.env.SILENT='1'
const root='checks/physical-review/'
const stills=process.argv.includes('--stills')
if(stills)await mkdir(root,{recursive:true})
const {browser,p,errors}=await studio({width:448,height:252,quality:'low'})
try{
 await p.evaluate(async()=>{
  const [{inboundRay,localVelocity},{forward},{slot},{instruments}]=await Promise.all([
   import('./src/expedition/gravity/model.ts'),import('./src/sim/math.ts'),import('./src/sim/warp.ts'),import('./src/sim/telemetry.ts')])
  const f=flight,g=view,r=g.rig,cam=r.camera,sky=g.sky.stellar
  window.time=performance.now()
  window.setup=({id,mode,km,boost,spin,zoom,w,h,pan})=>{
   sky.motion=!!boost;sky.spinning=!!spin
   f.reset(id);f.paused=true;f.select(id)
   if(km){const s=slot(id,km*1000,f.e,0);f.s.place(id,s.p,s.u,s.q);f.d=instruments(f.s,f.e)}
   g.renderer.setPixelRatio(1);g.renderer.setSize(w,h,false);cam.aspect=w/h
   r.update(f,.1)
   r.change(mode)
   r.update(f,.1)
   r.zoom=zoom??1
   if(pan)r.drag(...pan)
  }
  window.frame=(dt=.016,manual=true,photo=false)=>{
   if(manual)g.draw(f,dt)
   else {window.time+=1000*dt;window.advanceFrame(window.time)}
   const vel=sky.uniforms.localBeta.value
   const beta=vel.length()/localVelocity(f.d).length()
   const look=forward(cam.quaternion)
   const source=f.s.p.clone().add(cam.position).normalize().negate()
   const ray=inboundRay(source,vel.clone().negate()).direction
   const q=ray.clone().applyQuaternion(cam.quaternion.clone().invert())
   const ndc=[-q.x/q.z*cam.projectionMatrix.elements[0],-q.y/q.z*cam.projectionMatrix.elements[5]]
   const png=photo?g.canvas.toDataURL('image/png').split(',')[1]:''
   if(g.renderer.getContext().isContextLost())throw Error('WebGL context lost')
   return {id:f.d.id,mode:r.mode,fov:cam.fov,paused:f.paused,sim:f.time,beta,ndc,look:look.toArray(),png}
  }
  window.toggle=()=>{
   controls.exp.open('lab')
   const button=document.querySelector('[data-ex="boost"]')
   if(!button)throw Error('No boost button in lab')
   button.click()
   controls.exp.close()
  }
 })
 const shoot=async key=>{
   const {png,...r}=await p.evaluate(()=>window.frame(.067,true,true))
   const image=Buffer.from(png,'base64')
   if(stills)await writeFile(root+key+'.png',image)
   // Sample the rendered frame independently of the expected center.
   // A bad ray or a lost shader can pass the CPU pointing check.
   const {data,info}=await sharp(image).removeAlpha().raw().toBuffer({resolveWithObject:true})
   const {width:w,height:h}=info
   let light=0,bright=0,center=0
   for(let i=0;i<data.length;i+=3){
    const value=(data[i]*2+data[i+1]*7+data[i+2])/10
    light+=value
    if(value>190)bright++
    if(Math.abs(i/3%w-w/2)<4&&Math.abs(Math.floor(i/3/w)-h/2)<4)center=Math.max(center,value)
   }
   const mean=light/(w*h)
   assert(mean>4&&mean<245,key+' lost exposure')
   if(r.mode==='chase')assert(bright>400,key+' missing source')
   if(r.id==='lich'&&r.mode==='target')assert(center>140,key+' off-center pulsar')
   console.log(key,JSON.stringify({...r,mean:+mean.toFixed(2),bright}))
   return r
 }
 const setup=opt=>p.evaluate(opts=>window.setup(opts),{w:448,h:252,...opt})
 for(const id of ['cygnus','lich','quasar','gargantua']){
   let original
   for(const boost of [false,true]){
    const label=id+(boost?'-boost':'-default')
    await setup({id,mode:'chase',boost})
    const a=await shoot(label)
    assert(a.ndc.every(v=>Math.abs(v)<.6));assert.equal(a.paused,true);assert.equal(a.sim,0)
    if(!boost)original=a
    else{
     assert.equal(a.fov,original.fov)
     assert(a.ndc.every((v,i)=>Math.abs(v-original.ndc[i])<.001))
     await setup({id,mode:'chase',boost,w:240,h:482})
     const b=await shoot(label+'-portrait')
     assert(b.ndc.every(v=>Math.abs(v)<.6))
    }
   }
 }
 for(const opt of [
  {id:'lich',km:9500000,zoom:.08,mode:'target'},
  {id:'cygnus',zoom:1,mode:'target',spin:true},
  {id:'lich',zoom:.08,mode:'target'},
  {id:'lich',km:130000,zoom:.49,mode:'chase'},
  {id:'cygnus',mode:'orbit',pan:[18,-6]},
  {id:'quasar',mode:'cockpit'}
 ]){
  await setup({...opt,boost:true})
  const a=await shoot(opt.id+'-'+opt.mode+'-'+(opt.km??'near')+(opt.spin?'-kerr':''))
  if(opt.mode==='target')assert(a.ndc.every(v=>Math.abs(v)<.02))
 }
 for(const [id,km] of [['cygnus',undefined],['lich',9500000]]){
   await setup({id,km,zoom:.08,mode:'target',boost:false})
   const result=await p.evaluate(()=>{
    let rows=[window.frame(.1,false)]
    // Wait long enough for the paused renderer to leave the refresh window.
    rows.push(window.frame(1.35,false),window.frame(.01,false))
    for(let i=0;i<2;i++){
      window.toggle()
      for(let j=0;j<7;j++)rows.push(window.frame(.06,false))
    }
    return rows
   })
   console.log(id,'paused toggle ratios',result.map(r=>+r.beta.toFixed(5)).join(' '),'max center error',Math.max(...result.flatMap(r=>r.ndc.map(Math.abs))))
   assert(result.every(r=>r.paused&&r.sim===0&&r.fov===result[0].fov&&r.ndc.every(u=>Math.abs(u)<.02)))
   assert(result[3].beta>0&&result[3].beta<.3)
   assert(result[9].beta>.9999&&result.at(-1).beta<.0001)
 }
 assert.deepEqual(errors,[])
 console.log('PASS')
}finally{await browser.close()}
