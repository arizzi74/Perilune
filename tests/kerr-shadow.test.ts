import test from 'node:test'
import assert from 'node:assert/strict'
import {DataUtils} from 'three'
import {kerrCenter,kerrImpact} from '../src/view/kerr-shadow'
import {columns,rows,lightPath,LightPaths} from '../src/view/light-paths'

function near(actual:number,expected:number,tolerance:number){
 assert.ok(Math.abs(actual-expected)<tolerance,actual+' vs '+expected)
}

test('The near-extremal Kerr shadow has the expected equatorial edges and polar radius',()=>{
 // Extremal limits in Rₛ. The prograde edge is the most spin-sensitive.
 near(kerrImpact(-1,1),1,2e-6)
 near(kerrImpact(1,1),3.5,2e-7)
 for(const c of [-1,-.5,0,.5,1])near(kerrImpact(c,0),1+Math.SQRT2,2e-7)
 // Two spherical photon orbits, r/M=2 and 3, have equatorial screen
 // coordinates (−1,4) and (2,√27) in units of M.
 near(kerrImpact(-1/Math.sqrt(17),1),Math.sqrt(17)/2,2e-7)
 near(kerrImpact(2/Math.sqrt(31),1),Math.sqrt(31)/2,2e-7)
})

test('Re-centering the contour lookup preserves the shadow at every inclination',()=>{
 for(let j=0;j<=16;j++)for(let i=0;i<=32;i++){
  const s=j/16,c=i/16-1
  const radius=kerrImpact(c,s,kerrCenter)
  const x=radius*c+kerrCenter*s,y=radius*Math.sqrt(1-c*c)
  const distance=Math.hypot(x,y)
  near(kerrImpact(x/distance,s),distance,2e-7)
 }
})

test('Compensated escape angles preserve the original half-float row and recover subpixel precision',()=>{
 const table=new LightPaths(),inv=1/38
 table.update(inv)
 const data=table.texture.image.data as Uint16Array
 for(const i of [375,807,825,875,1001,1200,1520,1748]){
  const x=(i+.5)/columns
  const {escape}=lightPath(inv,4*x/(1-x))
  const hi=data[rows*columns+i],lo=data[(rows-1)*columns+i]
  assert.equal(hi,DataUtils.toHalfFloat(escape))
  near(DataUtils.fromHalfFloat(hi)+DataUtils.fromHalfFloat(lo),escape,4e-6)
 }
})
