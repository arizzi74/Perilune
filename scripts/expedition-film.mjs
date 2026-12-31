import {studio} from './studio.mjs'
import {mkdir,readFile,writeFile,appendFile,rename,stat} from 'node:fs/promises'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {performance} from 'node:perf_hooks'
import assert from 'node:assert/strict'
import sharp from 'sharp'

// Standalone silent cuts for editorial use. Run with the local Vite server.
// PILOT=1 node scripts/expedition-film.mjs         Three sample frames per shot
// node scripts/expedition-film.mjs [dragon bridge eva eagle]
// node scripts/expedition-film.mjs eagle-smooth    Separate Eagle comparison take
// RESUME=1 node scripts/expedition-film.mjs        Continue an interrupted identical take
// ASSEMBLE=1 node scripts/expedition-film.mjs      Re-encode existing frames offline
// SHEETS=1 node scripts/expedition-film.mjs        Refresh contacts without WebGL
// The active camera follows a continuous path in the real 3D scene. The
// WebGL framebuffer contains the actual terrain, shadows, hands and panels.
// No prerecorded plates, generated imagery, external audio or HUD layers.
const shots={dragon:120,bridge:120,eva:120,eagle:108},fps=24
const standard=Object.keys(shots)
shots['eagle-smooth']=shots.eagle
const names=process.argv.length>2?process.argv.slice(2):standard
for(const name of names)assert.ok(Object.hasOwn(shots,name),'Unknown cut '+name)
const preview=process.env.PILOT==='1'
const resume=process.env.RESUME==='1'&&!preview
const root='checks/eva/clips',directory=root+'/'+(preview?'preview':'frames')
const width=preview?960:1280,height=width*9/16,exec=promisify(execFile)
const tick=performance.now(),duration=()=>((performance.now()-tick)/1000).toFixed(1)+'s'
await mkdir(directory,{recursive:true})
const log=async(...values)=>{
 const row=[new Date().toISOString(),duration(),...values].join(' ')
 console.log(row)
 await appendFile(root+'/render.log',row+'\n')
}
const file=(name,i)=>directory+'/'+name+'/'+String(i).padStart(4,'0')+'.jpg'
async function checkpoint(name,n){
 let first=0
 while(resume&&first<n){
  try{
   const info=await stat(file(name,first))
   if(info.size<=20000)break
  }catch(e){if(e.code==='ENOENT')break;throw e}
  first++
 }
 return first
}
async function checkOverlap(name,i,frame){
 const stored=await readFile(file(name,i))
 const pixels=b=>sharp(b).resize(480,270).raw().toBuffer()
 const [a,b]=await Promise.all([pixels(stored),pixels(frame)])
 let delta=0
 for(let j=0;j<a.length;j++)delta+=Math.abs(a[j]-b[j])
 const mean=delta/a.length
 await log(name,'Replayed frame',i,'mean pixel difference',mean.toFixed(5))
 return mean<.6
}
const indicesFor=n=>preview?[0,Math.floor(n/2),n-1]:[0,.21,.42,.61,.8,1].map(x=>Math.round(x*(n-1)))
async function overview(){
 if(preview||names.length!==standard.length)return
 const w=480,h=270,frames=[]
 for(const name of names)for(const x of [0,.5,1]){
  const i=Math.round((shots[name]-1)*x)
  frames.push({input:await sharp(file(name,i)).resize(w,h).jpeg({quality:96}).toBuffer(),
   left:(frames.length%3)*w,top:Math.floor(frames.length/3)*h})
 }
 await sharp({create:{width:w*3,height:h*names.length,channels:3,background:'#040810'}})
  .composite(frames).jpeg({quality:95}).toFile(root+'/index.jpg')
}
async function sheet(name,indices){
 const w=preview?480:512,h=w*9/16
 const frames=await Promise.all(indices.map(async(i,t)=>({
  input:await sharp(file(name,i)).resize(w,h).jpeg({quality:95}).toBuffer(),
  left:(t%3)*w,top:Math.floor(t/3)*h
 })))
 await sharp({create:{width:w*3,height:h*Math.ceil(indices.length/3),channels:3,background:'#040810'}})
  .composite(frames).jpeg({quality:95}).toFile(root+'/'+(preview?'pilot-':'sheet-')+name+'.jpg')
}
async function encode(name,n){
 const out=root+'/'+name+'.mp4'
 await exec('ffmpeg',['-v','error','-y','-nostdin','-threads','2','-framerate',String(fps),
  '-start_number','0','-i',directory+'/'+name+'/%04d.jpg','-frames:v',String(n),
  '-vf','scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
  '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-color_range','tv',
  '-an','-c:v','libx264','-preset','slow','-crf','14','-threads','2','-g','48','-movflags','+faststart',out])
 const {stdout:decoded}=await exec('ffmpeg',['-v','error','-xerror','-nostdin','-threads','2','-i',out,
  '-vf','scale=160:90,format=gray','-f','rawvideo','-'],{encoding:'buffer',maxBuffer:4<<20})
 const area=160*90,stats=[]
 assert.equal(decoded.length,n*area)
 for(let i=0;i<n;i++){
  let luma=0,delta=0
  for(let ix=i*area;ix<(i+1)*area;ix++){
   luma+=decoded[ix]
   if(i>0)delta+=Math.abs(decoded[ix]-decoded[ix-area])
  }
  stats.push({i,luma:+(luma/area).toFixed(4),delta:+(delta/area).toFixed(4)})
 }
 await writeFile(root+'/'+name+'.json',JSON.stringify(stats,null,1))
 const contrasts=stats.slice(1).sort((a,b)=>a.delta-b.delta)
 const peak=contrasts.at(-1),median=contrasts[Math.floor(contrasts.length/2)]
 await log(name,'Frame difference · median',median.delta,'peak',peak.delta,'at',peak.i)
 const probe=JSON.parse((await exec('ffprobe',['-v','error','-show_entries','stream=codec_type,width,height,avg_frame_rate,nb_frames,duration','-of','json',out])).stdout)
 const [s]=probe.streams
 assert.equal(probe.streams.length,1);assert.equal(s.codec_type,'video');assert.equal(Number(s.nb_frames),n)
 assert.equal(s.width,width);assert.equal(s.height,height);assert.equal(s.avg_frame_rate,fps+'/1')
 await log(name,'Verified silent H.264',s.width+'x'+s.height,s.avg_frame_rate,'fps',s.duration+'s')
}
if(process.env.ASSEMBLE==='1'||process.env.SHEETS==='1'){
 assert.ok(!preview,'Pilot previews have too few frames for assembly')
 for(const name of names){
  await sheet(name,indicesFor(shots[name]))
  if(process.env.ASSEMBLE==='1')await encode(name,shots[name])
 }
 await overview()
}else await captureFilms()

async function captureFilms(){
 await log(preview?'PILOT':'CAPTURE',names.join(' '),width+'x'+height)
 const {browser,p,errors}=await studio({width,height,quality:'high'})
 p.setDefaultTimeout(240000)
 try{
  await p.evaluate(async ({fps,direct})=>{
   const {flight:f,view:g,controls:c,hud}=window,rig=g.rig,ev=c.eva
   const {Q,v,orient,clamp,tangent,smooth,up}=await import('/space/src/sim/math.ts')
   const {relativePort,startStation,setAssist}=await import('/space/src/expedition/fleet/orbit.ts')
   const {releaseEagle,startSortie,launchEagle,leftOnSurface}=await import('/space/src/expedition/fleet/sortie.ts')
   const {eagleOffset}=await import('/space/src/expedition/fleet/eagle-dimensions.ts')
   await document.fonts.ready
   c.sound.enabled=false
   if(!hud.clean)hud.toggle()
   g.optics.mode=direct?'standard':'cinema'
   const dt=1/fps
   const ease=x=>.5-.5*Math.cos(Math.PI*clamp(x))
   const camera=(cam,eye,aim,normal,fov,roll=0)=>{
    cam.position.copy(eye)
    cam.quaternion.copy(orient(aim.sub(eye),normal))
    cam.rotateZ(roll);cam.fov=fov;cam.near=.04;cam.far=230000
    cam.updateMatrixWorld();cam.updateProjectionMatrix()
   }
   window.primeCut=(id,n)=>{
    if(ev.active)ev.close()
    g.cameraEffect=undefined
    const walk=id==='bridge',outside=id==='eva',deck=walk||outside
    let x=0,k=0
    if(id==='dragon'){
     // Start partway through the same five-times assisted approach available
     // in the flight HUD. Leave the docking tunnel and its lamps unobscured.
     startStation(f,'iss','dragon')
     setAssist(f,true);f.setRate(5)
     for(let i=0;i<308;i++)f.advance(dt)
     g.cameraEffect=cam=>{
      const q=new Q().fromArray(f.s.station.q)
      const distance=14.1-1.11*k,angle=.465+.819*k
      const eye=v(Math.sin(angle)*distance,3.8-1.99*k,Math.cos(angle)*distance).applyQuaternion(q)
      const aim=v(.12,.52,-8.8+5.25*k).applyQuaternion(q)
      camera(cam,eye,aim,up(q),53.5-6.2*k,.053-.132*k)
     }
    }else if(id==='eagle'){
     startSortie(f);releaseEagle(f)
     f.navigate('land','moon')
     for(let i=0;f.ap&&i<8000;i++)f.advance(.157)
     if(!f.s.onGround)throw Error('Eagle landing failed')
     rig.update(f,1)
     const nose=tangent(rig.camera.position,f.d.n)
     g.cameraEffect=cam=>{
      const {s,d}=f
      const stage=s.descent?leftOnSurface(s.descent,f.time).p.sub(s.p):v()
      // Stage separation changes the simulated centre by 1.62 m. Subtract
      // that instantaneous change to keep both the lens and aim continuous.
      const shift=s.descent?eagleOffset:0
      const rise=Math.max(0,-stage.dot(d.n)-shift)
      const offset=stage.clone().multiplyScalar(.504).addScaledVector(d.n,-.496*shift)
      const eye=nose.clone().applyAxisAngle(d.n,-.211+.477*k).multiplyScalar(14.55+1.079*rise)
       .addScaledVector(d.n,2.4+.081*rise).add(offset)
      camera(cam,eye,offset.addScaledVector(d.n,.04),d.n,51.25-.8*k)
     }
    }else{
     f.reset('earth',walk?'galactica':'pl01')
     ev.open(outside)
     if(walk){
      // Back up inside the bridge before walking to the forward rail.
      for(let i=0;i<16;i++){
       f.advance(dt);ev.walk.step(dt,v(.14,0,.761),false,false)
      }
      for(let i=0;i<12;i++){
       f.advance(dt);ev.walk.step(dt,v(),false,false)
      }
     }else{
      // Cycle the actual airlock and start with a short suit jet pulse.
      ev.command('use')
      for(let i=0;i<95;i++){f.advance(dt);ev.indoor(dt)}
      ev.command('use')
      if(ev.mode!=='space')throw Error('EVA deployment failed')
     }
    }
    const jet=(direction,brake=false)=>{
     const normal=f.d.n.clone().applyQuaternion(f.s.q.clone().invert())
     ev.suit.space(dt,{direction,brake,up:0,boost:false},f.s.vehicle,normal,f.d.gravity/f.d.r)
    }
    if(outside)for(let i=0;i<44;i++){f.advance(dt);jet(v(.772,.526,.288))}
    rig.update(f,1)
    g.maps.focus(f.d.id,g.quality)
    g.sky.tiles.last=-10000;g.sky.tiles.update(f,true)
    g.ground.update(f)
    const position=()=>{
     if(walk){
      ev.look.set(.197-.323*k+.009*Math.sin(k*3.1),-.031-.134*k)
     }else if(outside){
      ev.look.toward(v(-.71+.92*k,.48+.41*k,-1.62+1.79*k).sub(ev.suit.p))
      ev.look.set(ev.look.yaw+.041-.098*k,ev.look.pitch+.068+.042*k)
     }
    }
    const draw=()=>g.draw(f,dt,deck?ev:undefined)
    position()
    window.warmCut=draw
    window.frameCut=(i,render)=>{
     x=i/(n-1);k=ease(x)
     if(i>0){
      if(id==='eagle'&&i===12)launchEagle(f)
      f.advance(dt)
      if(walk){
       const amount=.444*smooth(x,0,.167)*(1-smooth(x,.818,1))
       ev.walk.step(dt,v(-.049-.053*Math.sin(x*3),0,-1).multiplyScalar(amount),false,false)
      }else if(outside)jet(v(.041,.032,-.098),x>.886)
     }
     position()
     if(f.s.destroyed||deck&&!ev.active||id==='dragon'&&!f.s.station||id==='eagle'&&i>12&&!f.s.descent)
      throw Error('Lost simulation state during '+id)
     if(!render){
      if(id==='eagle'){g.ground.update(f,g.maps.tileFiltering);g.plume.update(f)}
      return
     }
     draw()
     const value=id==='dragon'?relativePort(f.s,f.s.station).gap:walk?ev.walk.p.z:outside?ev.suit.line.length:f.d.height
     return {image:g.canvas.toDataURL('image/jpeg',.993),state:value.toFixed(3),time:f.time.toFixed(3)}
    }
    return {primary:f.d.id,mode:g.optics.status,width:g.canvas.width,height:g.canvas.height}
   }
  },{fps,direct:process.env.DIRECT==='1'})
  const record=async(name,n,indices,first)=>{
   if(first===n)return true
   const take=name==='eagle-smooth'?'eagle':name
   const setup=await p.evaluate(([id,n])=>primeCut(id,n),[take,n])
   assert.equal(setup.width,width);assert.equal(setup.height,height)
   await log(name,setup.mode,'Loading',setup.primary)
   await p.waitForFunction(()=>!view.sky.tiles.pending&&
    (flight.s.primary==='earth'?['earth','clouds','ocean']:['earth','moon','relief']).every(k=>view.maps.high.has(k)))
   if(take==='eagle')await p.waitForFunction(()=>!view.ground.requested||['lunar','stone'].every(key=>view.ground.uniform[key].value.image?.complete))
   await p.evaluate(()=>{warmCut()})
   await p.waitForFunction(()=>!view.sky.tiles.pending)
   const start=performance.now()
   let prev
   for(let i=0;i<n;i++){
    // Replay every physics step and redraw four completed frames. Exposure
    // depends on the shot history, so a failed match restarts just that shot.
    const capture=preview?indices.includes(i):i>=first-4
    const frame=await p.evaluate(([i,capture])=>frameCut(i,capture),[i,capture])
    if(!capture)continue
    const bytes=Buffer.from(frame.image.split(',')[1],'base64')
    assert.ok(bytes.length>20000,'Black or missing framebuffer')
    assert.ok(!prev||!prev.equals(bytes),'Duplicate frame in '+name+' at '+i)
    prev=bytes
    if(i===first-1&&!await checkOverlap(name,i,bytes))return false
    if(i<first)continue
    const path=file(name,i)
    await writeFile(path+'.part',bytes)
    await rename(path+'.part',path)
    if(i%12===0||i+1===n||preview)
     await log(name,(i+1)+'/'+n,'clock',frame.time+'s','position',frame.state+'m',
      'elapsed',Math.round((performance.now()-start)/1000)+'s')
   }
   return true
  }
  for(const name of names){
   const n=shots[name],indices=indicesFor(n)
   await mkdir(directory+'/'+name,{recursive:true})
   const first=await checkpoint(name,n)
   if(first>0)await log(name,'Resuming',first,'of',n)
   if(!await record(name,n,indices,first)){
    await log(name,'Replayed frame differs. Rerendering this shot from frame one.')
    await record(name,n,indices,0)
   }
   assert.deepEqual(errors,[])
   await sheet(name,indices)
   if(!preview)await encode(name,n)
   await log(name,'Ready')
  }
 }finally{await browser.close()}
 await overview()
}
