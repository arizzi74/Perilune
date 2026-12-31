// Capture the simulator at 24 fps on an isolated Vite instance without HMR.
// Run with "pilot" for a contact sheet, then without arguments and encode
// with scripts/encode-film.sh gargantua. Set FIRST_FRAME to resume a capture.
// Adding LAST_FRAME saves an isolated range in the range subdirectory.
import {studio} from './studio.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import sharp from 'sharp'

const width=960,height=540,fps=24,folder='checks/gargantua-film'
const pilot=process.argv.includes('pilot')
const first=Number(process.env.FIRST_FRAME||0)
const scenes=[
 ['hole','Gargantua','100 MILLION SOLAR MASSES',4,2000],
 ['jump','Miller','DIMENSIONAL JUMP',3.5,1],
 ['ocean','Miller','LOW ORBIT',2.5,20],
 ['wave','Miller','TIDAL WAVE',5,20],
 ['ice','Mann','LOW ORBIT',3,100],
 ['frost','Mann','ICE RIDGES',2.5,1],
 ['sand','Edmunds','LOW ORBIT',3,100],
 ['descent','Edmunds','DESERT LANDING',2.5,1]
]
let total=0,meta=';FFMETADATA1\n'
const takes=scenes.map(([shot,world,caption,duration,rate])=>{
 const frames=duration*fps,start=total
 total+=frames
 meta+='[CHAPTER]\nTIMEBASE=1/24\nSTART='+start+'\nEND='+total+'\ntitle='+world+' · '+caption+' · '+rate+'×\n'
 return {shot,world,caption,rate,start,frames}
})
assert.equal(total,26*fps)
const range=process.env.LAST_FRAME!==undefined
const last=range?Number(process.env.LAST_FRAME):total-1
assert.ok(Number.isInteger(first)&&Number.isInteger(last)&&first>=0&&first<=last&&last<total)
assert.ok(!pilot||!range)
const output=range?folder+'/range':folder
await fs.mkdir(output,{recursive:true})
if(!range)await fs.writeFile(folder+'/chapters.txt',meta)
const {browser,p,errors}=await studio({width,height,quality:'auto',touch:true})
try{
 await p.evaluate(async ({width,height,fps,total})=>{
  const {flight:f,view:g,controls:{sound}}=window
  const {secondsToCrest}=await import('/space/src/sim/terrain.ts')
  const rig=g.rig,dt=1/fps
  // No trajectory charts or prompts are displayed in a clean capture.
  f.course=undefined
  const out=document.createElement('canvas')
  out.width=width;out.height=height
  const ctx=out.getContext('2d',{alpha:false})
  const mark=new Image()
  mark.src='/space/mark.svg'
  await Promise.all([mark.decode(),document.fonts.load('600 38px Space'),
   document.fonts.load('700 14px Inter'),document.fonts.load('500 14px "IBM Plex Mono"')])
  const fade=ctx.createLinearGradient(0,0,0,height)
  fade.addColorStop(0,'rgba(2,7,13,.44)')
  fade.addColorStop(.19,'rgba(2,7,13,0)')
  fade.addColorStop(.67,'rgba(2,7,13,0)')
  fade.addColorStop(1,'rgba(2,7,13,.79)')
  function label({world,caption,rate,shot},i){
   ctx.fillStyle=fade;ctx.fillRect(0,0,width,height)
   ctx.drawImage(mark,34,25,25,25)
   ctx.fillStyle='#f7fbff'
   ctx.font='700 14px Inter'
   let x=68
   for(const c of 'PERILUNE'){ctx.fillText(c,x,43);x+=ctx.measureText(c).width+3}
   ctx.font='500 14px "IBM Plex Mono"'
   let ticker=rate.toLocaleString('en-US')+'×'
   if(shot==='jump')ticker='FTL'
   ctx.textAlign='right'
   ctx.fillText(ticker,width-36,43)
   ctx.textAlign='left'
   ctx.fillStyle='#f8fbff'
   ctx.font='600 40px Space'
   ctx.fillText(world,34,height-57)
   ctx.fillStyle='#95ebff'
   ctx.font='500 14px "IBM Plex Mono"'
   x=36
   if(shot==='ice'||shot==='ocean'||shot==='sand')caption+='   /   '+Math.round(f.d.alt/1000)+' KM'
   for(const c of caption){ctx.fillText(c,x,height-32);x+=ctx.measureText(c).width+1.25}
   if(i>=total-15){
    ctx.fillStyle='rgba(0,0,0,'+((i-total+16)/15)**2+')'
    ctx.fillRect(0,0,width,height)
   }
  }
  let frame=0
  const offline=new OfflineAudioContext(1,total*48000/fps,48000)
  const timed=new Proxy(offline,{get(ctx,prop){
   if(prop==='currentTime')return frame/fps
   if(prop==='state')return 'running'
   const value=Reflect.get(ctx,prop,ctx)
   return typeof value==='function'?value.bind(ctx):value
  }})
  window.AudioContext=class{constructor(){return timed}}
  sound.enabled=true
  await sound.unlock()
  window.cabin=async()=>{
   const buffer=await offline.startRendering()
   const bytes=new Uint8Array(buffer.getChannelData(0).buffer)
   let binary=''
   for(let i=0;i<bytes.length;i+=32000)binary+=String.fromCharCode(...bytes.subarray(i,i+32000))
   return btoa(binary)
  }
  const position=(name,k)=>{
   const eased=k*.31+(.5-.5*Math.cos(Math.PI*k))*.69
   const aim=(yaw,pitch,zoom)=>{rig.yaw=yaw;rig.pitch=pitch;rig.zoom=zoom}
   const t=eased
   switch(name){
    case 'hole':aim(-.019+.019*t,.014-.014*t,.82+.18*t);break
    case 'jump':aim(0,0,1);break
    case 'ocean':aim(.12*t,-.38*t,1-.092*t);break
    case 'wave':aim(-.33+.86*t,.073-.065*t,1.2-.275*t);break
    case 'ice':aim(.045-.195*t,.082-.58*t,1.09-.187*t);break
    case 'frost':aim(-.73+.92*t,.104-.079*t,.955+.26*t);break
    case 'sand':aim(-.074+.15*t,.063-.593*t,.89+.062*t);break
    case 'descent':aim(.47-.57*t,.01+.06*t,1.14-.24*t);break
   }
  }
  let previous
  window.setup=async take=>{
   const {shot,world,rate}=take
   const id=world.toLowerCase(),land=shot==='wave'||shot==='frost'||shot==='descent'
   const continuation=shot==='jump'||shot==='ocean'
   if(!continuation)f.reset(id)
   if(shot==='jump'){
    f.navigate('warp','miller')
    if(!f.jump)throw Error('Jump unavailable')
   }else if(shot==='ocean'&&(f.jump||f.d.id!=='miller'))throw Error('Miller not reached')
   if(land){
    f.navigate('land',id)
    const step=shot==='wave'?1/60:dt
    let n=0
    while(f.ap&&n++<35000)f.advance(step)
    if(!f.s.onGround)throw Error('Touchdown failed on '+id)
    if(shot==='wave'){
     // Center this cut on the last approach, up to 9 seconds past the crest.
     const wait=secondsToCrest(f.d.n,f.d.b.r,f.e.axes(id),f.time)-91
     for(let i=0;i<Math.round(wait*10);i++)f.advance(.1)
    }
    if(shot==='descent'){
     f.reset(id);f.navigate('land',id)
     for(let i=0;i<n-39;i++)f.advance(step)
    }
   }
   if(shot!=='jump')f.setRate(rate)
   g.quality=land?'low':'auto'
   g.maps.focus(f.d.id,g.quality)
   if(land)await g.maps.prepareClouds()
   if(shot==='jump')await g.maps.load('miller',2048,true)
   if(!continuation){
    rig.update(f,1);rig.change('chase')
    position(shot,0);rig.update(f,1)
   }
   g.ground.update(f,g.maps.tileFiltering)
   previous=take
   return [shot,f.d.id,Math.round(f.d.height),f.s.onGround,f.actualRate]
  }
  window.step=(index,capture)=>{
   const {shot,start,frames,rate}=previous
   frame=start+index
   if(index===0&&frame>0)sound.tick(shot==='jump')
   if(index||shot==='jump')f.advance(dt)
   if(f.s.destroyed)throw Error(f.s.destroyed)
   if(shot!=='descent'&&f.actualRate!==rate)throw Error(shot+' running at '+f.actualRate)
   sound.update(f)
   position(shot,index/(frames-1))
   if(!capture){rig.update(f,dt);return}
   g.draw(f,dt)
   if(g.canvas.width!==width||g.canvas.height!==height)throw Error('Capture size changed')
   ctx.drawImage(g.canvas,0,0)
   label(previous,frame)
   const status=[f.d.id,f.phase,Math.round(f.d.height),f.actualRate]
   if(shot==='wave')status.push(Math.round(secondsToCrest(f.d.n,f.d.b.r,f.e.axes('miller'),f.time)))
   return {jpg:out.toDataURL('image/jpeg',.98).split(',')[1],status}
  }
 },{width,height,fps,total})
 const junction=await p.evaluate(async ()=>(await import('/space/src/sim/warp.ts')).JUNCTION)
 const departureFrame=Math.floor(junction*fps)-1
 const start=Date.now(),samples=[]
 let captured=0
 for(const take of takes){
  if(take.start>last)break
  const {shot,frames}=take
  console.log('Setup',await p.evaluate(take=>window.setup(take),take))
  if(shot!=='hole'&&shot!=='jump')await p.waitForFunction(()=>view.maps.high.has(flight.d.id))
  await p.waitForFunction(()=>!view.ground.requested||['lunar','stone'].every(key=>view.ground.uniform[key].value.image?.complete))
  const points=new Set([0,Math.floor(frames*.5),frames-1])
  if(shot==='wave'){points.add(24);points.add(96)}
  for(let i=0;i<frames&&take.start+i<=last;i++){
   // The transition caches a view of the departure orbit. Draw its final
   // frame when resuming in the arrival half of a jump.
   const k=take.start+i
   const draw=pilot?points.has(i):k>=first||shot==='jump'&&i===departureFrame
   const result=await p.evaluate(([i,draw])=>window.step(i,draw),[i,draw])
   if(!draw||(!pilot&&k<first))continue
   const file=output+'/'+(pilot?'pilot-':'')+String(k).padStart(4,'0')+'.jpg'
   await fs.writeFile(file,Buffer.from(result.jpg,'base64'))
   captured++
   if(pilot)samples.push(file)
   if(pilot||k%12===0||i===frames-1){
    const sec=(Date.now()-start)/1000
    console.log(k,Math.round(sec)+'s',Math.round((last-k)*sec/captured/60)+'m remaining',...result.status)
   }
  }
 }
 if(!range){
  assert.equal(await p.evaluate(()=>flight.s.onGround),true)
  const bytes=await p.evaluate(()=>window.cabin())
  await fs.writeFile(folder+'/cabin.pcm',Buffer.from(bytes,'base64'))
 }
 if(pilot){
  const tiles=await Promise.all(samples.map(async (file,i)=>({
   input:await sharp(file).resize(384,216).png().toBuffer(),top:Math.floor(i/3)*216,left:(i%3)*384
  })))
  await sharp({create:{width:1152,height:Math.ceil(samples.length/3)*216,channels:3,background:'#04070d'}})
    .composite(tiles).jpeg({quality:90}).toFile(folder+'/pilot.jpg')
 }
 assert.deepEqual(errors,[])
 console.log('Capture complete',captured,'frames')
}finally{await browser.close()}
