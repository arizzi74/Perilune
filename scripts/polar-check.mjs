import {pilot} from './browser.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import sharp from 'sharp'

const mobile=process.env.MOBILE==='1',posters=process.argv.includes('--cards')
const quality=mobile?'low':'high',engine=process.env.TEST_ENGINE||'chromium'
const {p,errors,browser,base,shot}=await pilot({width:mobile?390:1312,height:mobile?844:800,touch:mobile,local:true,quality})
const dir='polar/'+engine+(mobile?'-mobile':'-desktop')
mkdirSync('checks/'+dir,{recursive:true})
const worlds=['jupiter','saturn','uranus','neptune']
const act=key=>p.locator('[data-action="'+key+'"]').filter({visible:true}).first()[mobile?'tap':'click']({timeout:26000})
const image=async key=>{
 const {png,gl,mode}=await p.evaluate(()=>{
  view.draw(flight,.017)
  hud.update(true)
  return {png:document.querySelector('#space').toDataURL(),gl:view.renderer.getContext().getError(),mode:view.rig.weatherId}
 })
 assert.equal(gl,0)
 const data=Buffer.from(png.split(',')[1],'base64')
 const output='checks/'+dir+'/'+key+'.png'
 writeFileSync(output,data)
 if(posters&&worlds.includes(key)){
  assert.equal(mode,key)
  mkdirSync('public/explore/lights',{recursive:true})
  await sharp(data).resize(800,500,{fit:'cover'}).webp({quality:90}).toFile('public/explore/lights/'+key+'.webp')
 }
 const stats=await sharp(data).stats()
 assert.ok(stats.channels.every((v,i)=>i===3||v.max>84),key+' did not render')
 return data
}
const delta=async(a,b)=>{
 const read=f=>sharp(f).resize(348,216).removeAlpha().raw().toBuffer()
 const [x,y]=await Promise.all([read(a),read(b)])
 let d=0
 for(let i=0;i<x.length;i++)d+=Math.abs(x[i]-y[i])
 return d/x.length
}
try{
 await p.addInitScript(()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)})
 await p.goto(base+'?aurora=jupiter')
 await p.locator('#boot').waitFor({state:'detached',timeout:120000})
 await p.evaluate(async()=>{
  window.renderSky=()=>{view.draw(flight,.022);hud.update(true)}
  window.renderSky()
  await document.fonts.ready
 })
 const ship=await p.evaluate(()=>[flight.startCount,flight.time,flight.s.u.toArray(),flight.s.p.toArray(),flight.s.fuel])
 for(const id of worlds){
  if(id!==worlds[0])await p.evaluate(id=>{controls.action('giant-aurora/'+id);window.renderSky()},id)
  assert.equal(await p.locator('#weather-name').textContent(),id[0].toUpperCase()+id.slice(1))
  assert.equal(await p.locator('#weather-mode').textContent(),(id==='neptune'?'IR':'UV')+' · false color')
  assert.equal(await p.locator('#polar-pick').isVisible(),id==='jupiter')
  if(id==='jupiter')await p.waitForFunction(([id,w])=>view.maps.values[id].value.image.width>=w,[id,mobile?2048:4096],{timeout:65000})
  const north=await image(id)
  if(posters)continue
  await shot(dir+'/'+id+'-ui')
  if(id==='jupiter'){
   for(const name of ['Io','Europa','Ganymede','Callisto']){
    await act('polar-pick')
    await p.evaluate(()=>window.renderSky())
    const t=await p.evaluate(()=>{
     const p=document.getElementById('polar-spot')
     const r=p.getBoundingClientRect()
     return {name:p.innerText,on:!p.hidden,x:(r.left+r.right)/2,y:(r.top+r.bottom)/2,w:innerWidth,h:innerHeight}
    })
    assert.ok(t.on&&t.name===name,JSON.stringify(t))
    const {data,info}=await sharp(north).removeAlpha().raw().toBuffer({resolveWithObject:true})
    const px=Math.floor(t.x*info.width/t.w),py=Math.floor(t.y*info.height/t.h)
    let top=0
    for(let i=px-3;i<=px+3;i++)for(let j=py-3;j<=py+3;j++)top=Math.max(top,data[(j*info.width+i)*3+2])
    assert.ok(top>71,name+' marker should cover the blue emission '+top)
    console.log(name,px,py,top)
    if(name==='Io')await shot(dir+'/footprint')
   }
   await act('polar-pick')
  }
  await p.evaluate(()=>{view.sky.weather.value+=4270})
  const after=await image(id+'-later')
  const moved=await delta(north,after)
  assert.ok(moved>.13,id+' time-lapse is static ('+moved+')')
  const still=await image(id+'-repeat')
  assert.equal(await delta(after,still),0,id+' changed despite fixed weather and flight clocks')
  await act('polar-side')
  const south=await image(id+'-south')
  assert.ok(await delta(after,south)>.35)
  await act('polar-band')
  const day=await image(id+'-day')
  assert.ok(await delta(south,day)>1)
  assert.equal(await p.locator('#weather-mode').textContent(),'Daylight view')
  assert.equal(await p.locator('#polar-side').isVisible(),false)
  await act('polar-band')
  const again=await image(id+'-revisit')
  assert.ok(await delta(north,again)<4.5)
  console.log(id,'mean change',moved.toFixed(2))
 }
 if(!posters){
  assert.deepEqual(await p.evaluate(()=>[flight.startCount,flight.time,flight.s.u.toArray(),flight.s.p.toArray(),flight.s.fuel]),ship)
  await p.evaluate(()=>{controls.action('giant-aurora/jupiter');view.rig.polar.selection=2;view.rig.polar.south=true;window.renderSky()})
  for(const [w,h] of [[320,568],[348,650],[360,780],[390,844],[430,926],[550,320],[568,320],[680,386],[768,1024],[844,390],[916,506],[1040,712],[1280,790]]){
   await p.setViewportSize({width:w,height:h})
   const fail=await p.evaluate(()=>{
    const elements=[...document.querySelectorAll('#weather-strip button')].filter(e=>e.offsetWidth>0)
    return elements.filter(el=>{
     const b=el.getBoundingClientRect(),x=b.x+.5*b.width,y=b.y+.5*b.height
     return b.left<0||b.right>innerWidth+.01||b.top<0||b.bottom>innerHeight+.01||!el.contains(document.elementFromPoint(x,y))||el.scrollWidth>el.clientWidth+2
    }).map(el=>el.id||el.dataset.action)
   })
   assert.deepEqual(fail,[],w+' '+fail)
   if([320,568,844].includes(w))await shot(dir+'/layout-'+w)
  }
  await act('view/chase')
  await p.evaluate(()=>hud.update(true))
  assert.equal(await p.locator('#weather-strip').isVisible(),false)
  assert.equal(await p.locator('#polar-spot').isVisible(),false)
 }
 assert.deepEqual(errors,[])
 console.log(posters?'Four cards created':'PASS four UV/IR cameras, moving footprints, time-lapse, phone and desktop controls')
}finally{await browser.close()}
