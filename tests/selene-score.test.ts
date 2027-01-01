import '../scripts/terrain'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Flight} from '../src/sim/flight'
import {soundtrack,seleneTime} from '../src/expedition/score'

test('Selene follows the last 26 seconds on different powered descent profiles',()=>{
 for(const id of ['pl01','eagle','starship'] as const){
  const f=new Flight('moon',id)
  assert.notEqual(soundtrack(f),'Selene')
  f.startSelene()
  let duration=0
  for(let i=0;i<2000&&f.ap;i++){
   if(soundtrack(f)==='Selene'){
    assert.notEqual(soundtrack(f,true),'Selene')
    assert.ok(Math.abs(seleneTime(f)-duration)<.7,[id,duration,seleneTime(f),f.d.height,f.actualRate,f.guidance?.selene?.remaining].join(' '))
    duration+=.1
   }
   f.advance(.1)
  }
  assert.ok(f.s.onGround&&Math.abs(duration-26)<.7,id+' '+duration)
  assert.equal(soundtrack(f),'Meridian')
 }
})
