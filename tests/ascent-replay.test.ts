import {test} from 'node:test'
import assert from 'node:assert/strict'
import {AscentRun,stamp} from '../src/expedition/ascent/mission'
import {LaunchRecorder} from '../src/expedition/ascent/recorder'
import {landmarks} from '../src/expedition/ascent/replay'
import {chapters,atTime,endCard,fps,total} from '../src/tour/liftoff'
import {take,takes} from '../scripts/liftoff-timeline.mjs'

test('Replay events select the first crossings, measured peak and actual engine transitions',()=>{
 const {state:s}=new AscentRun(),log=new LaunchRecorder(s)
 assert.deepEqual(landmarks(log),[[0,'Start']])
 s.advance(2000)
 const marks=landmarks(log)
 assert.deepEqual(marks.map(([,label])=>label),
  ['Start','Liftoff','Mach 1','Max Q','Hot staging','Separation','100 km','Coast','Insertion','Orbit'])
 assert.ok(marks.slice(1).every(([i],j)=>i>marks[j][0]))
 const hit=(k:string)=>marks.find(([,label])=>k===label)![0]
 const read=(k:string,offset=0)=>log.sample(hit(k)+offset)
 const q=read('Max Q').dynamicPressure
 assert.ok(q>30000&&q<31000)
 for(let j=0;j<log.length;j++)assert.ok(log.sample(j).dynamicPressure<=q)
 assert.ok(read('Mach 1',-1).mach<1&&read('Mach 1').mach>=1)
 assert.ok(read('100 km',-1).alt<100000&&read('100 km').alt>=100000)
 for(const [name,stage] of [['Liftoff','booster'],['Hot staging','hot'],['Separation','upper'],
  ['Coast','coast'],['Insertion','insertion'],['Orbit','orbit']]){
  assert.equal(read(name).stage,stage)
  assert.notEqual(read(name,-1).stage,stage)
 }
 assert.equal(hit('Orbit'),log.length-1)
})

test('Pausing a partial ascent and cutting the engines removes unreached milestones on the new branch',()=>{
 const run=new AscentRun(),s=run.state,log=new LaunchRecorder(s)
 run.practice('separation')
 log.capture()
 const labels=()=>landmarks(log).map(([,label])=>label)
 assert.deepEqual(labels().slice(-3),['Hot staging','Separation','Paused here'])
 log.resume(log.indexAt(15))
 assert.deepEqual(labels(),['Start','Liftoff','Paused here'])
 run.setManual(true)
 run.steer(90,0)
 log.capture()
 s.advance(400)
 assert.equal(s.stage,'failed')
 assert.deepEqual(labels(),['Start','Liftoff','Flight ended'])
 log.resume(0)
 run.setManual(false)
 s.advance(2000)
 assert.equal(s.stage as string,'orbit')
 assert.equal(labels().at(-1),'Orbit')
 assert.ok(!labels().includes('Flight ended'))
})

test('Every Liftoff chapter links to the recorded start time and a replayable paused trajectory',()=>{
 assert.equal(endCard,takes.at(-1)!.start)
 assert.equal(chapters.length,takes.length-1)
 assert.equal(total/fps,36)
 for(const c of chapters){
  const scene=take(c.frame),params=new URL(c.route,'https://flight.invalid/space/').searchParams
  assert.equal(c.clip,scene.id)
  assert.equal(c.at,c.frame/fps)
  assert.equal(atTime(c.at),c)
  assert.equal(atTime((c.next-1)/fps),c)
  assert.equal(params.get('launch'),'day')
  const run=new AscentRun('day'),log=new LaunchRecorder(run.state)
  if(c.i===0){
   assert.equal(params.get('step'),null)
   assert.equal(run.started,false)
  }else{
   assert.equal(run.practice(params.get('step')!),true)
   assert.equal(run.paused,true)
   assert.equal(run.practice('orbit'),false)
   assert.ok(log.length>1)
  }
  assert.equal(run.running,false)
  assert.equal(run.state.epoch,scene.epoch)
  assert.equal(stamp(run.state.time),stamp(scene.time as number))
  assert.ok(Math.abs(run.state.time-Number(scene.time))<.001)
  log.capture()
  assert.equal(log.sample(0).time,-10)
  assert.equal(log.sample(log.length-1).time,run.state.time)
  const before=run.state.time
  run.tick(1)
  assert.equal(run.state.time,before)
  log.dispose()
 }
 assert.equal(atTime((total-1)/fps),chapters.at(-1))
})
