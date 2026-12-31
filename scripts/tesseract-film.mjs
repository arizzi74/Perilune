// Capture the original visual sequence in WebGL, without a HUD or audio.
// Use "pilot" for contact frames. FIRST_FRAME resumes a stopped capture.
import {studio} from './studio.mjs'
import {encodeCapture} from './encode-capture.mjs'
import {mkdir,stat,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const width=960,height=540,fps=20,total=18*fps
const folder='checks/tesseract-film',video='checks/tesseract.mp4'
const pilot=process.argv.includes('pilot'),first=Number(process.env.FIRST_FRAME||0)
assert.ok(Number.isInteger(first)&&first>=0&&first<=total)
const samples=new Set([0,40,60,78,101,132,151,166,178,188,198,211,228,243,259,280,292,303,310,320,341,359])
const pathFor=i=>folder+'/'+(pilot?'pilot-':'')+String(i).padStart(4,'0')+'.png'
await mkdir(folder,{recursive:true})
if(!pilot)for(let i=0;i<first;i++)assert.ok((await stat(pathFor(i))).size>10000)

if(first<total){
 const {browser,p,errors}=await studio({width,height,quality:process.env.Q||'high'})
 try{
  await p.evaluate(({width,height,fps})=>{
   const {flight:f,view:g,controls:c}=window
   f.reset('gargantua')
   g.rig.update(f,1)
   f.enterHorizon('gargantua')
   for(let i=0;i<100&&f.jump;i++)f.advance(.1)
   if(!f.falling)throw Error('No plunge')
   g.rig.update(f,1)
   const age=()=>f.falling.age+(f.tesseract?.age||0)
   // Movie time, simulation playback time and its local rate. Slow down
   // gradually into the luminous part of the fall and the interior view.
   const knots=[[0,14,6],[3,32,5.1],[6,44,3.3],[8.5,50.7,1.9],
    [10,53.35,1.58],[12.75,57.4,1.3],[14,58.8,1],[18,62.8,1]]
   function playback(t){
    const j=knots.findIndex(k=>k[0]>t)
    const [a,y,m]=knots[j-1],[b,z,n]=knots[j]
    const x=(t-a)/(b-a)
    return y+(z-y)*x*x*(3-2*x)+(b-a)*x*(1-x)*(m*(1-x)-n*x)
   }
   window.renderPlunge=(index,capture)=>{
    const goal=playback(index/fps)
    for(let i=0;age()+1e-8<goal&&i<99;i++)c.frame(Math.min(.25,goal-age()))
    if(Math.abs(age()-goal)>.0001)throw Error('Clock stalled')
    if(index===fps*14)c.action('change-camera')
    if(!capture){g.rig.update(f,1/fps);return}
    const start=performance.now()
    g.draw(f,1/fps)
    if(g.canvas.width!==width||g.canvas.height!==height)throw Error('Unexpected image size')
    const data=g.canvas.toDataURL('image/png').split(',')[1]
    return {data,ms:Math.round(performance.now()-start),age:age().toFixed(2),phase:f.phase}
   }
  },{width,height,fps})
  const begin=Date.now()
  let rendered=0
  for(let i=0;i<total;i++){
   const capture=pilot?samples.has(i):i>=first
   const frame=await p.evaluate(([i,capture])=>window.renderPlunge(i,capture),[i,capture])
   assert.deepEqual(errors,[])
   if(!capture)continue
   const bytes=Buffer.from(frame.data,'base64')
   assert.ok(bytes.length>10000)
   await writeFile(pathFor(i),bytes)
   rendered++
   if(pilot||i%10===0||i===total-1){
    const sec=(Date.now()-begin)/1000
    const eta=Math.round((total-i-1)*sec/rendered)
    console.log(i,frame.phase,frame.age+' s',frame.ms+' ms/frame',Math.round(sec)+' s elapsed',pilot?'':eta+' s remaining')
   }
  }
  assert.ok(await p.evaluate(()=>flight.tesseract?.travel===1&&view.ending?.uniforms?.ready?.value===1))
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
if(!pilot)await encodeCapture({width,height,folder,total,fps,video})
