import assert from 'node:assert/strict'
import {studio} from './studio.mjs'

// Run against the local Vite server so we can compare the actual WebGL
// transforms with flight telemetry. Steering goes through the player inputs.
const touch=process.env.MOBILE==='1'
const width=Number(process.env.W||(touch?390:1120)),height=Number(process.env.H||(touch?844:700))
const {browser,p,context,errors,shot}=await studio({width,height,touch,quality:process.env.Q||'auto'})
const tag=process.env.TAG||'recovery-'+(touch?'phone':'desktop')
const cdp=touch&&browser.browserType().name()==='chromium'?await context.newCDPSession(p):null
const steer=async(on)=>{
 if(!touch)return on?p.keyboard.down('s'):p.keyboard.up('s')
 const {x,y,width,height}=await p.locator('#stick').boundingBox()
 const pt={id:1,x:x+.5*width,y:y+.5*height}
 if(!cdp){
  if(!on)return p.mouse.up()
  await p.mouse.move(pt.x,pt.y)
  await p.mouse.down()
  return p.mouse.move(pt.x,pt.y+height*.42)
 }
 if(on){
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]})
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...pt,y:pt.y+height*.42}]})
 }else await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
}
async function check(name,frames=0){
 const data=await p.evaluate(frames=>{
  const {flight:f,view:g,hud:h,controls:c}=window
  let maxError=0
  function measure(){
   const group=g.ship.recovery.group
   const fabric=group.children.find(o=>o.visible)?.children[0]
   if(!group.visible||!fabric)throw Error('Missing canopy')
   const q=f.s.q.clone()
   fabric.getWorldQuaternion(q)
   const wind=f.d.flow.clone().negate()
   const canopy=f.d.n.clone().set(0,0,-1).applyQuaternion(q)
   const angle=canopy.angleTo(wind)*180/Math.PI
   maxError=Math.max(maxError,angle)
   return f.s.forward.angleTo(wind)*180/Math.PI
  }
  for(let i=0;i<frames;i++){
   c.frame(1/60)
   g.ship.update(f,g.rig.first)
   measure()
  }
  g.draw(f,1)
  h.update(true)
  document.querySelector('#toast').hidden=true
  const panel=document.querySelector('#approach')
  if(innerWidth<450&&g.rig.mode==='chase'&&!panel.hidden){
   const edge=panel.getBoundingClientRect().right
   for(const z of [-10.2,0,7.5]){
    const tip=f.d.n.clone().set(0,0,z).applyQuaternion(f.s.q).project(g.rig.camera)
    if((tip.x+1)*innerWidth/2<edge)throw Error('Hull obscured by descent instruments')
   }
   if([...panel.querySelectorAll('.read')].some(row=>row.scrollWidth>row.clientWidth+1))throw Error('Telemetry overflow')
  }
  return {angle:measure(),maxError,camera:g.rig.mode,body:g.ship.hull.visible,
    stage:f.s.chuteStage,ap:f.ap,height:f.d.height}
 },frames)
 console.log(name,data)
 assert.ok(data.maxError<.00001)
 assert.equal(data.body,data.camera!=='cockpit')
 await shot(tag+'-'+name)
 return data
}
async function checkFrontier(){
 for(const id of ['miller','mann','edmunds']){
  await p.evaluate(async id=>{
   const {flight:f,view:g,hud:h}=window
   if(h.clean)h.toggle()
   f.reset(id)
   f.navigate('land',id)
   for(let i=0;i<10000&&f.ap&&f.d.alt>f.d.b.atmos-500;i++)f.advance(.05)
   g.rig.update(f,1)
   g.maps.focus(f.d.id,g.quality)
   g.ground.update(f)
   await g.maps.prepareClouds()
   g.draw(f,1)
   h.update(true)
   document.querySelector('#toast').hidden=true
   const panel=document.querySelector('#approach')
   if(panel.hidden||!f.s.shieldOpen)throw Error('Missing heat shield or atmospheric data')
   if(innerWidth<450&&innerHeight>innerWidth){
    const edge=panel.getBoundingClientRect().right
    const tip=f.d.n.clone().set(0,0,-10.2).applyQuaternion(f.s.q).project(g.rig.camera)
    if((tip.x+1)*innerWidth/2<edge+4)throw Error('Heat shield entry obscured by air data')
   }
  },id)
  await shot(tag+'-'+id+'-entry')
  await p.evaluate(()=>{
   const {flight:f,view:g}=window
   for(let i=0;i<10000&&f.ap&&f.s.chute<.025;i++)f.advance(.05)
   g.rig.update(f,1)
  })
  assert.equal((await check(id+'-drogues')).stage,1)
  await p.evaluate(()=>{
   const {flight:f,view:g}=window
   for(let i=0;i<5000&&f.ap&&f.d.height>1510;i++)f.advance(.075)
   g.rig.update(f,1)
  })
  assert.equal((await check(id+'-mains')).stage,2)
  await steer(true)
  const turn=await check(id+'-pitch',216)
  await steer(false)
  assert.ok(!turn.ap&&turn.angle>80)
 }
}
async function checkEarthAndGiants(){
 await p.evaluate(async()=>{
  const {flight:f,view:g,hud:h}=window
  if(h.clean)h.toggle()
  f.reset('earth-entry')
  for(let i=0;i<8000&&f.ap&&f.s.chute<.025;i++)f.advance(.05)
  g.rig.update(f,1)
  g.maps.focus(f.d.id,g.quality)
  g.ground.update(f);g.sky.tiles.update(f,true)
  await g.maps.prepareClouds()
 })
 assert.equal((await check('drogues')).stage,1)
 await p.evaluate(()=>{
  const {flight:f,view:g}=window
  for(let i=0;i<5000&&f.ap&&f.d.height>1510;i++)f.advance(.075)
  g.rig.update(f,1)
 })
 assert.equal((await check('mains')).stage,2)
 await p.keyboard.press('c')
 assert.equal((await check('cockpit')).camera,'cockpit')
 await p.keyboard.press('c')
 await p.keyboard.press('c')
 await p.keyboard.press('c')
 await steer(true)
 const turn=await check('pitch',216)
 assert.ok(!turn.ap&&turn.angle>95&&turn.angle<105)
 assert.ok((await check('inverted',153)).angle>170)
 await steer(false)
 await p.keyboard.press('y')
 assert.ok(await p.evaluate(()=>{
  const {flight:f,view:g}=window
  g.draw(f,1)
  return f.s.chutesSpent&&!g.ship.recovery.group.visible
 }))
 if(!touch){
  for(const world of ['jupiter','kepler16b']){
   await p.evaluate(id=>{
    const {flight:f,view:g}=window
    f.reset(id==='jupiter'?'jupiter-entry':id)
    if(id==='kepler16b')f.navigate('entry',id)
    for(let i=0;i<9000&&f.ap&&f.s.chute<.74;i++){
     f.advance(.067)
     if(f.s.chuteStage)g.rig.update(f,.067)
    }
    g.rig.update(f,1)
    g.maps.focus(f.d.id,g.quality)
   },world)
   await p.keyboard.down('a')
   await p.keyboard.down('q')
   const turn=await check(world,225)
   await p.keyboard.up('a')
   await p.keyboard.up('q')
   assert.ok(!turn.ap&&turn.angle>45&&turn.stage===2)
   if(world==='kepler16b'){
    const pan=await p.evaluate(()=>{
     const {flight:f,view:g}=window
     const q=g.rig.camera.quaternion.clone()
     const speed=f.d.horizontal
     for(let i=0;i<3000&&f.d.horizontal>35;i++){
      f.advance(1/30)
      g.rig.update(f,1/30)
     }
     return {from:speed,to:f.d.horizontal,degrees:q.angleTo(g.rig.camera.quaternion)*180/Math.PI}
    })
    console.log('Chase camera',pan)
    assert.ok(pan.from>80&&pan.to<80&&pan.degrees<1)
   }
  }
 }
}
try{
 if(process.env.FRONTIER)await checkFrontier()
 else await checkEarthAndGiants()
 assert.deepEqual(errors,[])
 console.log('PASS',tag)
}finally{await browser.close()}
