import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {chapters,fps,total,endCard,atTime,stamp} from '../src/tour/imperium'
import {stagePort} from '../src/imperium/approach'
import {isImperial} from '../src/imperium/orbits'
import {isLocalLight} from '../src/imperium/sun'
import {Flight} from '../src/sim/flight'
import {duneVehicles} from '../src/sim/vehicles'
const params=(index:number)=>new URL(chapters[index].route,'http://localhost/space/tour.html').searchParams

test('Worlds of Dune covers all 768 edited frames without overlap',()=>{
 assert.equal(fps,24)
 assert.equal(total,768)
 assert.equal(endCard,total)
 assert.deepEqual(chapters.map(c=>c.at),[0,5,10,15,19,23,28])
 assert.equal(chapters.reduce((sum,c)=>sum+c.length,0),total)
 assert.equal(stamp(total/fps),'0:32')
 for(const chapter of chapters){
  assert.equal(atTime(chapter.at),chapter)
  assert.equal(atTime((chapter.next-1)/fps),chapter)
  assert.equal(params(chapter.i).get('renderer'),'webgpu')
 }
})

test('The English track served for both film editions has a cue for each playable scene',()=>{
 const name='imperium.en.vtt'
 const track=readFileSync(new URL('../public/'+name,import.meta.url),'utf8')
 const [header,...cues]=track.trim().split(/\r?\n\r?\n/)
 assert.equal(header,'WEBVTT')
 assert.equal(cues.length,chapters.length)
 const time=(stamp:string)=>stamp.split(':').reduce((seconds,value)=>seconds*60+Number(value),0)
 for(const [index,cue] of cues.entries()){
  const [stamp,...text]=cue.split(/\r?\n/)
  const [start,end]=stamp.split(' --> ').map(time)
  assert.equal(start,chapters[index].at)
  assert.ok(end>start&&end<=chapters[index].next/fps)
  assert.ok(text.join('').trim())
 }
 const html=readFileSync(new URL('../tour.html',import.meta.url),'utf8')
 assert.ok(html.includes('href="./'+name+'"'))
})

test('The opening chapter loads the filmed Heighliner position at rest',()=>{
 const q=params(0)
 assert.equal(q.get('from'),'caladan')
 assert.equal(q.get('heighliner'),'arrakis')
 assert.equal(q.get('vehicle'),'lighter')
 const held=new Flight('earth','lighter')
 assert.ok(held.chooseLiner('caladan','arrakis','approach',Number(q.get('linerAt'))))
 const pilot=held.liners.pilot!
 assert.ok(!pilot.auto)
 assert.equal(pilot.velocity.length(),0)
 const film=new Flight('caladan','lighter')
 assert.ok(film.chooseLiner('caladan','arrakis','auto'))
 for(let i=0;i<30;i++)film.advance(.25)
 film.advance(.22)
 assert.ok(pilot.p.distanceTo(film.liners.pilot!.p)<.1)
})

test('The six approaches hold the correct ship, site and lighting without taking control',()=>{
 const ids=['arrakis','caladan','giedi','salusa','ix','arrakis']
 for(const [i,id] of ids.entries()){
  const q=params(i+1),light=q.get('light')
  const ship=duneVehicles.find(v=>v===q.get('vehicle'))
  assert.equal(q.get('descent'),'1')
  assert.equal(q.get('imperium'),id)
  assert.equal(light,i===5?'sunset':'day')
  assert.ok(isLocalLight(light)&&isImperial(id)&&ship)
  const flight=new Flight()
  assert.ok(stagePort(flight,id,ship,light))
  assert.equal(flight.s.vehicle,['ornithopter','lighter','lighter','lighter','ixian','ornithopter'][i])
  assert.equal(flight.s.primary,id)
  assert.equal(flight.port?.lighting,light)
  assert.equal(flight.port?.range,4640)
  assert.equal(flight.ap,false)
 }
})
