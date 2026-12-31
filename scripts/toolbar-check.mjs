// Exercise the flight toolbar at its real CSS breakpoints with every
// instrument width. The test only loads the HUD, so no renderer is needed.
import {pilot} from './browser.mjs'
import {strict as assert} from 'node:assert'
const {browser,p,base,errors}=await pilot({local:true,width:390,height:844,touch:true})
try{
 await p.route('**/src/main.ts*',r=>r.fulfill({contentType:'application/javascript',body:'document.getElementById("boot").remove()'}))
 await p.goto(base)
 const rates=await p.evaluate(async()=>{
  for(const name of ['ui/style','ui/panels','ui/map','ui/horizon','ui/frontier','ui/fleet','expedition/expedition'])await import('./src/'+name+'.css')
  const {layout}=await import('./src/ui/layout.ts'),{rates}=await import('./src/sim/ship.ts')
  const {rateLabel,pace}=await import('./src/ui/horizon.ts')
  window.rateText=r=>r<1?pace(r):rateLabel(r,innerWidth)
  document.querySelector('#app').innerHTML=layout()
  document.querySelector('#location-name').textContent='Alpha Centauri A orbit'
  await document.fonts.ready
  return [...rates,0.25,200000,400000]
 })
 const failures=[]
 let cases=0
 const sizes=[320,340,350,362,363,375,376,389,390,400,411,412,439,479,480,517,568,640,760,761,786,820,880,920,921,930,935,936,1010,1080,1100,1111,1160,1161,1239,1240,1270,1300,1399,1400,1460,1536,1780,1960]
 for(const width of sizes){
  const height=width>=760?820:width>=500?320:width<360?568:844
  await p.setViewportSize({width,height})
  const result=await p.evaluate(rates=>{
   const el=s=>document.querySelector(s)
   const errors=new Set()
   const targets=[...document.querySelectorAll('#view-switch button,#top .clock button,#top .top-tools button.tool')].filter(el=>el.offsetWidth)
   const ratesList=new Set(['Jump',...rates.map(window.rateText)])
   for(const rate of ratesList){
    el('#rate').textContent=rate
    for(const button of targets){
     const key=button.id||button.dataset.action,b=button.getBoundingClientRect()
     if(b.width<23.99||b.height<23.99||b.left<0||b.right>innerWidth)errors.add(key+' '+b.width.toFixed(1)+' × '+b.height.toFixed(1))
     for(const x of [b.x+2,b.x+b.width/2,b.right-2]){
      if(!button.contains(document.elementFromPoint(x,b.y+b.height/2)))errors.add(key+' blocked at '+rate)
     }
    }
    const nav=el('#view-switch').getBoundingClientRect(),tools=el('.top-tools').getBoundingClientRect()
    if(tools.x<nav.right)errors.add(rate+' gap '+(tools.x-nav.right).toFixed(1))
   }
   return {issues:[...errors],count:ratesList.size*targets.length}
  },rates)
  cases+=result.count
  if(result.issues.length)failures.push([width,...result.issues])
 }
 console.log('Checked',cases,'button positions at',sizes.length,'widths')
 if(failures.length)console.log(JSON.stringify(failures).slice(0,3200))
 assert.equal(failures.length,0)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
