import {studio} from './studio.mjs'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
// Render the atlas from the same models, shaders and orbital phases as flight.
// Run with the local Vite server active. Publish only after every shot passes.
const {browser,p,errors}=await studio({width:900,height:240})
const frontier=['gargantua','miller','mann','edmunds']
const globes=!!process.env.GLOBES
const rows=globes?'earth moon jupiter io europa ganymede callisto kepler16b k16a k16dwarf hde draugr poltergeist phobetor quasar gargantua miller mann edmunds'.split(' ').map(id=>[id,'']):[
 ...'kepler16b k16a k16dwarf cygnus hde lich draugr poltergeist phobetor quasar gargantua miller mann edmunds'.split(' ').map(id=>[id,'']),
 ['earth','sol'],['kepler16b','kepler'],['cygnus','binary'],['lich','pulsar'],['quasar','nucleus'],['gargantua','gargantua']
]
const out=globes?'checks/globes':'checks/thumbs'
await fs.mkdir(out,{recursive:true})
try{
 for(const [id,card] of rows){
  if(process.env.FRONTIER&&!frontier.includes(id))continue
  if(process.env.ONLY&&process.env.ONLY!==(card||id))continue
  const high=[...frontier.slice(1),'earth','io','moon','jupiter','europa','ganymede','callisto','draugr','poltergeist','phobetor'].includes(id)
  await p.evaluate(id=>{
   const f=window.flight,g=window.view
   if(['jupiter','europa','ganymede','callisto'].includes(id)){
    f.reset('io')
    f.navigate('warp',id)
    while(f.jump)f.advance(.14)
   }else f.reset(id)
   g.maps.focus(id,'high')
  },id)
  if(high)await p.waitForFunction(id=>window.view.maps.high.has(id),id)
  const data=await p.evaluate(([id,card,globes])=>{
   const f=window.flight,g=window.view,r=g.renderer,cam=g.rig.camera
   const w=card?900:globes?860:360,h=card?240:globes?860:360
   r.setPixelRatio(1);r.setSize(w,h,false);cam.aspect=w/h
   g.rig.update(f,1)
   const {b,n}=f.d
   const compact=['cygnus','lich','quasar','gargantua'].includes(id)
   const star=['k16a','k16dwarf','hde'].includes(id)
   if(card==='kepler'){
    cam.fov=34
    cam.rotateY(.368)
    cam.rotateX(.246)
   }else{
    const eye=compact||star?n.clone():f.e.sunDir(id)
    if(!compact&&!star){
     eye.addScaledVector(b.pole,-eye.dot(b.pole)).normalize()
     eye.applyAxisAngle(b.pole,id==='jupiter'?.53:.71).addScaledVector(b.pole,.13).normalize()
    }
    const distance=compact?f.d.r:b.r*3.9
    cam.position.copy(eye).multiplyScalar(distance).sub(f.s.p)
    cam.up.copy(b.pole)
    cam.lookAt(cam.position.clone().addScaledVector(eye,-distance))
    const size=card?(id==='earth'?.75:id==='lich'?16:10):id==='lich'?8:compact?5.45:star?1.19:1.04
    const tan=Math.tan(Math.asin(b.r/distance))*size
    cam.fov=2*Math.atan(tan)*180/Math.PI
    cam.rotateZ(id==='gargantua'?.135:id==='quasar'?.28:id==='cygnus'?-.17:-.27)
    if(card){
     cam.rotateY(Math.atan(.46*cam.aspect*tan))
     if(id==='earth')cam.rotateX(.116)
    }
   }
   cam.updateMatrixWorld();cam.updateProjectionMatrix()
   g.sky.update(f,cam,1,false,1,false)
   r.clear();r.render(g.sky.scene,cam)
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
   const width=canvas.width=card?900:globes?576:144,height=canvas.height=card?240:globes?576:144
   ctx.imageSmoothingQuality='high'
   if(!card){
    ctx.beginPath();ctx.arc(width/2,width/2,width*(compact||star?71:69.15)/144,0,Math.PI*2);ctx.clip()
   }
   ctx.drawImage(r.domElement,0,0,width,height)
   return canvas.toDataURL('image/webp',.94).split(',')[1]
  },[id,card,globes])
  const file=out+'/'+(card?card+'-sky':id)+'.webp'
  await fs.writeFile(file,Buffer.from(data,'base64'))
  console.log(file)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
if(!process.env.STAGE)await fs.cp(out,globes?'public/globes':'public/thumbs',{recursive:true})
