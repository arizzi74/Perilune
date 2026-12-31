// Run with node scripts/hull-check.mjs [vehicle ...]. The browser builds the
// very same geometry as Flight. No model or credential leaves loopback.
import {pilot} from './browser.mjs'
import {createServer} from 'vite'
import {mkdir, writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir=process.env.AUDIT_DIR||'checks/hulls'
const server=await createServer({cacheDir:'node_modules/.vite-hull-check',server:{host:'127.0.0.1',port:0,strictPort:false,hmr:false},clearScreen:false,
 optimizeDeps:{include:['three-mesh-bvh','three']}})
let browser
try{
 await server.listen()
 const base=server.resolvedUrls.local[0]
 const client=await pilot({width:540,height:360})
 browser=client.browser
 const p=client.p
 await p.route(base+'geometry.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Flight mesh audit</title>'}))
 await p.goto(base+'geometry.html')
 const all=await p.evaluate(async()=>{
  const [{Fleet},{Shuttle},{Flight},{vehicleIds},{inspectGeometry},{startSortie},rescue,{ChoirFleet},
   {Equipment},{Finishes},{Suit,hatch},{systemsList},{v,Q}]=await Promise.all([
   import('/space/src/view/fleet.ts'),import('/space/src/view/shuttle.ts'),import('/space/src/sim/flight.ts'),import('/space/src/sim/vehicles.ts'),import('/space/scripts/mesh-contact.mjs'),
   import('/space/src/expedition/fleet/sortie.ts'),import('/space/src/expedition/fleet/rescue.ts'),import('/space/src/expedition/deep/contact-fleet.ts'),
   import('/space/src/expedition/eva/equipment.ts'),import('/space/src/expedition/eva/finish.ts'),import('/space/src/expedition/eva/motion.ts'),
   import('/space/src/expedition/survival.ts'),import('/space/src/sim/math.ts')])
  const fleet=new Fleet(new Shuttle())
  let choir,service
  window.audit=(id,state)=>{
   if(id==='choir'){
    choir??=new ChoirFleet()
    const [time,phase]={approach:[0,0],berthing:[14,.65],docked:[24,1]}[state]
    choir.update(time,phase,0,false,.121+time*.0049)
    const members=new Set()
    const result=inspectGeometry(choir.group,5000,(mesh,index)=>{
     const name=mesh.name.split(' ')[0]+' '+index
     members.add(name)
     return name
    })
    if(members.size!==23)throw Error('Missing Choir vessels')
    return {...result,expectedContacts:[]}
   }
   const f=new Flight(state==='jovian'?'jupiter-entry':'earth',id)
   if(state==='joined')startSortie(f)
   const s=f.s
   if(s.vehicle!==id)throw Error('Incorrect hull '+id+' → '+s.vehicle)
   s.q.identity();s.gear=state==='gear'?1:state==='lowering'?.47:0
   s.gearDown=s.gear>0;s.shield=state==='shield'?1:state==='opening'?.43:0
   s.burn=['burn','local-field'].includes(state)?1:0
   if(state==='local-field'){s.fieldSpeed=25000;s.fieldLevel=1;f.clock=2.74}
   if(state==='staged'||state==='servicing-ascent')s.descent={world:'moon'}
   if(state==='braking'){s.chute=1;s.chuteStage=2}
   if(state==='drogues'){s.chute=.029;s.chuteStage=1}
   if(state==='jovian'){
    if(f.d.id!=='jupiter')throw Error('Missing Jovian atmosphere')
    s.chute=1;s.chuteStage=2
   }
   if(state==='inflating-collar'||state==='flotation'){
    s.onGround=true;f.d.water=true
    if(state==='inflating-collar'){f.splash={clock:0,speed:5};f.clock=.36}
   }
   if(state==='servicing'||state==='servicing-ascent'){
    // Render all six repair panels together. Only the mounting gaskets
    // may touch the hull. Test the hatch and safety line in place too.
    service??=new Equipment(new Finishes())
    const suit=new Suit(),a=hatch(id)
    const offset=id==='galactica'?v(4.5,5.25,8):id==='starship'?v(7.5,6.6,10.5):v(4.7,4.35,7.15)
    suit.reset(a,a.clone().add(offset),id)
    fleet.show(f,false,false,4)
    service.setup(id,suit,undefined,undefined,!!s.descent)
    service.pose(undefined,s.q,suit,new Q(),0,false,undefined,systemsList)
    const parts=new Map([[fleet.model(id).group,'host'],[service.space,'airlock']])
    const expectedContacts=['airlock/host']
    if(systemsList.length!==6)throw Error('Missing repair equipment')
    for(const [i,system] of systemsList.entries()){
     const {hardware,bracket}=service.station(system)
     parts.set(hardware,'panel'+i)
     parts.set(bracket,'mount'+i)
     expectedContacts.push('host/mount'+i,'mount'+i+'/panel'+i)
    }
    fleet.group.add(service.group)
    try{
     const report=inspectGeometry(fleet.group,s.spec.length,mesh=>{
      let part=mesh
      while(part&&!parts.has(part))part=part.parent
      if(!part)throw Error('Unknown fitting on '+id)
      return parts.get(part)
     })
     return {...report,expectedContacts:expectedContacts.sort()}
    }finally{fleet.group.remove(service.group)}
   }
   // Inspect complete assemblies, including contacts between separate
   // ship roots and equipment held directly by the fleet.
   if(state==='joined'||state==='lander-release'||state==='rescue'){
    let expected=2
    if(state==='lander-release'){
     f.deployLander()
     if(f.carrier!==s||f.s.vehicle!=='pl01')throw Error('Lander not released')
    }else if(state==='rescue'){
     rescue.beginRescue(f)
     if(!s.rescue)throw Error('Rescue unavailable for '+id)
     s.rescue.status='latched'
     s.rescue.p=rescue.rescuePort(s).toArray()
     s.rescue.p[1]+=rescue.dorsalPort
     if(rescue.rescueGap(s)>1e-6)throw Error('Rescue port not aligned')
     expected=s.rescue.crew>rescue.seats?5:3
    }
    fleet.show(f,false,false,4)
    if(fleet.group.children.filter(x=>x.visible).length!==expected)throw Error('Missing formation members '+id+' '+state)
    const parts=new Map([[fleet.model(id).group,'host']])
    const expectedContacts=[]
    if(state==='rescue'){
     for(let i=0;i<(expected-1)/2;i++){
      parts.set(fleet.capsules[i].group,'capsule'+i)
      parts.set(fleet.adapters[i],'adapter'+i)
      expectedContacts.push('adapter'+i+'/capsule'+i,'adapter'+i+'/host')
     }
    }else{
     parts.set(fleet.model(state==='joined'?'eagle':'pl01').group,'lander')
     if(state==='joined')expectedContacts.push('host/lander')
    }
    const result=inspectGeometry(fleet.group,s.spec.length,mesh=>{
     let part=mesh
     while(part.parent!==fleet.group)part=part.parent
     if(!parts.has(part))throw Error('Unknown member of '+id+' formation')
     return parts.get(part)
    })
    result.expectedContacts=expectedContacts.sort()
    if(state==='rescue')result.formation=expected===5?'rescue-dual':'rescue-single'
    return result
   }
   if(state==='maneuver'){f.axes.set(-.35,.76,.44);s.gear=.6;s.burn=.7}
   if(state==='jump'||state==='arrival'){
    f.navigate('warp','moon')
    if(!f.jump)throw Error('No jump for '+id)
    const phase=state==='jump'?.36:.78
    f.jump.age=f.jump.duration*phase;f.clock=f.jump.age;f.jump.crossed=phase>.554
   }
   // Exercise dock adapters and the Shuttle's open cargo doors.
   if(state==='docking')s.station={id:'iss',docked:false,assist:false}
   const test=state==='deployed'?1:state==='moving'?.5:0
   if(state==='docking'||state==='staged')fleet.model(id).update(f)
   else fleet.show(f,false,false,4,test)
   return inspectGeometry(fleet.model(id).group,s.spec.length)
  }
  return vehicleIds
 })
 await mkdir(dir,{recursive:true})
 const ids=process.argv.length>2?process.argv.slice(2):[...all,...(process.env.STOWED?[]:['choir'])]
 let sum=0,count=0,exposed=0,contrasting=0,coincident=0
 for(const id of ids){
  assert(all.includes(id)||id==='choir','Unknown vehicle '+id)
  const states=id==='choir'?['approach','berthing','docked']:['stowed']
  if(!process.env.STOWED&&id!=='choir'){
   if(['pl01','starship','eagle','ornithopter','lighter','ixian'].includes(id))states.push('lowering','gear')
   if(id==='pl01')states.push('opening','shield','braking','drogues','jovian','inflating-collar','flotation')
   if(id==='starship')states.push('maneuver')
   if(id==='eagle')states.push('staged','servicing-ascent')
   if(['dragon','shuttle','soyuz','apollo','modular','nuclear'].includes(id))states.push('docking')
   if(['aurora','lyra','asterion','enterprise','ornithopter','ixian'].includes(id))states.push('moving','deployed','jump','arrival')
   if(id==='asterion'||id==='enterprise')states.push('local-field')
   states.push('burn')
   if(id==='apollo')states.push('joined')
   if(id==='aurora'||id==='galactica')states.push('lander-release')
   states.push('rescue','servicing')
  }
  for(const state of states){
   const result=await p.evaluate(([id,state])=>audit(id,state),[id,state])
   const label=result.formation??state
   await writeFile(dir+'/'+id+'-'+label+'.json',JSON.stringify(result))
   if(result.expectedContacts)assert.deepEqual(result.contacts,result.expectedContacts,id+' '+state+' contact between assemblies')
   console.log(id,label,result.triangles,'triangles,',result.coincident,'coplanar overlaps,',result.buried,'internal,',result.visible,'exposed,',result.contrasting,'contrasting')
   count++;sum+=result.triangles;coincident+=result.coincident;exposed+=result.visible;contrasting+=result.contrasting
  }
 }
 console.log(ids.filter(id=>id!=='choir').length,'playable hulls,',count,'configurations,',sum,'triangles,',exposed,'exposed overlaps,',contrasting,'contrasting')
 assert.deepEqual(client.errors,[])
 if(process.env.STRICT)assert.equal(coincident,0,'Coplanar surfaces remain. See '+dir+' for the per-face reports.')
}finally{
 await browser?.close()
 await server.close()
}
