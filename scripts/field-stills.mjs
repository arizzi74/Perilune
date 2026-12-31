import {studio} from './studio.mjs'
import sharp from 'sharp'
import {writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='checks/surface/gallery/'
mkdirSync(out,{recursive:true})
const art={ocean:'riuniel-d',ice:'enomtar-d',antarctic:'myivnis-f',gust:'axaven-c',limbo:'riuniel-e'}
const clips={
 ocean:['mw4w3',-76,-82,'boat',7.9,.736,.141],
 ice:['mw24w3',-76,-168,[-33,8.4,27,-5,10.6,-15,49]],
 antarctic:['mw3r5',-74,-106,[-32,5,28,-6.5,12.4,-12,49]],
 gust:['mw226w2',52,142,'rover',3.3,-.59,.18],
 limbo:['mw4r4',-80,180,'rover',5,.45,.26],
 storm:['mw176g2',0,0,'storm',2.45],
}
const picks=process.argv.slice(2).filter(n=>n!=='--cards')
if(!picks.length)picks.push(...Object.keys(clips))
process.env.SILENT='1'
const width=+process.env.WIDTH||1152
const {browser,p,errors}=await studio({width,height:width*.5625,quality:process.env.QUALITY||'low',touch:process.env.TOUCH!=='0'})
p.setDefaultTimeout(155000)
try{
 await p.evaluate(async mode=>{
  const {placeSite}=await import('/space/src/expedition/sites.ts')
  const {ensureGalaxyBody}=await import('/space/src/expedition/galaxy/install.ts')
  const {v,orient}=await import('/space/src/sim/math.ts')
  const {Look}=await import('/space/src/expedition/eva/motion.ts')
  const {SurfaceVehicle}=await import('/space/src/expedition/surface/vehicle.ts')
  const {view,flight:f}=window,g=view.ground
  const rider=new SurfaceVehicle(g,f),suit=v(),look=new Look(),dt=1/25
  view.tilesAllowed=false
  view.optics.mode=mode
  await Promise.all([view.maps.prepareClouds(),view.maps.resolveBasins?.()])
  window.prepare=([id,lat,lon,take,t=1,yaw=0,pitch=0,weather=0])=>{
   rider.exit(suit);g.observer=undefined;window.eye=undefined
   if(!ensureGalaxyBody(id))throw Error(id)
   const storm=take==='storm',drive=typeof take==='string'&&!storm
   if(storm)f.reset(id+'-storm','pl01')
   else if(!placeSite(f,[id,lat,lon].join(','),'pl01'))throw Error(id+' missing')
   f.paused=false;f.setRate(1);f.clock=storm?0:4.7
   view.rig.update(f,dt)
   view.maps.focus(f.d.id,view.quality)
   g.update(f,view.maps.tileFiltering)
   for(let j=0;j<weather;j++)g.cycleWeather()
   if(drive){
    suit.copy(g.group.position).negate().applyQuaternion(g.group.quaternion.clone().invert())
    suit.x+=8.55;suit.z-=1.75
    suit.y=g.surfaceHeight(suit.x,suit.z)+1.67
    g.observer=suit
    if(!rider.deploy(take,suit))throw Error('Missing '+take+' at '+id)
    look.set(yaw,pitch)
   }
   for(let i=0;i<t/dt;i++){
    f.advance(dt)
    if(drive)rider.drive(dt,{forward:1,vertical:0,right:0,boost:true,brake:false},look)
    view.rig.update(f,dt)
    view.sky.weather.update(f,view.sky.weatherRate)
    g.update(f,view.maps.tileFiltering)
    view.plume.update(f)
   }
   if(!storm)window.eye={interior:false,overlay(){},camera(cam){
    if(drive){rider.camera(cam);return}
    const [x,y,z,atX,atY,atZ,fov]=take
    const base=g.surfaceHeight(0,0)
    const pos=v(x,Math.max(base+y,g.surfaceHeight(x,z)+1.8),z)
    const look=v(atX,base+atY,atZ).sub(pos)
    cam.position.copy(pos).applyQuaternion(g.group.quaternion).add(g.group.position)
    cam.quaternion.copy(g.group.quaternion).multiply(orient(look,v(0,1,0)))
    cam.fov=fov;cam.near=.04;cam.far=230000
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
   }}
   return [id,f.d.b.name,f.d.water,f.d.ground,g.weatherLabel,rider.info]
  }
  window.frame=()=>{view.draw(f,dt,window.eye);return view.canvas.toDataURL()}
 },process.env.FX||'standard')
 for(const name of picks){
  const shot=clips[name]
  console.log(name,JSON.stringify(shot),JSON.stringify(await p.evaluate(v=>prepare(v),shot)))
  await p.waitForTimeout(330)
  const data=await p.evaluate(()=>frame())
  const png=Buffer.from(data.split(',')[1],'base64')
  writeFileSync(out+name+'.png',png)
  if(art[name]&&process.argv.includes('--cards'))await sharp(png).resize(900,506).webp({quality:89}).toFile('public/explore/sites/'+art[name]+'.webp')
  assert.deepEqual(errors,[])
 }
} finally { await browser.close() }
