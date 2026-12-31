// Check every interactive element on a range of compact phone and tablet
// screens. Repeated visits also exercise WebGL resource disposal.
import assert from 'node:assert/strict'
import {studio} from './studio.mjs'

const {browser,p,shot,errors}=await studio({width:568,height:320,touch:true,quality:'low'})
const layouts=[[568,320],[320,568],[375,667],[390,844],[414,896],[460,320],[551,360],
 [600,350],[740,390],[844,390],[932,430],[768,1024],[1024,768],[1280,720]]
async function enter(){
 await p.evaluate(()=>{
  const {flight:f,view:v,controls:c,hud:h}=window
  f.reset('gargantua')
  v.rig.update(f,1)
  if(h.clean)h.toggle()
  f.enterHorizon('gargantua')
  for(let i=0;i<100&&f.jump;i++)f.advance(.1)
  f.skipToTesseract()
  f.paused=true;f.tesseract.seek(185)
  v.draw(f,1)
  c.action('change-camera')
  h.update(true)
 })
 await p.waitForFunction(()=>view.ending?.uniforms?.ready?.value===1)
}
try{
 await p.addStyleTag({content:'#toast{display:none!important}'})
 await enter()
 const [basic,full,active]=await p.evaluate(()=>{
  const g=view.ending.gallery
  return [g.userData.basicCount,g.getAttribute('aStart').count,g.instanceCount]
 })
 assert.equal(basic,active)
 assert.ok(basic>1000&&basic<full/2)
 console.log('Gallery beams in Performance and High',basic,full)
 const issues=[]
 for(const [width,height] of layouts){
  await p.setViewportSize({width,height})
  const result=await p.evaluate(()=>{
   view.resize()
   hud.update(true)
   const problems=[]
   const deck=document.querySelector('#fall-deck').getBoundingClientRect()
   for(const b of document.querySelectorAll('#fall-deck button,#echo-range,#fall-heading')){
    if(!b.offsetWidth)continue
    const box=b.getBoundingClientRect(),name=b.id||b.textContent.trim()
    if(box.y<0||box.x<0||box.right>innerWidth||box.bottom>innerHeight)problems.push('screen '+name)
    if(b.id==='fall-heading')continue
    if(!b.contains(document.elementFromPoint(box.x+box.width*.5,box.y+box.height*.5)))problems.push('hit '+name)
    if(box.left<deck.left||box.right>deck.right)problems.push('deck '+name)
    if(b.scrollWidth>b.clientWidth+1&&b.id!=='echo-range')problems.push('text '+name)
   }
   if(!document.querySelector('#fall-camera span').offsetWidth)problems.push('missing label')
   return problems
  })
  if(result.length)issues.push([width,result])
  if([568,320,844,768,460].includes(width)){
   await p.evaluate(()=>view.draw(flight,1))
   await shot('tiny-tesseract-'+width)
  }
  console.log(width,height,result.join('|')||'ok')
 }
 assert.deepEqual(issues,[])
 await p.setViewportSize({width:568,height:320})
 const visits=[]
 for(let i=0;i<4;i++){
  if(i)await enter()
  const visit=await p.evaluate(()=>{
   view.resize()
   view.draw(flight,1)
   const {info}=view.renderer
   const inside={...info.memory,programs:info.programs.length}
   flight.reset('gargantua')
   view.draw(flight,1)
   if(view.ending)throw Error('Ending still attached')
   return {inside,outside:{...info.memory,programs:info.programs.length}}
  })
  visits.push(visit)
 }
 console.log('Resources by visit',JSON.stringify(visits))
 // Let the first flight initialize any lazy textures and shadow maps.
 const before=visits[1].outside,after=visits[3].outside
 assert.ok(visits[3].inside.geometries>after.geometries)
 assert.ok(after.geometries<=before.geometries&&after.programs<=before.programs&&after.textures<=before.textures+1)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
