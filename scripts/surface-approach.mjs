// Mobile flight QA via the normal PL-01 guidance, airlock and launch controls.
// Start the local Vite app on 5178, then run node scripts/surface-approach.mjs --help.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'
import {studio} from './studio.mjs'

// The studio also reads fallback assets relative to the project root.
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const defaults=['moon','earth_0.41','mars_0.61','titan_0.5','io','earth_0.2','earth']
const regular='d26000,d6900,d6450,d2150,d940,d875,d77,d71,d0,open,step,u4,u83,u925,u7250,u23500'
const full='d26000,d18020,d17500,d11000,d8000,d6900,d6450,d4250,d2150,d940,d875,d550,d172,d77,d71,d50,d12,d3,d0,open,step,u4,u26,u70,u83,u175,u480,u925,u3600,u7250,u15000,u23500'
const args=process.argv.slice(2)
if(args.includes('--help')){
 console.log([
  'node scripts/surface-approach.mjs [--full] [--report] [world[_orbitFraction] ...]',
  'Defaults to '+defaults.join(' ')+'. The fraction coasts from the initial orbit before landing.',
  'Use --full for 32 moments per flight or set STAGES=d940,d875,d0,open,step,u4 for a shorter replay.',
  'Stages beginning with d or u mark metres above terrain on descent or ascent. Airlock and launch include touchdown.',
  'Set TEST_ENGINE=webkit or use the default Chromium. Set DESKTOP=1 for a mouse and keyboard viewport.',
  'WIDTH, HEIGHT, QUALITY and STUDIO_URL override the local phone or desktop settings.',
  'Frames, telemetry and contact sheets go to checks/surface/transit/KEY. Use --report to check existing captures.',
  'Example  TEST_ENGINE=webkit KEY=day node scripts/surface-approach.mjs earth_0.41 mars_0.61'
 ].join('\n'))
 process.exit(0)
}
const selected=args.filter(a=>a!=='--full'&&a!=='--report')
const flights=selected.length?[...new Set(selected)]:defaults
for(const key of flights)assert.match(key,/^(moon|earth|mars|titan|io)(?:_(?:0(?:[.]\d+)?|1(?:[.]0+)?))?$/,'Expected a world with optional orbital fraction, got '+key)
const reportOnly=args.includes('--report')
const touch=process.env.DESKTOP!=='1'&&process.env.TOUCH!=='0'
const width=Number(process.env.WIDTH||(touch?310:1120))
const height=Number(process.env.HEIGHT||(touch?670:700))
const quality=process.env.QUALITY||'low'
assert.ok(Number.isInteger(width)&&width>0&&Number.isInteger(height)&&height>0,'Invalid viewport')
assert.ok(['low','high','auto'].includes(quality),'Unsupported QUALITY')
const tag=process.env.KEY||((process.env.TEST_ENGINE||'chromium')+(touch?'-phone':'-desktop'))
assert.match(tag,/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/,'Use a directory name for KEY')
const root=join('checks','surface','transit',tag)
const stageOrder=s=>s==='open'?1:s==='step'?2:s.startsWith('u')?3+Number(s.slice(1)):-Number(s.slice(1))
const validStage=/^(open|step|d\d+|u[1-9]\d*)$/
const stages=new Set((process.env.STAGES||(args.includes('--full')?full:regular)).split(',').map(s=>s.trim()))
for(const s of stages)assert.match(s,validStage,'Invalid flight stage '+s)
const ascent=[...stages].some(s=>s.startsWith('u'))
if(ascent&&stages.has('open'))stages.add('step')
if(stages.has('step'))stages.add('open')
if(ascent||stages.has('open'))stages.add('d0')
const labels=[...stages].sort((a,b)=>stageOrder(a)-stageOrder(b))

// Runs inside the app. Integrate every physics step even when drawing only
// selected frames. The forecast worker and network tile stream stay idle.
async function installReplay(){
 const {view,flight:f,controls}=window
 const g=view.ground,ev=controls.eva,rig=view.rig
 view.tilesAllowed=false
 f.course=undefined
 if(!g.requested)g.preload()
 await Promise.all([view.maps.prepareClouds(),view.maps.resolveBasins()])
 let ctx
 const quiet=dt=>{
  rig.update(f,dt)
  g.update(f,view.maps.tileFiltering)
  view.sky.weather.update(f,view.sky.weatherRate)
  view.plume.update(f)
  g.clearCamera(rig.camera)
 }
 window.planApproach=key=>{
  const [id,phase='0']=key.split('_')
  if(ev.active)ev.close()
  f.reset(id,'pl01')
  f.paused=false
  view.maps.focus(id,view.quality)
  const orbit=2*Math.PI*Math.sqrt(f.d.r**3/f.d.b.mu)*Number(phase)
  if(orbit){
   f.setRate(1000)
   for(let i=0;i<200&&f.time<orbit;i++)f.advance(Math.min(.25,(orbit-f.time)/1000))
   f.setTimeAuto()
  }
  quiet(.05)
  f.navigate('land',id)
  if(!f.ap)throw Error('Landing refused at '+id)
  ctx={id,leg:'down',n:0,manual:false}
 }
 const snapshot=(label,dt,door=false)=>{
  const {height,alt,ground,water,vr,horizontal,n}=f.d
  view.draw(f,dt,door?ev:undefined)
  const gl=view.renderer.getContext()
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL failure at '+ctx.id+' '+label)
  const cam=rig.camera,inverse=g.group.quaternion.clone().invert()
  const c=cam.position.clone().sub(g.group.position).applyQuaternion(inverse)
  const centre=g.group.position.clone().negate().applyQuaternion(inverse)
  const visible=g.group.visible
  const num=x=>Math.round(x*100)/100
  const vec=a=>a.toArray().map(num)
  const forward=cam.getWorldDirection(cam.position.clone())
  const out={name:label,t:num(f.clock),step:ctx.n,id:f.d.id,h:num(height),a:num(alt),terrain:num(ground),water,
   v:num(vr),horizontal:num(horizontal),sun:num(f.e.sunDir(f.d.id).dot(n)),chute:f.s.chuteStage,
   visible,level:visible?g.level:null,fade:visible?num(g.uniform.fade.value):0,
   doors:door?[ev.mode,ev.lock.outer]:undefined,lights:num(view.sky.visibility),
   angle:num(Math.asin(Math.max(-1,Math.min(1,forward.dot(n))))*180/Math.PI),
   camera:vec(cam.position),offset:visible?vec(centre):undefined,
   eyes:visible?num(c.y-g.surfaceHeight(c.x,c.z)):null,
   pad:visible?num(centre.y-g.surfaceHeight(centre.x,centre.z)-f.d.contact):null,
   land:visible?g.sites.map(s=>s.id):[],storm:g.weatherLabel,opacity:num(g.landscape.lights.grFade.value)}
  return [view.canvas.toDataURL(),out]
 }
 const eva=seconds=>{
  const draw=view.draw
  try{
   view.draw=()=>{}
   for(let i=0;i<Math.round(30*seconds);i++){ev.frame(1/30);g.update(f)}
  }finally{view.draw=draw}
 }
 window.approachFrame=label=>{
  if(label==='open'){
   for(let i=0;i<70;i++){f.advance(.05);quiet(.05)}
   ev.open(true)
   if(!ev.active)throw Error('Airlock was blocked at '+ctx.id)
   ev.command('use')
   eva(4.4)
   if(!ev.lock.open)throw Error('Airlock stayed shut at '+ctx.id)
   return snapshot(label,.04,true)
  }
  if(label==='step'){
   ev.command('use')
   eva(.37)
   if(!ev.surface)throw Error('Surface EVA failed at '+ctx.id)
   return snapshot(label,.04,true)
  }
  const down=label[0]==='d',target=Number(label.slice(1))
  if(!down&&ctx.leg!=='up'){
   if(ev.active)ev.command('recover')
   f.paused=false
   ctx.leg='up'
   // Earth recovery ends the automatic flight. Use manual thrust for
   // the short Earth launch check without changing the contact model.
   if(ctx.id==='earth'){
    f.s.control='hold'
    f.s.throttle=.92
    f.setRate(1)
    ctx.manual=true
   }else{
    f.setTimeAuto()
    f.navigate('launch',ctx.id)
    if(!f.ap)throw Error('Launch refused at '+ctx.id+' '+f.events[0]?.text)
   }
  }
  for(let j=0;j<80000;j++){
   const dt=f.d.height>26000?.25:.05
   ++ctx.n
   f.advance(dt)
   if(f.s.destroyed)throw Error(ctx.id+' destroyed '+f.s.destroyed)
   if(f.d.height>54&&ctx.manual)f.s.gearDown=false
   const h=f.d.height
   const met=down?(target===0?f.s.onGround:h<=target):h>=target
   if(met)return snapshot(label,dt)
   if(!f.ap&&!ctx.manual)throw Error(ctx.leg+' incomplete '+ctx.id+' '+h+' '+f.events[0]?.text)
   quiet(dt)
  }
  throw Error('Timed out at '+ctx.id+' '+label+' height '+f.d.height)
 }
}

function verify(key,state){
 const {name,h,visible,eyes,pad,water}=state
 const mark=key+' '+name
 assert.match(name,validStage)
 assert.equal(state.id,key.split('_')[0],mark)
 assert.ok(Number.isFinite(h)&&state.camera.every(Number.isFinite),mark+' invalid position')
 if(visible)assert.ok(eyes>0,mark+' camera below terrain')
 if(name==='d0'||state.doors){
  assert.ok(visible&&Math.abs(h)<.02,mark+' touchdown missing')
  if(!water)assert.ok(Math.abs(pad)<.05,mark+' dry contact mismatch')
 }
 if(name==='open')assert.deepEqual(state.doors,['airlock',1],mark)
 if(name==='step'){
  assert.deepEqual(state.doors,['surface',1],mark)
  assert.ok(water?eyes>.8&&eyes<1.6:Math.abs(eyes-1.67)<.02,mark+' suit clearance')
 }
 if(name.startsWith('u'))assert.ok(state.v>0&&h>=Number(name.slice(1))-.01,mark+' ascent incomplete')
}

// Small previews retain their source aspect ratio. The full PNG and data
// remain available to distinguish a genuine seam from a camera manoeuvre.
async function makeSheet(dir,records){
 const {width:w,height:h}=await sharp(join(dir,records[0].name+'.png')).metadata()
 const size=Math.min(1,312/Math.max(w,h))
 const width=Math.round(w*size),height=Math.round(h*size)
 const columns=Math.min(records.length,w<h?8:4)
 const frames=[]
 for(const [i,state] of records.entries()){
  const label=state.name+'   '+state.h+' m'
  const caption=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="23"><text x="5" y="15" font-family="DejaVu Sans" font-size="11" fill="#dbe9ff">'+label+'</text></svg>')
  const left=(width+3)*(i%columns),top=(height+26)*Math.floor(i/columns)
  const input=await sharp(join(dir,state.name+'.png')).resize(width,height).png().toBuffer()
  frames.push({input,top,left},{input:caption,top:top+height,left})
 }
 await sharp({create:{width:(width+3)*columns,height:(height+26)*Math.ceil(records.length/columns),
  channels:3,background:'#131b25'}}).composite(frames).png().toFile(join(dir,'sheet.png'))
}

async function capture(run,key,dir){
 const {p,errors}=run
 await p.evaluate(key=>window.planApproach(key),key)
 await p.waitForFunction(id=>window.view.maps.high.has(id)&&['lunar','stone'].every(
  name=>window.view.ground.uniform[name].value.image?.width>1),key.split('_')[0])
 const records=[]
 let previous
 for(const label of labels){
  const [url,state]=await p.evaluate(label=>window.approachFrame(label),label)
  const image=Buffer.from(url.split(',')[1],'base64')
  writeFileSync(join(dir,label+'.png'),image)
  const data=await sharp(image).resize(144,144,{fit:'fill'}).removeAlpha().raw().toBuffer()
  let delta=0,light=0
  for(let i=0;i<data.length;i++){light+=data[i];delta+=Math.abs(data[i]-(previous?.[i]??data[i]))}
  state.mean=Math.round(light/data.length)
  state.mae=Math.round(delta/data.length)
  previous=data
  records.push(state)
  writeFileSync(join(dir,'data.json'),JSON.stringify(records,null,1))
  console.log(key,label,state.h,state.visible?state.level:'off',state.fade,state.angle,state.eyes,state.mean,state.mae)
  assert.deepEqual(errors,[])
  verify(key,state)
 }
 return records
}

process.env.SILENT='1'
const run=reportOnly?undefined:await studio({width,height,touch,quality})
try{
 if(run)await run.p.evaluate(installReplay)
 const report=[]
 for(const key of flights){
  const dir=join(root,key)
  mkdirSync(dir,{recursive:true})
  const states=run?await capture(run,key,dir):JSON.parse(readFileSync(join(dir,'data.json'),'utf8'))
  assert.ok(states.length,key+' missing captures')
  for(const state of states)verify(key,state)
  await makeSheet(dir,states)
  const landed=states.find(s=>s.name==='d0')
  report.push({key,frames:states.length,water:landed?.water,contact:landed?.pad,
   suitHeight:states.find(s=>s.name==='step')?.eyes,lastAltitude:states.at(-1).h})
 }
 writeFileSync(join(root,'summary.json'),JSON.stringify(report,null,2))
 console.table(report)
 console.log('Saved',root)
}finally{await run?.browser.close()}
