import test from 'node:test'
import assert from 'node:assert/strict'
import {DataUtils} from 'three'
import {criticalImpact,fallShadow,lightPath} from '../src/view/light-paths'
import {FallPaths,fallAngle,fallPath} from '../src/view/fall-paths'

function near(actual:number,expected:number,tolerance:number){
 assert.ok(Math.abs(actual-expected)<tolerance,actual+' vs '+expected)
}

test('The rain observer sees a finite shadow that expands smoothly through the horizon',()=>{
 near(fallShadow(1),2*Math.atan(1/criticalImpact),1e-14)
 near(fallShadow(1.5),Math.acos(Math.sqrt(2/3)),1e-14)
 let previous=0
 for(const r of [270,12,3,1.51,1.5,1.49,1.00001,1,.99999,.1,.01,.0003]){
  const edge=fallShadow(r)
  assert.ok(edge>previous&&edge<Math.PI/2)
  near(r*Math.sin(edge)/(1-Math.cos(edge)/Math.sqrt(r)),criticalImpact,1e-9)
  assert.equal(fallPath(r,edge).escape,Infinity)
  assert.equal(fallPath(r,edge-.0001).escape,Infinity)
  assert.ok(Number.isFinite(fallPath(r,edge+.0001).escape))
  previous=edge
 }
 near(fallShadow(.0003),Math.PI/2,.018)
})

test('Incoming cone angles agree with the independent exterior null-geodesic integrator',()=>{
 for(const r of [270,12,9,3.8,2.4]){
  for(const fraction of [.02,.15,.4,.72]){
   const edge=fallShadow(r)
   const theta=edge+(Math.acos(1/Math.sqrt(r))-edge)*fraction
   const impact=r*Math.sin(theta)/(1-Math.cos(theta)/Math.sqrt(r))
   const {escape,near:front}=fallPath(r,theta)
   near(escape,lightPath(1/r,impact).escape,.000015)
   near(front+escape,lightPath(0,impact).escape,.000015)
  }
 }
})

test('Inside the horizon the exterior sky follows the outward branch of past null rays',()=>{
 // Composite Simpson with u=tan(beta) is independent of the runtime
 // quadrature and does not integrate across a turning point.
 const n=1<<15
 for(const r of [1,.75,.3,.1,.01,.001,.0003]){
  for(const d of [.003,.07,.5]){
   const theta=fallShadow(r)+d
   const k=(1-Math.cos(theta)/Math.sqrt(r))/(r*Math.sin(theta))
   const step=Math.atan(1/r)/n
   let sum=0
   for(let i=0;i<=n;i++){
    const u=Math.tan(step*i)
    sum+=(i===0||i===n?1:i%2?4:2)*(1+u*u)/Math.sqrt(k*k-u*u+u*u*u)
   }
   const angles=fallPath(r,theta)
   near(angles.escape,sum*step/3,.00001)
   assert.equal(angles.near,angles.escape)
  }
 }
})

test('GPU ray tables stay finite and preserve both foreground and returning disk images',()=>{
 const paths=new FallPaths()
 for(const r of [270,12,3,1.5,1,.1,.01,.0003]){
  paths.update(r)
  const {data,width}=paths.curves.image
  assert.ok(data)
  assert.ok(data.every(value=>Number.isFinite(DataUtils.fromHalfFloat(value))))
  const index=Math.floor(width*.49)
  const angle=fallAngle((index+.5)/width,paths.shadow)
  const {near:front,escape}=fallPath(r,angle)
  const read=(key:number)=>DataUtils.fromHalfFloat(data[key])+DataUtils.fromHalfFloat(data[key+1])
  near(read(4*index),front,1e-5)
  near(read(4*index+2),escape,1e-5)
 }
 const {data,width,height}=paths.disk.image
 assert.ok(data)
 // A ray in the shadow can hit the near face at the observer's own
 // radius. An escaping ray with a turning point can hit it again.
 for(const offset of [-.04,.04,.22]){
  const r=12,theta=fallShadow(r)+offset
  const b=r*Math.sin(theta)/(1-Math.cos(theta)/Math.sqrt(r))
  const {near:front,escape}=fallPath(r,theta)
  for(const phi of offset<0?[0]:[0,escape-front]){
   const sweep=Math.min(front+phi,escape-phi)
   const x=(width-1)*b/(b+3),y=(height-1)*sweep*Math.hypot(1,1/b)/2.5
   const x0=Math.floor(x),y0=Math.floor(y),t=x-x0,h=y-y0
   const sample=(i:number,j:number)=>DataUtils.fromHalfFloat(data[j*width+i])
   const row=(j:number)=>(1-t)*sample(x0,j)+t*sample(x0+1,j)
   near(row(y0)*(1-h)+row(y0+1)*h,1/r,.00013)
  }
 }
 paths.curves.dispose()
 paths.disk.dispose()
})
