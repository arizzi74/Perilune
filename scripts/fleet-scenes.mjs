import {studio} from './studio.mjs'
import assert from 'node:assert/strict'
const width=+(process.env.WIDTH||1360),height=+(process.env.HEIGHT||800)
const {browser,p,errors}=await studio({width,height,quality:'high',touch:height>width})
const scenes=process.argv.slice(2)
try{
 await p.evaluate(async()=>{
  await document.fonts.ready
  const css=document.createElement('style');css.textContent='*{transition:none!important;animation-duration:0s!important}';document.head.append(css)
  hud.toggle()
  window.renderFleet=(n=1)=>{
   for(let i=0;i<n;++i)view.draw(flight,i?.01:1.)
   hud.update(true)
   for(const selector of ['#toast','#captions'])document.querySelector(selector).hidden=true
  }
  window.configureFleet=scene=>{
   const f=flight,rig=view.rig
   const [id,body,phase]=scene.split('.')
   const upper=id==='starship',deploy=phase==='deploy'||phase==='pod'
   const earth=phase==='entry'||phase==='flip'||phase==='splash'
   f.reset(earth?'earth-entry':body,id)
   if(phase==='hangar'){
    controls.panels.show('hangar')
    const bay=view.hangar;bay.rotate(false);bay.reset()
    return
   }
   if(phase==='landing'||phase==='touchdown')f.navigate('land',body)
   if(phase==='burn'||phase==='flare'){
    f.setThrottle(phase==='burn'?.64:.23)
    for(let i=0;i<32;++i)f.advance(.03125)
   }
   if(deploy){assertCanDeploy(f);f.deployLander();f.advance(.25)}
   if(f.ap){
    let frames=0
    while(f.ap&&++frames<6600){
     f.advance(.075)
     if(phase==='entry'&&f.s.heat>4e5&&f.d.alt<56000)break
     if(phase==='flip'&&f.d.alt<1440)break
     if(phase==='landing'&&f.d.height<21)break
    }
    if(f.s.destroyed)throw Error(f.s.destroyed)
   }
   view.rig.update(f,.1)
   if(phase==='cockpit')rig.change('cockpit')
   if(phase==='side'){rig.zoom=.80;rig.yaw=.33;rig.pitch=.055}
   if(phase==='pod'){rig.pitch=.186;rig.yaw=-.48;rig.zoom=1.6}
   if(phase==='flare'){rig.yaw=-.24;rig.pitch=.15;rig.zoom=.83}
   if(phase==='front'){rig.yaw=1.49;rig.pitch=.05;rig.zoom=.82}
   if((phase==='clean'||processClean)&&!hud.clean)hud.toggle()
   else if(phase!=='clean'&&!processClean&&hud.clean)hud.toggle()
   renderFleet()
   function assertCanDeploy(f){if(!f.canDeployLander)throw Error(f.landerUnavailable)}
  }
 })
 await p.evaluate(on=>window.processClean=on,!!process.env.CLEAN)
 const prefix=process.env.PREFIX||'edition'
 for(const scene of scenes.length?scenes:['starship.earth','galactica.earth','galactica.earth.deploy','starship.earth.entry','starship.earth.flip','starship.moon.touchdown','starship.earth.cockpit','galactica.earth.cockpit']){
  console.log(scene)
  await p.evaluate(name=>{controls.panels.close();configureFleet(name)},scene)
  if(scene.endsWith('.hangar')){
   await p.evaluate(async()=>{
    await Promise.all([...document.querySelectorAll('.fleet-options img')].map(img=>img.decode()))
    view.inspect(performance.now()+40)
   })
  }else{
   await p.waitForFunction(()=>!view.sky.tiles.pending&&(!['earth','moon','io','jupiter','draugr','mars'].includes(flight.s.primary)||view.maps.high.has(flight.s.primary)),null,{timeout:35000})
   if(/entry|flip|splash/.test(scene))await p.evaluate(()=>view.maps.prepareClouds())
   await p.waitForTimeout(140)
   const status=await p.evaluate(()=>{renderFleet(2);return [flight.phase,flight.s.vehicle,flight.d.alt,flight.s.heat,flight.s.burn]})
   console.log(...status)
  }
  await p.screenshot({path:'checks/'+prefix+'-'+scene.replaceAll('.','-')+'.png',timeout:85000})
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
