import test from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {echoes,hyperEdges,hyperFaces,projectTesseract,Tesseract} from '../src/sim/tesseract'
import {localPilot} from '../src/ui/local-pilot'
import {context,pilotIntent} from '../src/ai/planner.mjs'

const almost=(a:number,b:number,err=1e-8)=>assert.ok(Math.abs(a-b)<err,a+' ≠ '+b)

test('A tesseract has 16 corners, 32 unique edges and 24 planar square faces in 4D',()=>{
 assert.equal(hyperEdges.length,32)
 assert.equal(hyperFaces.length,24)
 const degree=Array(16).fill(0)
 const incident=new Map<string,number>()
 for(const [a,b,axis] of hyperEdges){
  assert.ok(a>=0&&a<b&&b<16)
  assert.ok([1,2,4,8].includes(axis))
  assert.equal(a^b,axis)
  assert.ok(!incident.has(a+','+b))
  incident.set(a+','+b,0)
  degree[a]++;degree[b]++
 }
 assert.ok(degree.every(x=>x===4))
 const faces=new Set<string>()
 for(const [p,q,r,s] of hyperFaces){
  assert.equal(p^q,r^s)
  assert.equal(p^r,q^s)
  faces.add([p,q,r,s].sort((a,b)=>a-b).join(','))
  for(const key of [p+','+q,p+','+r,q+','+s,r+','+s]){
   assert.ok(incident.has(key))
   incident.set(key,incident.get(key)!+1)
  }
 }
 assert.equal(faces.size,24)
 for(const n of incident.values())assert.equal(n,3)
})

test('All fourth-axis angles yield a finite, closed, nondegenerate frame',()=>{
 const initial=projectTesseract(0),repeat=projectTesseract(360)
 almost(initial[0].x,-2.62/3.62)
 almost(initial[8].x,-2.62/1.62)
 for(let i=0;i<16;i++)almost(initial[i].distanceTo(repeat[i]),0)
 for(let angle=0;angle<=360;angle+=.5){
  const pos=projectTesseract(angle,repeat)
  for(const v of pos)assert.ok(Number.isFinite(v.length())&&v.length()<3.2)
  for(const [a,b] of hyperEdges)assert.ok(pos[a].distanceToSquared(pos[b])>.01)
  for(const [a,b,c,d] of hyperFaces){
   const ab=pos[b].clone().sub(pos[a]),ac=pos[c].clone().sub(pos[a]),ad=pos[d].clone().sub(pos[a])
   const n=ab.cross(ac)
   assert.ok(n.lengthSq()>.00001)
   almost(n.dot(ad),0)
  }
 }
})

function inserted(id:'gargantua'|'cygnus'|'quasar'='gargantua'){
 const f=new Flight(id)
 f.enterHorizon(id)
 for(let i=0;f.jump&&i<70;i++)f.advance(.1)
 assert.equal(f.falling?.id,id)
 return f
}
test('Only the confirmed Gargantua plunge enters the fictional view and its ephemeris stops at the last radius',()=>{
 const f=inserted()
 const fall=f.falling!
 for(let i=0;i<207;i++)f.advance(.25)
 assert.equal(f.tesseract,undefined)
 assert.equal(fall.age,51.75)
 f.advance(.375)
 assert.equal(fall.done,true)
 assert.equal(fall.age,52)
 assert.equal(fall.radiusRs,fall.endRs)
 assert.ok(fall.hullLost&&f.s.destroyed)
 assert.equal(f.phase,'Tesseract')
 const projection=f.tesseract as Tesseract|undefined
 assert.ok(projection)
 almost(projection.age,.125)
 assert.equal(f.actualRate,0)
 const position=f.s.p.clone(),velocity=f.s.u.clone(),time=f.time
 for(let i=0;i<800;i++)f.advance(.25)
 assert.ok(projection.age>200&&projection.angle>0)
 assert.equal(f.time,time)
 assert.ok(f.s.p.equals(position)&&f.s.u.equals(velocity))
 assert.equal(fall.radiusRs,fall.endRs)
 f.paused=true
 const age=projection.age
 f.advance(.4);almost(projection.age,age)
 f.paused=false
 f.setPlayback(2)
 f.advance(.4);almost(projection.age,age+.8)
 assert.equal(f.actualRate,0)
 f.reset('mann')
 assert.ok(!f.tesseract&&!f.falling&&!f.paused&&!f.s.destroyed)
 assert.equal(f.playback,1)
})

test('Skip uses the same physical endpoint and cannot confirm a jump or change other black holes',()=>{
 const f=new Flight('gargantua')
 f.skipToTesseract()
 assert.equal(f.tesseract,undefined)
 f.enterHorizon('gargantua')
 f.skipToTesseract()
 assert.ok(f.jump&&!f.tesseract)
 const natural=inserted(),skip=inserted()
 for(let n=0;n<104;n++)natural.advance(.5)
 for(let i=0;i<21;i++)skip.advance(.31)
 skip.paused=true
 skip.skipToTesseract()
 assert.ok(skip.tesseract&&!skip.paused)
 assert.equal(skip.falling!.properTime,natural.falling!.properTime)
 almost(skip.time,natural.time)
 assert.ok(skip.s.p.equals(natural.s.p)&&skip.s.u.equals(natural.s.u))
 for(const id of ['quasar','cygnus'] as const){
  const other=inserted(id)
  other.skipToTesseract()
  assert.equal(other.falling?.age,0)
  for(let n=0;n<110;n++)other.advance(.5)
  assert.ok(other.falling?.done&&other.s.destroyed&&other.paused&&!other.tesseract)
 }
})

test('Tesseract projections can rotate, select each world or be inspected at a fixed angle',()=>{
 const t=new Tesseract()
 assert.deepEqual(echoes,['earth','miller','mann','edmunds'])
 t.advance(5);almost(t.angle,0)
 t.advance(3);almost(t.angle,15)
 for(const i of [1,2,3,0]){
  t.select(i)
  for(let j=0;j<20;j++)t.advance(.1)
  assert.equal(t.echo,i)
  almost(t.angle,90*i,1e-5)
 }
 t.seek(351);t.select(0)
 t.advance(.25);assert.ok(t.angle>=351&&t.angle<=360)
 t.select(2,true)
 assert.equal(t.turning,false);almost(t.angle,180)
 t.seek(360);assert.equal(t.echo,0)
 t.seek(NaN);t.select(7);t.advance(Infinity)
 almost(t.angle,360)
 const state={primary:'gargantua' as const,phase:'Tesseract',echoWorld:'mann',rotation4D:180}
 const cmd=localPilot('Report status',state)
 assert.equal(cmd.action,'answer');assert.match(cmd.message,/Mann/)
 const payload:Record<string,unknown>=context(state)
 assert.equal(payload.echoWorld,'mann');assert.equal(payload.rotation4D,180)
})


test('Inside view can reverse mid-journey or change instantly at a paused angle',()=>{
 const t=new Tesseract()
 t.toggleView()
 assert.ok(t.inside)
 t.advance(1.325)
 almost(t.travel,.5)
 t.toggleView();t.advance(.265)
 almost(t.travel,.4)
 t.advance(3);almost(t.travel,0)
 t.toggleView(true)
 assert.ok(t.introduced&&t.inside)
 almost(t.travel,1)
 t.select(3,true);almost(t.angle,270)
 t.toggleView(true)
 assert.ok(!t.inside)
 almost(t.travel,0);almost(t.angle,270)
 const f=inserted()
 f.skipToTesseract()
 const e=f.tesseract!
 e.toggleView()
 f.advance(.5)
 const midway=e.travel
 f.paused=true;f.advance(.5)
 almost(e.travel,midway)
 f.paused=false;f.setPlayback(4)
 for(let i=0;i<3;i++)f.advance(.5)
 almost(e.travel,1)
})

test('Projection and frozen sky commands resolve to camera controls and respect questions',()=>{
 const state={primary:'gargantua' as const,phase:'Tesseract'}
 const server=(q:string)=>pilotIntent({action:'answer'},q,'gargantua',null,true)
 for(const [command,mode,target] of [['Show me Earth','projection','earth'],['Show Man','projection','mann'],
   ['Look at the ocean planet','projection','miller'],['Project Edmunds','projection','edmunds'],
   ['Go inside','inside',null],['Look outside the tesseract','outside',null]]){
  for(const c of [localPilot(command!,state),server(command!)]){
   assert.equal(c.action,'camera')
   assert.equal(c.mode,mode);assert.equal(c.target,target)
  }
 }
 for(const q of ['Can I go inside?','What is Mann?','Do not show Earth','If I go inside?']){
  assert.equal(localPilot(q,state).action,'answer')
  assert.equal(pilotIntent({action:'camera',mode:'inside'},q,'gargantua',null,true).action,'answer')
 }
 assert.notEqual(localPilot('Go inside',{primary:'gargantua'}).mode,'inside')
 assert.equal(localPilot('Show frozen sky',{primary:'mann'}).mode,'sky')
 assert.equal(localPilot('How do I see the frozen clouds?',{primary:'mann'}).action,'answer')
 assert.notEqual(localPilot('Show frozen sky',{primary:'earth'}).mode,'sky')
})
