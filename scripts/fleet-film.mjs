import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import {studio} from './studio.mjs'

// Each cut starts in an actual simulator state. The clean flight chapters
// use the WebGL framebuffer directly. The two hangars include DOM controls.
const shots=[
 ['starship',60,'Starship · Engine inspection'],
 ['orbit',72,'Starship · Burn over Earth'],
 ['cockpit',48,'Starship · Flight deck'],
 ['entry',72,'Starship · Earth entry'],
 ['flip',84,'Starship · Landing flip'],
 ['landing',72,'Starship · Powered landing on Earth'],
 ['galactica',60,'Galactica · Fleet carrier'],
 ['io',72,'Galactica · Io and Jupiter'],
 ['bridge',48,'Galactica · Bridge over Earth'],
 ['deploy',60,'PL-01 · Starboard pod departure'],
 ['lunar',72,'PL-01 · Touchdown on the Moon']
]
const rate=24,folder='checks/fleet-film',pilot=!!process.env.PILOT
const selected=process.argv.slice(2)
let total=0,metadata=';FFMETADATA1\n'
for(const [id,n,title] of shots){
 metadata+='[CHAPTER]\nTIMEBASE=1/24\nSTART='+total+'\nEND='+(total+n)+'\ntitle='+title+'\n'
 total+=n
}
assert.equal(total,720)
await fs.mkdir(folder,{recursive:true})
await fs.writeFile(folder+'/chapters.txt',metadata)
const {browser,p,errors}=await studio({width:pilot?960:1280,height:pilot?540:720,quality:'high'})
p.setDefaultTimeout(156000)
try{
 await p.evaluate(async ({rate,total})=>{
  const {flight:f,view:g,hud:h,controls:c}=window,rig=g.rig,bay=g.hangar
  const css=document.createElement('style')
  css.textContent='*{transition:none!important;animation-duration:0s!important}body.clean #restore{display:none!important}'
  document.head.append(css)
  await document.fonts.ready
  const dt=1/rate
  let audioTime=0
  window.startAudio=async()=>{
   const render=new OfflineAudioContext(1,total*48000/rate,48000)
   const timed=new Proxy(render,{get(ctx,prop){
    if(prop==='currentTime')return audioTime/rate
    if(prop==='state')return 'running'
    const value=Reflect.get(ctx,prop,ctx)
    return typeof value==='function'?value.bind(ctx):value
   }})
   window.AudioContext=class{constructor(){return timed}}
   c.sound.enabled=true
   await c.sound.unlock()
   window.master=async()=>{
    const out=await render.startRendering(),pcm=new Uint8Array(out.getChannelData(0).buffer)
    let binary=''
    for(let i=0;i<pcm.length;i+=32000)binary+=String.fromCharCode(...pcm.subarray(i,i+32000))
    return btoa(binary)
   }
  }
  const prep=(id,n,draw)=>{
   const hangar=['starship','galactica'].includes(id)
   const carrier=['galactica','bridge','deploy','io'].includes(id)
   const model=carrier?'galactica':id==='lunar'?'pl01':'starship'
   const scenario=['entry','flip','landing'].includes(id)?'earth-entry':id==='lunar'?'moon':id==='io'?'io':'earth'
   if(bay.open)c.panels.close()
   const restore=()=>{
    f.reset(scenario,model)
    if(id==='lunar')f.navigate('land','moon')
   }
   restore()
   if(id==='lunar'||id==='landing'){
    let frames=0
    while(f.ap&&frames<14000){f.advance(dt);frames++}
    if(!f.s.onGround)throw Error('Missing contact for '+id)
    const advance=Math.max(0,frames-n+17)
    restore()
    for(let k=0;k<advance;k++)f.advance(dt)
   }else if(id==='entry'||id==='flip'){
    const threshold=id==='entry'?61800:1970
    for(let k=0;f.ap&&f.d.alt>threshold&&k<10000;k++)f.advance(dt)
    if(!f.ap)throw Error('Missed entry cue')
   }
   if(id==='cockpit')f.setThrottle(.17)
   rig.update(f,1)
   if(id==='cockpit'||id==='bridge')rig.change('cockpit')
   if(id==='deploy'){
    if(!f.canDeployLander)throw Error(f.landerUnavailable)
    if(!draw)c.sound.update(f)
    f.deployLander();rig.update(f,1)
   }
   if(h.clean===hangar)h.toggle()
   c.sound.enabled=true
   if(hangar&&draw){
    c.panels.show('hangar')
    bay.rotate(true)
    g.inspect(1000)
   }
   if(!hangar&&draw)g.draw(f,1)
   window.take=(frame,render,pcm=false)=>{
    const x=frame/(n-1),k=x*x*(3-2*x)
    if(hangar){
     const powered=frame>=12
     if(pcm){
      const amount=powered?.5*(1-Math.exp(-(frame-11)*dt*5.2)):0
      c.sound.previewEngine(model,amount)
      if(frame===n-1)c.sound.fadeCabin()
      audioTime++
      return
     }
     if(powered!==bay.testing)c.action('test-engine')
     bay.yaw=id==='starship'?1.26-.6*k:.66+.62*k
     bay.tilt=id==='starship'?.48-.18*k:.35+.14*k
     if(render)g.inspect(1000+(frame+1)*1000/rate)
     return
    }
    if(id==='orbit'||id==='io')f.setThrottle(Math.min(.67,.05+frame/15))
    f.advance(dt)
    if(pcm){c.sound.update(f);audioTime++;return}
    switch(id){
     case 'orbit':rig.yaw=-.14+.41*k;rig.pitch=.063-.11*k;rig.zoom=.94-.16*k;break
     case 'cockpit':rig.yaw=-.24+.29*k;rig.pitch=.03-.154*k;break
     case 'entry':rig.yaw=-.23+.31*k;rig.pitch=.08-.15*k;rig.zoom=.95-.17*k;break
     case 'flip':rig.yaw=.225-.26*k;rig.pitch=.13-.07*k;rig.zoom=.86-.08*k;break
     case 'landing':rig.yaw=.12+.26*k;rig.pitch=-.12+.177*k;rig.zoom=.85+.03*k;break
     case 'io':rig.yaw=-.17+.234*k;rig.pitch=.045-.092*k;rig.zoom=1.09-.12*k;break
     case 'bridge':rig.yaw=.17-.30*k;rig.pitch=.056-.166*k;break
     case 'deploy':rig.yaw=.23-.54*k;rig.pitch=-.055+.112*k;rig.zoom=1.22-.43*k;break
     case 'lunar':rig.yaw=-.23+.6*k;rig.pitch=.018-.075*k;rig.zoom=.97-.126*k;break
    }
    if(render){
     g.draw(f,frame===0?1:dt)
     return {jpeg:g.canvas.toDataURL('image/jpeg',.987),phase:f.phase,alt:Math.round(f.d.alt),height:f.d.height.toFixed(1),power:Math.round(f.s.burn*100)}
    }
    if(render===null)rig.update(f,dt)
   }
  }
  window.prime=prep
 },{total,rate})
 if(!pilot&&(!selected.length||selected.includes('audio'))){
  const audio=await p.evaluate(async shots=>{
   await startAudio()
   for(const [id,n] of shots){
    prime(id,n,false)
    for(let i=0;i<n;i++)take(i,false,true)
   }
   return master()
  },shots)
  await fs.writeFile(folder+'/cabin.pcm',Buffer.from(audio,'base64'))
  console.log('Recorded mechanical cabin effects')
 }
 const start=Date.now()
 for(const name of selected.length?selected.filter(a=>a!=='audio'):shots.map(a=>a[0])){
  const index=shots.findIndex(a=>a[0]===name)
  assert.ok(index>=0,'Unknown shot '+name)
  const offset=shots.slice(0,index).reduce((n,a)=>n+a[1],0),n=shots[index][1]
  const hangar=['starship','galactica'].includes(name)
  console.log('Loading',name,offset)
  await p.evaluate(([id,n])=>prime(id,n,true),[name,n])
  if(hangar)await p.evaluate(()=>Promise.all([...document.querySelectorAll('.fleet-options img')].map(img=>img.decode())))
  else{
   await p.waitForFunction(()=>!view.sky.tiles.pending&&view.maps.high.has(flight.s.primary),null,{timeout:65000})
   if(['entry','flip','landing'].includes(name))await p.evaluate(()=>view.maps.prepareClouds())
   if(name==='landing'||name==='lunar')await p.waitForFunction(()=>!view.ground.requested||['lunar','stone'].every(key=>view.ground.uniform[key].value.image?.complete),null,{timeout:8000}).catch(()=>{})
   await p.waitForTimeout(120)
   await p.evaluate(()=>{view.draw(flight,1);view.draw(flight,.01)})
  }
  const keyframes=new Set([0,Math.floor(n*.46),n-1])
  for(let i=0;i<n;i++){
   const capture=!pilot||keyframes.has(i)
   const status=await p.evaluate(([i,capture])=>take(i,capture?true:null),[i,capture])
   if(!capture)continue
   const file=folder+'/'+(pilot?'test-'+String(index).padStart(2,'0')+'-'+name+'-':'')+String(offset+i).padStart(4,'0')+'.jpg'
   if(hangar)await p.screenshot({path:file,type:'jpeg',quality:98,timeout:85000})
   else await fs.writeFile(file,Buffer.from(status.jpeg.split(',')[1],'base64'))
   if(i%18===0||i===n-1||pilot)console.log(name,i,offset+i,Math.round((Date.now()-start)/1000)+'s',status?.phase||'Preview',status?.height||'',status?.power??'')
  }
 }
 assert.deepEqual(errors,[])
 console.log('Capture complete.')
}finally{await browser.close()}
