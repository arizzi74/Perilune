// Compare the real WebGL sky at different orbital distances and magnifications.
// Run against a local Vite server (port 5178). Only the view is sampled.
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {studio} from './studio.mjs'

const mobile=!!process.env.MOBILE
const width=Number(process.env.W)||(mobile?390:768)
const height=Number(process.env.H)||(mobile?844:432)
const tag=process.env.TAG||(mobile?'lich-phone':'lich')
const {browser,p,errors}=await studio({width,height,touch:mobile,quality:process.env.Q||'high'})
const cases=[
 [22000],[130000],[175000],[250000],[500000],[1000000],[9500000],
 [1000000,'target'],[9500000,'target'],[9500000,'chase',3.35],[9500000,'chase',.49],
 [22000,'target',.08],...[.08,2,4,8,16,24,32,48,64,80,96].map(z=>[9500000,'target',z]),
 ['draugr','target'],['poltergeist','target'],['phobetor','target'],
 ['phobetor','target',96],[9500000,'cockpit'],[9500000,'orbit']
]
const failures=[]
try{
 // Avoid launching a trajectory worker for every frame in the zoom sweep.
 await p.evaluate(()=>{window.flight.course=undefined})
 for(const [where,mode='chase',zoom=1] of cases){
  const key=[where,mode,zoom].join('-')
  const result=await p.evaluate(([where,mode,zoom])=>{
   const {flight:f,view:g}=window
   f.reset(typeof where==='string'?where:'lich')
   if(typeof where==='number'&&where!==22000){
    f.navigate('orbit','lich',where)
    for(let i=0;i<50&&f.jump;i++)f.advance(.1)
    if(f.jump||f.s.destroyed||Math.abs(f.d.alt/1000-where)>2)throw Error('Incorrect orbit at '+where)
   }
   f.select('lich')
   g.rig.update(f,1)
   g.rig.change(mode)
   g.rig.update(f,1)
   if(zoom!==1)g.rig.zoomBy(zoom)
   g.draw(f,1)
   return {fov:g.rig.camera.fov,png:g.canvas.toDataURL('image/png').split(',')[1]}
  },[where,mode,zoom])
  const file='checks/'+tag+'-'+key+'.png'
  const img=Buffer.from(result.png,'base64')
  await sharp(img).toFile(file)
  const {data,info}=await sharp(img).removeAlpha().raw().toBuffer({resolveWithObject:true})
  const n=info.width*info.height
  let white=0,dark=0,light=0,peak=0,mean=0,center=0
  for(let i=0,index=0;i<data.length;i+=3,index++){
   const r=data[i],g=data[i+1],b=data[i+2]
   const value=(r*2+g*7+b)/10
   if(Math.min(r,g,b)>220)white++
   if(value<65)dark++
   if(value>155)light++
   peak=Math.max(peak,value)
   mean+=value
   if(Math.abs(index%info.width-info.width/2)<4&&Math.abs(Math.floor(index/info.width)-info.height/2)<4)center=Math.max(center,value)
  }
  const metrics={fov:+result.fov.toFixed(5),white:+(100*white/n).toFixed(2),bright:+(100*light/n).toFixed(2),
   dark:+(100*dark/n).toFixed(2),mean:Math.round(mean/n),peak:Math.round(peak),center:Math.round(center)}
  console.log(key,JSON.stringify(metrics))
  // The maximum close-up is intentionally filled by the stellar surface.
  const resolved=where===22000&&mode==='target'&&zoom===.08
  if(resolved?white/n>.45:(white/n>.1||dark/n<.45||light/n>.25))failures.push(key+' washed out')
  if(mode==='target'&&center<90)failures.push(key+' missing source')
  if(mode==='chase'&&peak<165)failures.push(key+' missing pulsar')
 }
 assert.deepEqual(errors,[])
 assert.deepEqual(failures,[])
 console.log('PASS Lich views',width,height)
}finally{await browser.close()}
