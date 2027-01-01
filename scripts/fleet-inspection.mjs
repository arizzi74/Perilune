// Update the single-file, offline gallery from an earlier gallery and hull-report's CSV.
// node scripts/fleet-inspection.mjs [path/to/Perilune-fleet-inspection.html] [--capture]
// Use --capture for new turntable, cockpit and suit views with Vite at 127.0.0.1:5178.
// No server or model renderer is needed when reusing the captured or embedded views.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tsImport} from 'tsx/esm/api'
import {chromium} from 'playwright'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const name='Perilune-fleet-inspection.html'
const folder='checks/dune/ships',shots=join(folder,'inspection')
const source=process.argv.slice(2).find(arg=>!arg.startsWith('--'))??join('checks',name)
const {vehicles,duneVehicles,vehicleIds}=await tsImport('../src/sim/vehicles.ts',import.meta.url)
const views=['bow','aft','under','cabin','detail','service']
const frame=(id,angle)=>join(shots,id+'-'+angle+'.webp')
await mkdir(shots,{recursive:true})

async function capture(){
 process.env.SILENT='1'
 const {p,base,browser,errors}=await pilot({width:1120,height:630,quality:'high',local:true})
 try{
  await p.addInitScript(()=>{
   const raf=requestAnimationFrame
   window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  })
  await p.goto(base+'?start=earth&renderer=webgl',{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'))
  await p.evaluate(async()=>{
   const {configure}=await import('/space/src/expedition/survival.ts')
   const {panelVisible}=await import('/space/scripts/service-sightline.mjs')
   const {view,flight:f,controls}=window,{hangar:bay,rig,canvas,renderer}=view
   const ev=controls.eva
   // Follow the normal airlock cycle and suit autopilot to the power bus.
   const approach=()=>{
    const advance=(duration,active=()=>true)=>{
     const draw=view.draw
     try{
      view.draw=()=>{}
      for(let i=0;i<duration*30&&active();i++)ev.frame(1/30)
     }finally{view.draw=draw}
    }
    configure(f.s,true).health[1]=.38
    ev.open(true)
    ev.command('use');advance(4);ev.command('use');advance(.4)
    ev.command('route/power');ev.command('use')
    advance(30,()=>ev.guided);advance(.65)
    if(ev.mode!=='space'||ev.guided||!panelVisible(ev,ev.gear.station('power'),f))throw Error('Missing EVA view')
    view.draw(f,0,ev)
   }
   const turntable=(id,angle)=>{
    const stage=document.createElement('div')
    stage.style.cssText='position:fixed;inset:0;pointer-events:none'
    document.body.append(stage)
    bay.attach(stage,id);bay.rotate(false)
    if(angle==='aft'){
     bay.yaw=id==='ornithopter'?-.54:-.81
     bay.tilt=id==='ornithopter'?.46:.34
    }else if(angle==='under'){
     bay.inverted=true;bay.roll=Math.PI
     bay.yaw=id==='ornithopter'?-.32:-1.04;bay.tilt=.76
    }else if(angle==='detail'){
     bay.legs=true;bay.flight.s.gear=1
     bay.testCoils=id!=='lighter';bay.coils=+bay.testCoils
     bay.yaw=id==='ornithopter'?2.04:id==='lighter'?-1.28:-.79
     bay.tilt=id==='ixian'?1.1:.103
    }
    // Fit the projected mesh, including swept tips and deployed skids,
    // to the entire image without the hangar's interactive controls.
    const {camera}=bay.update(canvas,1000)
    camera.clearViewOffset();camera.updateMatrixWorld()
    bay.scene.updateMatrixWorld(true)
    let left=Infinity,top=-Infinity,right=-Infinity,bottom=Infinity
    view.fleet.model(id).group.traverseVisible(mesh=>{
     if(!mesh.isMesh||mesh.material.transparent)return
     const pos=mesh.geometry.attributes.position,v=mesh.position.clone()
     for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).project(camera)
      left=Math.min(left,v.x);right=Math.max(right,v.x)
      bottom=Math.min(bottom,v.y);top=Math.max(top,v.y)
     }
    })
    const scale=Math.min(1.71/(right-left),1.54/(top-bottom))
    camera.zoom*=scale
    const {width:w,height:h}=canvas
    camera.setViewOffset(w,h,(left+right)*w*scale*.25,-(top+bottom)*h*scale*.25,w,h)
    renderer.clear();renderer.render(bay.scene,camera)
    bay.close();stage.remove()
   }
   window.renderPlate=(id,angle)=>{
    f.reset('earth',id)
    if(angle==='cabin'){
     rig.update(f,1);rig.change('cockpit');view.draw(f,1)
    }else if(angle==='service')approach()
    else turntable(id,angle)
    const image=canvas.toDataURL()
    if(angle==='service')ev.close()
    return image
   }
  })
  for(const id of duneVehicles)for(const angle of views){
   const image=await p.evaluate(([id,angle])=>window.renderPlate(id,angle),[id,angle])
   const pic=sharp(Buffer.from(image.split(',')[1],'base64'))
   assert.ok((await pic.stats()).channels[1].stdev>6,'Empty frame')
   await pic.webp({quality:90}).toFile(frame(id,angle))
   console.log(id,angle)
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
if(process.argv.includes('--capture'))await capture()

const output=join(folder,name)
assert.notEqual(resolve(source),resolve(output),'Keep the source gallery separate from the output')
const template=await readFile(source,'utf8')
const block=/<script id="inspection-data" type="application\/json">([\s\S]*?)<\/script>/
const previous=JSON.parse(template.match(block)[1])
const csv=await readFile('checks/Perilune-hull-audit.csv','utf8')
const [header,...lines]=csv.trim().split(/\r?\n/)
assert.equal(header,'Group,Vehicle,Configuration,Triangles,Coplanar pairs,Internal pairs,Exposed pairs,Contrasting pairs')
const rows=lines.map(line=>{
 const [area,vehicle,state,...metrics]=line.split(',')
 assert.ok(metrics.length===5&&metrics.every(x=>/^\d+$/.test(x)),line)
 return {area,vehicle,state,values:metrics.map(Number)}
})
// Read the report's plain string labels so the gallery and the PDF agree.
const report=await readFile('scripts/hull-report.mjs','utf8')
const labels=report.match(/const descriptions=\{([^}]+)\}/)[1]
const summaries=Object.fromEntries([...labels.matchAll(/(\w+):'([^']+)'/g)].map(([,id,text])=>[id,text]))
const orders=['ornithopter','ixian','lighter',...previous.map(x=>x.id).filter(id=>!duneVehicles.includes(id))]
assert.deepEqual(orders.slice().sort(),vehicleIds.slice().sort())
const details={
 ornithopter:['Imperium scout','Folded wings','Stowed wings and extended landing skids'],
 ixian:['Imperium courier','Field rings','Overhead view of the counter-rotating field rings'],
 lighter:['Imperium freight transport','Outriggers','Extended cargo outriggers and landing skids']
}
const fleet=[]
for(const [index,id] of orders.entries()){
 const title=vehicles[id].name,old=previous.find(x=>x.id===id)
 const checks=rows.filter(r=>r.vehicle===title).length
 assert.ok(checks>0&&summaries[id],title)
 const ship={...old,id,name:title,role:details[id]?.[0]??old.role,summary:summaries[id],checks,
  url:'https://arizzi74.github.io/perilune/play/?hangar=1&vehicle='+id,matches:[title]}
 if(details[id]&&views.every(angle=>existsSync(frame(id,angle)))){
  ship.images={}
  for(const angle of views){
   const {label,desc}=previous.find(s=>s.id==='pl01').images[angle]
   const data=await readFile(frame(id,angle))
   ship.images[angle]={label,desc,src:'data:image/webp;base64,'+data.toString('base64')}
  }
  const [,label,desc]=details[id]
  Object.assign(ship.images.detail,{label,desc})
 }
 assert.ok(ship.images?.bow,'Missing views for '+title+'. Start Vite and run with --capture.')
 // The old screenshots include the old fleet size in their upper left
 // corner. Replace just that 64px counter without trimming wing tips.
 const counter=String(index+1).padStart(2,'0')+' / '+orders.length
 if(!details[id]&&old.counter!==counter){
  const badge=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="22">'+
   '<rect width="64" height="22" rx="4" fill="#091523"/>'+
   '<text x="32" y="15" font-size="11" font-family="monospace" text-anchor="middle" fill="#a7e8d0">'+counter+'</text></svg>')
  for(const angle of ['bow','aft','under','detail']){
   const image=ship.images[angle]
   if(!image)continue
   const pic=sharp(Buffer.from(image.src.split(',')[1],'base64'))
   const {width,height}=await pic.metadata()
   assert.ok(width===790&&(height===639||height===672),'Check counter position before updating '+title)
   const revised=await pic.composite([{input:badge,left:26,top:height===672?14:5}]).webp({quality:90}).toBuffer()
   image.src='data:image/webp;base64,'+revised.toString('base64')
  }
  ship.counter=counter
 }
 fleet.push(ship)
}

// Edit the archived template as an inert document. Keep its CSP, keyboard
// controls, accessible lightbox, mobile selector and opt-in hangar links.
function populate({html,ships,rows}){
 const doc=new DOMParser().parseFromString(html,'text/html')
 const one=selector=>doc.querySelector(selector)
 const n=ships.length,first=ships[0],count=rows.length
 const sum=(list,i)=>list.reduce((total,row)=>total+row.values[i],0)
 const fmt=n=>n.toLocaleString('en-US')
 const pairs=sum(rows,1)
 const byArea=new Map()
 for(const row of rows){
  if(!byArea.has(row.area))byArea.set(row.area,[])
  byArea.get(row.area).push(row)
 }
 one('meta[name=description]').content='Inspect Perilune’s '+n+' playable ships and review the fleet’s measured configurations.'
 one('.intro p').textContent='Explore '+n+' ships in the hangar, from the cockpit or on a spacewalk.'
 one('.intro a').setAttribute('aria-label','See all '+count+' configurations in the geometry audit')
 const stats=doc.querySelectorAll('.hero-stats dd')
 stats[0].textContent=count;stats[1].textContent=fmt(pairs)
 const choices=one('.rail ul'),option=one('#mobile-ship'),picker=one('#audit-filter optgroup')
 const sample=choices.firstElementChild
 choices.replaceChildren();option.replaceChildren();picker.replaceChildren()
 for(const ship of ships){
  const item=sample.cloneNode(true)
  item.querySelector('button').dataset.ship=ship.id
  item.querySelector('span').textContent=ship.name
  item.querySelector('a').href=ship.url
  item.querySelector('a').setAttribute('aria-label','Open '+ship.name+' live hangar')
  choices.append(item)
  option.append(new Option(ship.name,ship.id));picker.append(new Option(ship.name,ship.id))
 }
 one('#ship-name').textContent=first.name;one('#ship-role').textContent=first.role
 one('#live').href=first.url
 const paragraphs=doc.querySelectorAll('.audit > p')
 const summary=pairs?' found '+fmt(pairs)+' overlapping pairs.':' found no coplanar overlaps with positive area.'
 paragraphs[0].textContent='The audit checked '+fmt(sum(rows,0))+' triangles across '+count+' configurations and'+summary+
  ' Each ship was checked with its rescue port and six exterior repair panels. Eagle’s ascent stage was checked separately.'
 paragraphs[1].textContent='Overlapping faces in the same plane can flicker. The audit counts these pairs even inside the hull. Shared edges, angled joints and light effects that do not write depth are excluded. Each pose contributes to the triangle count.'
 const add=(parent,heading,values)=>{
  const tr=parent.insertRow(),th=doc.createElement('th')
  th.scope='row';th.textContent=heading;tr.append(th)
  for(const value of values)tr.insertCell().textContent=typeof value==='number'?fmt(value):value
  return tr
 }
 const summaryBody=one('.summary-table tbody'),foot=one('.summary-table tfoot'),body=one('#audit-rows')
 summaryBody.replaceChildren();foot.replaceChildren();body.replaceChildren()
 for(const [area,list] of byArea)add(summaryBody,area,[list.length,sum(list,1)])
 add(foot,'Total',[count,pairs])
 for(const r of rows)add(body,r.vehicle,[r.area,r.state,...r.values]).dataset.vehicle=r.vehicle
 one('#audit-count').textContent=count+' configurations'
 one('.choir-stats strong:last-of-type').textContent=rows.filter(r=>r.vehicle==='Choir flotilla').length
 one('footer').textContent='Perilune fleet inspection · '+n+' ships · '+ships.reduce((a,s)=>a+s.views,0)+' views'
 const logic=one('script:not([type])')
 logic.textContent=logic.textContent
  .replace(/let ship=fleet.find\(item=>item.id==='[a-z0-9]+'\)/,'let ship=fleet[0]')
  .replace(/shipRole.textContent=ship.role[^\n]*/,"shipRole.textContent=ship.role+' · '+ship.summary")
 return '<!doctype html>\n'+doc.documentElement.outerHTML
}

const executablePath=process.env.CHROMIUM||[chromium.executablePath(),process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(s=>existsSync(s))
const browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-gpu']})
try{
 const context=await browser.newContext({offline:true,reducedMotion:'reduce'})
 const p=await context.newPage()
 const requests=[],errors=[]
 context.on('request',r=>{if(!/^(data:|file:)/.test(r.url()))requests.push(r.url())})
 p.on('pageerror',e=>errors.push(e.message))
 const ships=fleet.map(({images,...s})=>({...s,views:Object.keys(images).length}))
 const html=await p.evaluate(populate,{html:template.replace(block,'<script id="inspection-data" type="application/json"></script>'),ships,rows})
 const payload=JSON.stringify(fleet).replaceAll('<','\\u003c')
 await writeFile(output,html.replace(block,()=>'<script id="inspection-data" type="application/json">'+payload+'</script>'))
 await p.goto(pathToFileURL(resolve(output)).href)
 await p.setViewportSize({width:1360,height:940})
 await p.locator('#hero').evaluate(el=>el.decode())
 await p.screenshot({path:join(shots,'desktop.png')})
 for(const ship of ships){
  await p.locator('[data-ship="'+ship.id+'"]').click()
  assert.equal(await p.locator('#ship-name').textContent(),ship.name)
  assert.equal(await p.locator('#live').getAttribute('href'),ship.url)
  assert.equal(await p.locator('#views img').count(),ship.views)
  await p.locator('#views img').evaluateAll(all=>Promise.all(all.map(el=>el.decode())))
  await p.locator('#ship-audit').click()
  assert.equal(await p.locator('#audit-rows tr:not([hidden])').count(),ship.checks)
 }
 await p.locator('#audit-filter').selectOption('')
 assert.equal(await p.locator('#audit-rows tr:not([hidden])').count(),rows.length)
 await p.locator('#choir-audit').click()
 assert.equal(await p.locator('#audit-rows tr:not([hidden])').count(),3)
 await p.setViewportSize({width:360,height:800})
 await p.locator('#mobile-ship').selectOption('ixian')
 await p.locator('#view-bow').press('ArrowRight')
 await p.locator('#enlarge').click()
 await p.locator('#next').click()
 assert.match(await p.locator('#lightbox-title').textContent(),/Ixian courier · Underside/)
 await p.keyboard.press('Escape')
 await p.evaluate(()=>scrollTo(0,0))
 await p.screenshot({path:join(shots,'phone.png')})
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[])
 console.log(output,ships.length+' ships, '+ships.reduce((n,s)=>n+s.views,0)+' images, '+rows.length+' poses, no external requests')
}finally{await browser.close()}
