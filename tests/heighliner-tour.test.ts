import assert from 'node:assert/strict'
import test from 'node:test'
import {atTime,chapters,endCard,fps,stamp,takeControls,total} from '../src/tour/heighliners'
import {Flight} from '../src/sim/flight'

const params=(route:string)=>new URL(route,'http://localhost/space/tour.html').searchParams

test('the 24 fps Heighliners film has six exact chapter boundaries',()=>{
 assert.equal(fps,24)
 assert.equal(total,480)
 assert.equal(endCard,total)
 assert.deepEqual(chapters.map(c=>c.frame),[0,72,168,228,372,408])
 assert.equal(chapters.reduce((frames,chapter)=>frames+chapter.length,0),total)
 assert.deepEqual(chapters.map(c=>stamp(c.at)),['0:00','0:03','0:07','0:09.5','0:15.5','0:17'])
 for(const chapter of chapters){
  assert.equal(atTime(chapter.at),chapter)
  assert.equal(chapter.route,takeControls(chapter.at))
 }
 assert.equal(atTime(9.49).clip,'passage')
 assert.equal(atTime(20).clip,'aft')
})

test('paused timestamps load the matching position and view without flight commands',()=>{
 const samples=[
  [0,0,'exterior'],[2.99,0,'exterior'],[3,1/288,null],[7,97/288,null],[9,145/288,null],
  [9.5,157/288,null],[12.25,223/288,null],[15,1,null],[15.5,1,null],[17,1,'aft'],[20,1,'aft'],
 ] as const
 for(const [time,fraction,view] of samples){
  const query=params(takeControls(time))
  assert.deepEqual(Object.fromEntries(query),{
   renderer:'webgpu',vehicle:'asterion',start:'earth',heighliner:'saturn',linerAt:String(fraction),
   ...(view?{linerView:view}:{}),
  })
 }
})

test('all 480 film links place the held ship on the filmed side of the junction',()=>{
 const film=new Flight('earth','asterion'),held=new Flight('earth','asterion')
 assert.ok(film.chooseLiner('earth','saturn','approach'))
 for(let i=0;i<total;i++){
  if(i===72)film.guideLiner()
  if(i)film.advance(i>=72&&i<360?2/fps:1/fps)
  const at=Number(params(takeControls(i/fps)).get('linerAt'))
  held.reset('earth','asterion')
  assert.ok(held.chooseLiner('earth','saturn','approach',at))
  assert.equal(held.s.primary,film.s.primary,'frame '+i)
  assert.equal(held.ap,false)
  assert.equal(held.s.throttle,0)
  if(film.liners.pilot){
   assert.ok(held.liners.pilot)
   assert.ok(Math.abs(held.liners.pilot.p.z-film.liners.pilot.p.z)<.1,'range at '+i)
  }else assert.equal(held.liners.arrived,'saturn')
 }
})
