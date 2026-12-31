// Capture the real WebGL view and interface for the short quasar preview.
// Use an isolated Vite instance with HMR disabled. Frame speed changes are
// listed in chapters.txt. No changes to the production flight loop.
import {studio} from './studio.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const fps=24,total=37*fps,dir='checks/horizon-film'
await fs.mkdir(dir,{recursive:true})
const chapters=[[0,'3C 273 · Orbital time-lapse (3× footage)'],[6,'Orbital map (3× footage)'],
 [10,'Random jump preview'],[14,'Review descent'],[17,'Jump to free fall'],[20.5,'Falling observer'],
 [29.875,'Event horizon'],[31.5,'Inside the horizon'],[35.875,'Flight summary'],[37,'End']]
let meta=';FFMETADATA1\n'
for(let i=0;i<chapters.length-1;i++){
 meta+='[CHAPTER]\nTIMEBASE=1/24\nSTART='+chapters[i][0]*fps+'\nEND='+chapters[i+1][0]*fps+'\ntitle='+chapters[i][1]+'\n'
}
await fs.writeFile(dir+'/chapters.txt',meta)
const {browser,p,errors}=await studio({width:1280,height:720,quality:'high'})
const audio=process.argv.includes('audio')
try{
 await p.evaluate(async ({fps,total,audio})=>{
  const {flight:f,view:g,hud:h,controls:c}=window
  await document.fonts.ready
  const css=document.createElement('style')
  css.textContent='*{transition:none!important;animation-duration:0s!important}'
  document.head.appendChild(css)
  if(h.clean)h.toggle()
  f.reset('quasar')
  let current=0
  if(audio){
   const buffer=new OfflineAudioContext(1,total*48000/fps,48000)
   const timed=new Proxy(buffer,{get(ctx,prop){
    if(prop==='currentTime')return current/fps
    if(prop==='state')return 'running'
    const v=Reflect.get(ctx,prop,ctx)
    return typeof v==='function'?v.bind(ctx):v
   }})
   window.AudioContext=class{constructor(){return timed}}
   c.sound.enabled=true
   await c.sound.unlock()
   window.getCabin=async()=>{
    const audio=await buffer.startRendering(),bytes=new Uint8Array(audio.getChannelData(0).buffer)
    let binary=''
    for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768))
    return btoa(binary)
   }
  }else{
   const {icon}=await import('/space/src/ui/icons.ts')
   document.querySelector('[data-action="sound"]').innerHTML=icon('Volume2')
   g.draw(f,1)
  }
  let seed=5
  const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const actions=new Map([[0,'watch-orbit'],[6,'map'],[10,'watch-orbit'],[12,'map-random'],[14,'map-cancel'],[17,'begin-fall'],[20.5,'playback/4'],[28,'playback/1'],[31,'playback/4']])
  window.sample=k=>{
   current=k
   const t=k/fps,action=actions.get(t)
   if(action){
    if(k)c.sound.tick()
    if(action!=='map-random')c.action(action)
    if(t===10||t===12){
     const rng=Math.random
     try{Math.random=next;c.action('map-random')}finally{Math.random=rng}
    }
    if(t===14){c.action('flight');c.action('horizon')}
   }
   const dt=(t<10?3:1)/fps
   c.frame(dt)
   if(!audio){
    if(h.map)c.map.draw(true)
    else g.draw(f,dt)
    h.update(true)
    document.querySelector('#toast').hidden=true
   }
   return [f.phase,f.falling?.radiusRs?.toFixed(4)??f.orbitPhase.toFixed(2),c.panels.name||'',h.map].join(' ')
  }
 },{fps,total,audio})
 if(audio){
  const bytes=await p.evaluate(total=>{
   for(let k=0;k<total;k++)window.sample(k)
   return window.getCabin()
  },total)
  await fs.writeFile(dir+'/cabin.pcm',Buffer.from(bytes,'base64'))
 }else{
  const start=Date.now()
  for(let k=0;k<total;k++){
   const status=await p.evaluate(k=>window.sample(k),k)
   const file=dir+'/'+String(k).padStart(4,'0')+'.jpg'
   if(k>=Number(process.env.FIRST_FRAME||0)){
    if((k>=fps*10&&k<fps*17&&k%(2*fps)!==0)||k>fps*36){
     await fs.copyFile(dir+'/'+String(k-1).padStart(4,'0')+'.jpg',file)
    }else await p.screenshot({path:file,type:'jpeg',quality:98,timeout:85000})
   }
   if(k%12===0||k===total-1)console.log(k,Math.round((Date.now()-start)/1000)+'s',status)
  }
  assert.equal(await p.evaluate(()=>flight.falling?.done),true)
 }
 assert.deepEqual(errors,[])
 console.log('Capture complete.')
}finally{await browser.close()}
