// Smoke-test the released app with only public links and controls.
// TEST_BASE=https://arizzi74.github.io/perilune/play/ node scripts/odyssey-live.mjs
// Pass --touch or --webgpu to exercise those paths independently.
// Set SCENES=bridge to fly the cockpit link and switch back to Chase.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const option=name=>process.argv.includes('--'+name)
const touch=option('touch'),native=option('webgpu')
const engine=native?'webgpu':'webgl'
process.env.OPTICS=native?'ultra':'cinema'
process.env.SILENT='1'
const {browser,p,base,errors,shot}=await pilot({width:touch?390:960,height:touch?844:540,touch,quality:'low'})
const dir='odyssey/live-'+new URL(base).hostname+'-'+engine+(touch?'-phone':'')
await mkdir('checks/'+dir,{recursive:true})
const pages=(process.env.SCENES||'odyssey,nova,europa-dawn').split(',')
const chapters={odyssey:'landing',swarm:'swarm',bridge:'swarm',nova:'swarm', 'second-sun':'dawn','europa-dawn':'ice'}
const app=new URL(base)
assert.ok(app.pathname.endsWith('/'))
const visits=[]
p.setDefaultTimeout(360000)
p.on('request',req=>{
 const u=new URL(req.url())
 if(!['http:','https:'].includes(u.protocol))return
 if(u.origin!==app.origin||!u.pathname.startsWith(app.pathname))visits.push(u.origin+u.pathname)
})
async function activate(action){
 const button=p.locator('#odyssey button[data-action="'+action+'"]')
 await button[touch?'tap':'click']()
}
async function still(key){
 // Production can show WebGL briefly while a new scene's native
 // pipelines compile. Only accept a shot taken after the handoff.
 const canvas=p.locator('#optical-image[data-renderer="webgpu"]')
 if(native)await canvas.waitFor({state:'visible'})
 await shot(dir+'/'+key)
 const info=await sharp('checks/'+dir+'/'+key+'.png').removeAlpha().stats()
 const mean=info.channels.reduce((sum,c)=>sum+c.mean/3,0)
 assert.ok(mean>2.5&&mean<247,'Unexpected luminance for '+key+' '+mean)
 assert.equal(await canvas.isVisible(),native,'Wrong renderer during '+key)
 console.log(key,Math.round(mean),await p.locator('#odyssey').innerText().then(s=>s.split('\n').slice(0,2).join(' · ')))
}
try{
 for(const name of pages){
  assert.ok(Object.hasOwn(chapters,name))
  const journey=name==='bridge'?'swarm&camera=cockpit':name
  const url=base+'?journey='+journey+'&renderer='+engine+'&quality=low'
  const response=await p.goto(url,{waitUntil:'domcontentloaded'})
  assert.equal(response.status(),200)
  await p.waitForSelector('#boot',{state:'detached'})
  if(name==='bridge')await p.locator('#pilot').waitFor({state:'visible'})
  else await p.locator('#odyssey[data-chapter="'+chapters[name]+'"]').waitFor()
  await p.evaluate(()=>document.fonts.ready)
  assert.equal(await p.evaluate(()=>typeof window.flight),'undefined','Unexpected development hooks')
  await still(name)
  if(name==='bridge'){
   const press=touch?'tap':'click'
   await p.locator('button[data-action="camera"]:visible').first()[press]()
   await p.locator('button.selected[data-action="view/cockpit"]').waitFor()
   await p.locator('button.option[data-action="view/chase"]')[press]()
   await p.locator('#pilot').waitFor({state:'hidden'})
   await p.locator('#odyssey:is([data-chapter=swarm],[data-chapter=nova],[data-chapter=dawn])').waitFor()
   await still('back-on-deck')
  }
  if(name==='odyssey'){
   await activate('odyssey/pulse')
   await p.locator('#odyssey[data-chapter="listening"], #odyssey[data-chapter="signal"]').waitFor()
   await activate('odyssey/lens')
   await p.locator('#odyssey [data-action="odyssey/lens"][aria-pressed=true]').waitFor()
   await p.locator('#odyssey [data-action="odyssey/follow"]').waitFor()
   await still('reply')
   await activate('odyssey/follow')
   await p.locator('#odyssey[data-chapter=swarm]').waitFor()
   await still('arrival')
  }
  if(name==='nova'){
   await p.locator('#odyssey[data-chapter=nova]').waitFor()
   await p.waitForFunction(()=>document.querySelector('#odyssey strong')?.textContent==='The shock front')
   await still('shock')
  }
  if(name==='europa-dawn'){
   await activate('odyssey/restore')
   await p.locator('#odyssey').waitFor({state:'hidden'})
   await still('restored')
  }
 }
 assert.deepEqual([...new Set(visits)],[])
 assert.deepEqual(errors,[])
 console.log('PASS',app.origin+app.pathname,engine,touch?'touch':'desktop')
}finally{await browser.close()}
