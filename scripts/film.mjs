// Capture the real flight HUD, WebGL canvas and cabin audio. Use a Vite
// development server on localhost. STUDIO_URL can point to an isolated build.
import fs from 'node:fs/promises'
import {studio} from './studio.mjs'
import assert from 'node:assert/strict'
// SURVEY=1 selects the current tour. PILOT=1 makes a cheap framing proof.
const survey=!!process.env.SURVEY,pilot=!!process.env.PILOT
const fps=24,folder=survey?'checks/survey-film':'checks/film'
const shots=survey?[
 ['earth',60,'Earth orbit · Main engines'],['moon',48,'Lunar orbit'],
 ['mars',66,'Touchdown on Mars'],['dimorphos',66,'The Didymos binary asteroid'],
 ['belts',72,'Jupiter · The Great Red Spot'],['jupiter-storm',84,'Jupiter · Storm descent'],
 ['rings',66,'Saturn · The rings'],['chart',66,'Interstellar navigation'],['passage',120,'Dimensional jump · Saturn to TRAPPIST-1 e'],
 ['trappiste',48,'TRAPPIST-1 e · Temperate candidate'],['trappistg',48,'TRAPPIST-1 g · Ice fields'],
 ['kepler442b',72,'Ocean splashdown on Kepler-442 b'],['betapic',60,'Beta Pictoris · Debris disk'],
 ['neptune',48,'Neptune · Winds'],['neptune-storm',84,'Neptune · Lightning beneath the clouds']
]:[
 ['earth',72,'Earth orbit · Main engines'],['moon',54,'Lunar orbit'],['entry',72,'Earth · Atmospheric entry'],
 ['io',60,'Io orbit'],['surface',78,'Touchdown on Io'],['transit',60,'Jupiter · Double shadow transit'],
 ['clouds',66,'Jupiter · Atmospheric entry'],['weather',60,'Earth · Cloud time-lapse'],
 ['belts',72,'Jupiter · The Great Red Spot'],['kepler16b',66,'Kepler-16 · Twin stars'],
 ['jump',144,'Dimensional jump · Earth to Cygnus X-1'],['lich',72,'Lich · Pulsar wind'],
 ['draugr',66,'Landing on Draugr'],['quasar',66,'3C 273 · Quasar']
]
await fs.mkdir(folder,{recursive:true})
let total=0,meta=';FFMETADATA1\n'
for(const [name,n,title] of shots){
 meta+='[CHAPTER]\nTIMEBASE=1/24\nSTART='+total+'\nEND='+(total+n)+'\ntitle='+title+'\n'
 total+=n
}
assert.equal(total,1008)
await fs.writeFile(folder+'/chapters.txt',meta)
const {browser,p,errors}=await studio({width:pilot?864:1280,height:pilot?486:720,quality:'auto'})
try{
 await p.evaluate(async ({total,fps})=>{
  await document.fonts.ready
  const css=document.createElement('style')
  css.textContent='*{transition:none!important;animation-duration:0s!important}'
  document.head.appendChild(css)
  const {flight:f,view:g,hud:h,controls}=window
  if(h.clean)h.toggle()
  const dt=1/fps
  const render=new OfflineAudioContext(1,total*48000/fps,48000)
  let current=0
  const timed=new Proxy(render,{get(ctx,prop){
   if(prop==='currentTime')return current/fps
   if(prop==='state')return 'running'
   const value=Reflect.get(ctx,prop,ctx)
   return typeof value==='function'?value.bind(ctx):value
  }})
  window.AudioContext=class{constructor(){return timed}}
  const sound=controls.sound
  sound.enabled=true
  await sound.unlock()
  const cabin=document.querySelector('[data-action="sound"]')
  const {icon}=await import('/space/src/ui/icons.ts')
  cabin.innerHTML=icon('Volume2')
  window.finishAudio=async()=>{
   const out=await render.startRendering(),pcm=new Uint8Array(out.getChannelData(0).buffer)
   let binary=''
   for(let i=0;i<pcm.length;i+=32000)binary+=String.fromCharCode(...pcm.subarray(i,i+32000))
   return btoa(binary)
  }
  window.setup=(name,count,draw)=>{
   const chart=name==='chart'
   const landing=['surface','draugr','mars','kepler442b','dimorphos'].includes(name)
   const weather=['weather','belts','rings','trappiste','trappistg','neptune'].includes(name)
   const sc=({rings:'saturn',chart:'saturn',passage:'saturn',transit:'jupiter',surface:'io',entry:'earth-entry',clouds:'jupiter-entry',jump:'earth',weather:'earth',belts:'jupiter'})[name]||name
   f.reset(sc)
   if(landing){
    f.navigate('land',sc)
    let i=0
    while(f.ap&&i<9000){i++;f.advance(dt)}
    if(!f.s.onGround)throw Error('Touchdown failed on '+sc)
    const take=Math.max(0,i-count+(name==='dimorphos'?29:17))
    f.reset(sc);f.navigate('land',sc)
    for(let k=0;k<take;k++)f.advance(dt)
   }else if(name==='entry'||name==='clouds'){
    const z=name==='entry'?60000:158000
    for(let i=0;i<12000&&f.ap&&f.d.alt>z;i++)f.advance(dt)
    if(name==='clouds')f.setRate(2)
   }else if(name.endsWith('-storm')){
    // Let the first flash and its delayed thunder fit into the same shot.
    for(let i=0;i<(name==='neptune-storm'?40:28);i++)f.advance(dt)
   }else if(name==='transit')f.setRate(500)
   else if(name==='moon'||name==='io')f.setRate(name==='io'?20:100)
   else if(name==='kepler16b')f.setRate(20)
   if(draw){
    if(h.map)controls.action('flight-silent')
    if(chart)controls.action('map-stars')
    g.rig.update(f,1)
    g.rig.change('chase')
    if(weather){
     if(!g.rig.observe(f,sc))throw Error('Weather view unavailable')
     g.rig.weatherSpeed=['trappistg','trappiste','weather'].includes(name)?14400:43200
    }
    g.rig.update(f,1)
    g.maps.focus(f.d.id,g.quality)
    if(name==='entry'||name==='clouds')void g.maps.prepareClouds()
    g.sky.tiles.last=-10000;g.sky.tiles.update(f,!g.rig.weather)
    g.ground.update(f)
   }
   window.runCapture=(frame,draw)=>{
    const t=frame/(count-1),k=.5-.5*Math.cos(t*Math.PI)
    if(frame===12&&name==='passage')f.navigate('warp','trappiste')
    if(frame===19&&name==='earth')f.setThrottle(.78)
    if(frame===12&&name==='jump')f.navigate('warp','cygnus')
    if(frame>0)f.advance(dt)
    const status=[f.phase,Math.round(f.d.alt),Math.round(f.d.height),f.s.heat.toFixed(0),f.d.airspeed.toFixed(0)]
    if(!draw){if(!frame&&current&&draw!==null)sound.tick(true);sound.update(f);current++;return status}
    const rig=g.rig
    if(chart){
     if(frame===23)controls.map.preview('trappiste')
     controls.map.draw(true)
    }else if(name==='earth'){
     rig.yaw=.125-.265*k;rig.pitch=-.042+.084*k;rig.zoom=1.11-.12*k
    }else if(name==='moon'){
     rig.yaw=.35-.62*k;rig.pitch=-.035+.14*k;rig.zoom=.93+.21*k
    }else if(name==='entry'){
     rig.yaw=.25-.54*k;rig.pitch=.036-.096*k;rig.zoom=1.05-.10*k
    }else if(name==='io'){
     rig.yaw=-.14+.24*k;rig.pitch=.017-.063*k;rig.zoom=.872+.25*k
    }else if(landing){
     rig.yaw=-.095+.26*k;rig.pitch=-.055+.083*k;rig.zoom=1.15-.165*k
    }else if(name==='transit'){
     rig.yaw=-.096+.17*k;rig.pitch=.055-.091*k;rig.zoom=1.06-.025*k
    }else if(name==='clouds'){
     rig.yaw=-.18+.65*k;rig.pitch=-.08+.21*k;rig.zoom=.9+.25*k
    }else if(name==='kepler16b'){
     rig.yaw=.087-.22*k;rig.pitch=.036-.088*k;rig.zoom=1.05-.18*k
    }else if(name==='weather'){
     rig.zoom=.82-.32*k
    }else if(name==='belts'){
     rig.zoom=.66-.37*k;rig.pitch=.065+.03*k
    }else if(name==='rings'){
     rig.pitch=.04-.41*k;rig.zoom=.73-.18*k;rig.yaw=-.28+.32*k
    }else if(name==='trappiste'||name==='trappistg'){
     const n=f.e.sunDir(sc),axes=f.e.axes(sc)
     rig.yaw=Math.atan2(n.dot(axes.z),n.dot(axes.x))+.854*Math.PI+(name==='trappistg'?-.28:.34)+.18*k
     rig.zoom=name==='trappiste'?1.09-.36*k:.72+.30*k
    }else if(name==='neptune'){
     rig.zoom=.78-.368*k;rig.pitch=.138+.02*k;rig.yaw=.13-.21*k
    }else if(name.endsWith('-storm')){
     rig.pitch=-.035+.067*k;rig.yaw=-.12+.32*k;rig.zoom=1.03-.19*k
    }else if(name==='betapic'){
     rig.zoom=.96+.11*k;rig.pitch=.015+.068*k;rig.yaw=-.102+.167*k
    }else if(name==='lich'){
     rig.zoom=1.17-.31*k
    }else if(name==='quasar'){
     rig.zoom=.85+.28*k
    }
    document.querySelector('#toast').hidden=true
    if(!chart)g.draw(f,frame?dt:1)
    h.update(true)
    return status
   }
  }
 },{total,fps})
 const requested=process.argv.slice(2)
 if(!requested.length||requested.includes('audio')){
  const data=await p.evaluate(async shots=>{
   for(const [name,count] of shots){
    window.setup(name,count,false)
    for(let i=0;i<count;i++)window.runCapture(i,false)
   }
   return window.finishAudio()
  },shots)
  await fs.writeFile(folder+'/cabin.pcm',Buffer.from(data,'base64'))
  console.log('Recorded mechanical cabin audio')
 }
 const start=Date.now()
 for(const name of requested.length?requested.filter(a=>a!=='audio'):shots.map(a=>a[0])){
  const offset=shots.findIndex(a=>a[0]===name)
  assert.ok(offset>=0,'Unknown shot '+name)
  let serial=shots.slice(0,offset).reduce((n,a)=>n+a[1],0)
  const count=shots[offset][1]
  await p.evaluate(([name,count])=>window.setup(name,count,true),[name,count])
  if(name==='entry'||name==='clouds'||name.endsWith('-storm'))await p.evaluate(()=>window.view.maps.prepareClouds())
  await p.waitForFunction(()=>!window.view.sky.tiles.pending&&(!['earth','moon','io','jupiter','draugr','mars'].includes(window.flight.s.primary)||window.view.maps.high.has(window.flight.s.primary)),null,{timeout:23000})
  await p.waitForFunction(()=>!window.view.ground.requested||['lunar','stone'].every(key=>window.view.ground.uniform[key].value.image?.complete),null,{timeout:6000}).catch(()=>{})
  await p.waitForTimeout(140)
  await p.evaluate(()=>{window.runCapture(0,true);window.runCapture(0,true)})
  const anchor=new Set([0,Math.floor(count*.49),Math.min(count-1,Math.round(2.84*fps)),count-1])
  if(name.endsWith('-storm'))anchor.add(name==='neptune-storm'?28:40)
  for(let i=0;i<count;i++){
   if(pilot&&!anchor.has(i)){
    await p.evaluate(k=>window.runCapture(k,null),i)
    serial++
    continue
   }
   const status=await p.evaluate(k=>window.runCapture(k,true),i)
   const file=folder+'/'+(pilot?'test-'+name+'-':'')+String(serial++).padStart(4,'0')+'.jpg'
   await p.screenshot({path:file,type:'jpeg',quality:98,timeout:85000})
   if(i%12===0||i===count-1)console.log(name,i,file,Math.round((Date.now()-start)/1000)+'s',status.join(' '))
  }
 }
 assert.deepEqual(errors,[])
 console.log('Capture complete.')
}finally{await browser.close()}
