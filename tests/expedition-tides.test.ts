import test from 'node:test'
import assert from 'node:assert/strict'
import {breakUp,limit,deviation} from '../src/expedition/gravity/tide'
import {Flight} from '../src/sim/flight'
import {Rig} from '../src/view/rig'

test('Released elements obey radial and transverse geodesic deviation in proper time',()=>{
 const unity=deviation(1)
 assert.equal(unity.radial,1);assert.equal(unity.lateral,1)
 for(const q of [.1,.3,.5,.75,.9]){
  const h=q*.0002,a=deviation(q-h),b=deviation(q),c=deviation(q+h)
  const d2=(key:'radial'|'lateral')=>(a[key]-2*b[key]+c[key])/(h*h)
  assert.ok(Math.abs(d2('radial')*q*q/b.radial-4/9)<1e-6)
  assert.ok(Math.abs(d2('lateral')*q*q/b.lateral+2/9)<1e-6)
  assert.ok(b.radial>1&&b.lateral<1)
 }
})
test('The structural limit is continuous and the virtual observer loses sight of the fragments',()=>{
 const left=breakUp(limit-1e-7),right=breakUp(limit+1e-7)
 for(const key of Object.keys(left) as (keyof typeof left)[])assert.ok(Math.abs(left[key]-right[key])<1e-7)
 assert.ok(breakUp(.3*limit).flex<.01)
 assert.equal(breakUp(1e8*limit).visibility,0)
 const f=new Flight('cygnus'),r=new Rig()
 f.enterHorizon('cygnus')
 for(let i=0;i<50&&f.jump;i++)f.advance(.14)
 assert.ok(f.falling)
 for(let i=0;i<230;i++){
  f.advance(.14);r.update(f,.14)
  assert.ok(Number.isFinite(r.camera.fov+r.camera.position.length()))
  if(f.falling.hullLost&&breakUp(f.falling.tideMS2).track>.05)assert.ok(r.camera.position.length()>0)
 }
 assert.equal(r.camera.position.length(),0)
 assert.ok(f.falling.crossed)
})
