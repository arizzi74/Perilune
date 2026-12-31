import assert from 'node:assert/strict'
import {test} from 'node:test'
import {shots} from '../scripts/spacetime-edits.mjs'
import {arrivalAt, chapter} from '../src/expedition/spacetime/catalog'
import {atTime, chapters, endCard, fps, stamp, total} from '../src/tour/spacetime'

test('Spacetime uses the seven exact cuts of the 20-second film', () => {
  assert.equal(fps, 24)
  assert.equal(total, 480)
  assert.equal(endCard, total)
  assert.equal(stamp(total / fps), '0:20')
  assert.deepEqual(chapters.map(c => c.clip), ['bridge', 'hypercube', 'branes', 'ergosphere', 'torus', 'bubbles', 'bounce'])
  assert.deepEqual(chapters.map(c => c.frame), [0, 84, 156, 216, 276, 336, 408])
  assert.equal(chapters.reduce((count, c) => count + c.length, 0), total)
  for (const [i, c] of chapters.entries()) {
    assert.equal(c.i, i)
    assert.equal(c.at, shots[i].begin)
    assert.equal(c.next, shots[i].end * fps)
    assert.equal(atTime(c.at), c)
    assert.equal(atTime((c.next - 1) / fps), c)
    assert.equal(atTime((c.frame - 1) / fps), chapters[Math.max(0, i - 1)])
  }
  assert.equal(atTime(total / fps), chapters.at(-1))
})

test('every Spacetime cut opens its ship and a representative captured phase in pilot mode', () => {
  const vehicles = ['lyra', 'lyra', 'lyra', 'lyra', 'asterion', 'asterion', 'asterion']
  for (const [i, c] of chapters.entries()) {
    const url = new URL(c.route, 'https://example.test/space/tour.html')
    assert.equal(url.pathname, '/space/')
    assert.equal(url.searchParams.get('spacetime'), c.clip)
    assert.equal(url.searchParams.get('pilot'), '1')
    assert.equal(url.searchParams.get('vehicle'), vehicles[i])
    assert.equal(url.searchParams.get('ship'), '1')
    assert.equal(url.searchParams.has('renderer'), false)
    const scene = chapter(c.clip)
    const phase = arrivalAt(url.searchParams.get('at'))
    assert.ok(scene && phase !== undefined)
    assert.equal(c.title, scene.name)
    const {phaseIn, phaseOut} = shots[i]
    assert.ok(phase > phaseIn && phase < phaseOut)
    const frameSpan = (phaseOut - phaseIn) / c.length
    const frame = (phase - phaseIn) / frameSpan
    assert.ok(Math.abs(frame - Math.round(frame)) < .002, `${c.clip} must launch on a captured frame`)
    assert.ok(Math.abs(phase - scene.hero) <= frameSpan / 2 + .000005, `${c.clip} must launch near its hero phase`)
  }
})

test('taking the controls preserves each displayed frame, including the last frame before a cut',async()=>{
 const {takeControls}=await import('../src/tour/spacetime')
 for(const chapter of chapters){
  assert.equal(takeControls(chapter.poster/fps),chapter.route)
  const shot=shots[chapter.i]
  for(let f=chapter.frame;f<chapter.next;f++){
   const query=new URL(takeControls((f+.52)/fps),'https://perilune.invalid/space/').searchParams
   assert.equal(query.get('spacetime'),chapter.clip)
   assert.equal(query.get('pilot'),'1')
   assert.equal(query.has('drive'),false)
   const phase=Number(query.get('at')),focal=query.get('look')!.split(',').map(Number)
   const k=(f-chapter.frame)/chapter.length
   assert.ok(Math.abs(phase-(shot.phaseIn+k*(shot.phaseOut-shot.phaseIn)))<1e-6)
   assert.ok(Math.abs(focal[2]-(1+.06*Math.sin((k-.5)*Math.PI)))<1e-6)
  }
 }
 assert.equal(takeControls(20),takeControls((total-1)/fps))
})
