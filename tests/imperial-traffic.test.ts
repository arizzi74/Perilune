import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createServer} from 'vite'
import {convoyPose,ImperialTraffic,PassageLanes,throughAperture,regionalHull} from '../src/view/imperial-traffic'
import {convoyHull} from '../src/view/imperium/convoys'
import {linerFrame,linerSweep,shellRadius,solarPorts,halfBore,clearRadius,toBore} from '../src/sim/heighliner'
import {B} from '../src/sim/world'
import {Flight} from '../src/sim/flight'
import {inspectGeometry} from '../scripts/mesh-contact.mjs'
import {v,forward} from '../src/sim/math'

test('Holding lanes keep every convoy clear of the shell and adjacent traffic during the entire turn',()=>{
 for(let time=-600;time<3900;time+=26){
  const traffic:{position:T.Vector3,radius:number}[]=[]
  for(let i=0;i<6;i++)for(let wing=0;wing<3;wing++){
   const {position,velocity,attitude,scale}=convoyPose(i,time,wing)
   const next=convoyPose(i,time+.01,wing)
   const radius=1280*scale
   assert.ok(Math.hypot(position.x,position.y)>shellRadius+radius+1500)
   assert.equal(linerSweep(position,next.position,radius),'clear')
   assert.ok(velocity.length()<185&&velocity.length()>4)
   assert.ok(next.velocity.distanceTo(velocity)/.01<.5)
   assert.ok(next.position.sub(position).multiplyScalar(100).distanceTo(velocity)<.003)
   assert.ok(forward(attitude).dot(velocity.normalize())>.9999999)
   for(const other of traffic)assert.ok(other.position.distanceTo(position)>radius+other.radius)
   traffic.push({position,radius})
  }
 }
})

test('Each region has a distinct sealed hull with no coincident geometry or visible depth conflicts',()=>{
 for(const id of solarPorts)assert.equal(regionalHull(id),undefined)
 const styles=['ore','escort','works','transport'] as const
 assert.deepEqual((['arrakis','giedi','ix','caladan'] as const).map(regionalHull),styles)
 for(const style of styles)for(const small of [true,false]){
  const g=convoyHull(style,small),m=new T.MeshStandardMaterial({vertexColors:true})
  const root=new T.Group()
  root.add(new T.Mesh(g.hull,m),new T.Mesh(g.lights,m))
  if(g.wheel)for(const sign of [-1,1]){
   const rotor=new T.Mesh(g.wheel,m)
   rotor.position.set(sign*592,0,-207);rotor.rotation.z=sign*.53
   root.add(rotor)
  }
  const audit=inspectGeometry(root,2200)
  assert.equal(audit.coincident,0,style)
  assert.ok(audit.triangles<(small?410:3600))
  root.traverse(child=>{
   if(!(child instanceof T.Mesh))return
   const positions=child.geometry.getAttribute('position')
   const point=v()
   for(let i=0;i<positions.count;i++){
    point.fromBufferAttribute(positions,i).applyMatrix4(child.matrixWorld)
    assert.ok(point.length()<1280,style+' body must fit its clearance envelope')
   }
  })
 }
})

test('A tracked station stays visible beyond 24,000 km only along clear sightlines',async t=>{
 const vite=await createServer({optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,watch:null},appType:'custom'})
 t.after(()=>vite.close())
 const {visibleLiner}=await vite.ssrLoadModule('/src/view/heighliner.ts') as typeof import('../src/view/heighliner')
 for(const id of ['caladan','saturn'] as const){
  const f=new Flight(id),camera=new T.PerspectiveCamera()
  const frame=linerFrame(id,f.time)
  const {pole,r,b}=B[id]
  const lateral=v().crossVectors(frame.p,pole).normalize()
  const sightline=(point:T.Vector3)=>{
   f.s.p.copy(point)
   f.d.alt=point.length()-r
   camera.lookAt(frame.p.clone().sub(point))
  }
  sightline(frame.p.clone().setLength(r+410000))
  assert.ok(f.s.p.distanceTo(frame.p)>24e6)
  f.target=id
  assert.equal(visibleLiner(f,camera,true),undefined)
  f.liners.target=id
  assert.equal(visibleLiner(f,camera),undefined)
  assert.equal(visibleLiner(f,camera,true)?.id,id)
  camera.rotateY(Math.PI)
  assert.equal(visibleLiner(f,camera,true),undefined)
  sightline(frame.p.clone().negate())
  assert.equal(visibleLiner(f,camera,true),undefined)
  // Equatorial sightline passing between a giant's minor and major radii.
  sightline(lateral.clone().multiplyScalar(r+b).sub(frame.p))
  assert.equal(visibleLiner(f,camera,true),undefined)
  sightline(lateral.clone().multiplyScalar(r*2.15).sub(frame.p))
  assert.equal(visibleLiner(f,camera,true)?.id,id)
 }
})

test('An orbital telescope resolves traffic without moving the liner or the camera',()=>{
 const camera=new T.PerspectiveCamera(.06,1.8,29984500,30015500)
 camera.position.z=30e6
 const traffic=new ImperialTraffic()
 traffic.update('arrakis','ix',15,camera,false,true)
 assert.equal(traffic.group.visible,false)
 traffic.update('arrakis','ix',15,camera,false,true,undefined,0,true)
 assert.equal(camera.position.z,30e6)
 assert.ok(camera.near>29e6)
 assert.ok(camera.far>30e6)
 const works=traffic.group.children.filter(o=>o.visible&&o.name.endsWith('· works'))
 const count=works.reduce((sum,o)=>sum+(o.children[0] as T.InstancedMesh).count,0)
 assert.ok(count>=3&&count<50,'keep distinct arrivals without stacking hundreds of hulls')
})

test('Jump approach, high time acceleration and pilot handoff keep the same continuous convoy',async t=>{
 const vite=await createServer({optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,watch:null},appType:'custom'})
 t.after(()=>vite.close())
 Object.assign(globalThis,{matchMedia:()=>({matches:false})})
 t.after(()=>{Reflect.deleteProperty(globalThis,'matchMedia')})
 const {HeighlinerView}=await vite.ssrLoadModule('/src/view/heighliner.ts') as typeof import('../src/view/heighliner')
 const f=new Flight('earth','lighter')
 f.navigate('gate-jump','caladan')
 assert.ok(f.jump)
 while(f.jump)f.advance(.14)
 assert.equal(f.guidance?.rendezvous?.leg,'close')
 const view=new HeighlinerView(new T.DataTexture()),camera=new T.PerspectiveCamera(54,16/9)
 const matrix=new T.Matrix4()
 function traffic(){
  const points:T.Vector3[]=[]
  camera.quaternion.copy(f.s.q)
  view.update(f,linerFrame('caladan',f.time),camera,'low')
  const group=view.scene.getObjectByName('Imperial shipping lanes')!
  for(const batch of group.children){
   if(!batch.visible||!batch.children.length)continue
   const mesh=batch.children[0] as T.InstancedMesh
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix)
    const p=v().setFromMatrixPosition(matrix)
    if(Math.abs(p.z)<halfBore&&Math.hypot(p.x,p.y)<clearRadius)points.push(p)
   }
  }
  return points
 }
 function step(dt:number){
  const before=traffic().filter(p=>Math.abs(p.z)<7000)
  assert.ok(before.length>=3)
  f.advance(dt)
  const after=traffic()
  for(const p of before){
   p.z-=Math.sign(p.x)*1360*dt
   assert.ok(after.some(q=>q.distanceTo(p)<.01),'track the same freighter in the rotating bore')
  }
 }
 for(let i=0;i<8&&f.actualRate<=100;i++)f.advance(.15)
 assert.ok(f.actualRate>100)
 step(1/30)
 f.paused=true
 const paused=traffic()
 f.advance(.5)
 assert.deepEqual(traffic(),paused)
 f.paused=false
 for(let i=0;i<400&&f.ap&&f.distance>22002;i++)f.advance(.14)
 assert.ok(f.ap)
 for(let i=0;i<60&&f.ap;i++)step(.12)
 assert.ok(f.liners.pilot)
 step(1/30)
 const ships=traffic()
 assert.ok(f.chooseLiner('caladan',f.liners.links.caladan,'approach',.04))
 assert.deepEqual(traffic(),ships)
 const group=view.scene.getObjectByName('Imperial shipping lanes')!
 view.release()
 assert.ok(!view.active&&!group.visible&&group.children.every(o=>!o.visible))
 assert.deepEqual(traffic(),ships,'re-entering the volume restores all batches')
})

test('Ship reflections face the rim on both sides and survive the change of orbital frame',async t=>{
 const vite=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,watch:null},appType:'custom'})
 t.after(()=>vite.close())
 Object.assign(globalThis,{matchMedia:()=>({matches:false})})
 t.after(()=>{Reflect.deleteProperty(globalThis,'matchMedia')})
 const {HeighlinerView}=await vite.ssrLoadModule('/src/view/heighliner.ts') as typeof import('../src/view/heighliner')
 const f=new Flight('caladan','ornithopter')
 f.chooseLiner('caladan','arrakis','approach')
 const pilot=f.liners.pilot!,view=new HeighlinerView(new T.DataTexture()),camera=new T.PerspectiveCamera()
 const sample=(z:number)=>{
  pilot.p.z=z;pilot.crossed=z<0
  pilot.write(f.s,f.time)
  camera.quaternion.copy(f.s.q)
  view.update(f,linerFrame(pilot.here,f.time),camera,'low')
  const key=new T.DirectionalLight(0xfff8ef,4)
  key.position.set(1,1,1).setLength(48)
  const fill=new T.DirectionalLight(0xd0e0ff,.31)
  fill.position.set(-11,7,-18)
  const hemi=new T.HemisphereLight(0xb7d2f3,0x806860,z>=0?.66:.36)
  view.illuminate(key,fill,hemi)
  const inverse=f.s.q.clone().invert()
  assert.ok(Math.abs(key.position.length()-48)<1e-5,'preserve the player shadow frustum')
  const aim=fill.position.normalize().applyQuaternion(inverse)
  return {aim,main:key.position.normalize().applyQuaternion(inverse),power:fill.intensity,
   sky:hemi.color.clone().multiplyScalar(hemi.intensity),ambient:hemi.intensity}
 }
 const far=sample(210000),near=sample(32000),exit=sample(-22000)
 assert.equal(far.power,.31)
 assert.equal(far.ambient,.66)
 assert.ok(near.aim.z<-.8&&exit.aim.z>.8)
 assert.ok(near.power>far.power&&exit.power>far.power)
 const a=sample(.01),b=sample(-.01)
 assert.ok(a.aim.distanceTo(b.aim)<1e-4&&a.main.distanceTo(b.main)<1e-4)
 assert.ok(Math.abs(a.sky.b-b.sky.b)<1e-4&&Math.abs(a.sky.r-b.sky.r)<1e-4)
})

test('Both crossing schedules reserve the central fairway, clear the rims and stay apart through the turns',()=>{
 const lanes=new PassageLanes('arrakis','ix')
 for(const planet of [true,false])for(let t=-12;t<=26;t+=.67){
  const tracks:{p:T.Vector3,r:number}[]=[]
  for(const direction of [1,-1]){
   let inside=0
   for(let row=-11;row<=12;row++)for(let wing=0;wing<3;wing++){
    const craft=lanes.sample(direction,row,wing,t,planet)
    const next=lanes.sample(direction,row,wing,t+.0001,planet)
    const {position:p,velocity,attitude,scale}=craft
    const r=1280*scale,radial=Math.hypot(p.x,p.y)
    const step=next.position.clone().sub(p).multiplyScalar(10000)
    assert.ok(step.distanceTo(velocity)<.01)
    assert.ok(forward(attitude).dot(velocity.normalize())>.9999999)
    assert.ok(radial-r>2100)
    assert.notEqual(linerSweep(p,next.position,r),'wall')
    if(Math.abs(p.z)<halfBore+r){
     assert.ok(radial+r<clearRadius-600)
     inside++
    }
    for(const entry of tracks)if(Math.abs(entry.p.z-p.z)<2500)
     assert.ok(entry.p.distanceTo(p)>entry.r+r+550)
    tracks.push({p,r})
   }
   assert.ok(inside>=3,'both directions should always have a row in the bore')
  }
 }
})

test('A manually flown ship crossing a formation is given space on the low-detail route too',()=>{
 const lanes=new PassageLanes('arrakis','ix')
 const traffic=new ImperialTraffic(),camera=new T.PerspectiveCamera(88,1.77,135,32000)
 camera.position.z=22000
 const matrix=new T.Matrix4(),rotation=new T.Quaternion(),scale=v(),clearance=95
 for(const dir of [1,-1])for(let i=0;i<60;i++){
  const t=(i%20-10)*.46
  const player=lanes.sample(dir,0,i%3,t).position
  player.x+=750*Math.cos(i*.84)
  player.y+=800*Math.sin(i*.33)
  traffic.update('arrakis','ix',t,camera,false,true,player,clearance)
  const inside:{p:T.Vector3,r:number}[]=[]
  for(const group of traffic.group.children){
   if(!group.visible||!group.children.length)continue
   const mesh=group.children[0] as T.InstancedMesh
   assert.ok(mesh.count<=mesh.instanceMatrix.count)
   for(let j=0;j<mesh.count;j++){
    const p=v()
    mesh.getMatrixAt(j,matrix)
    matrix.decompose(p,rotation,scale)
    if(Math.abs(p.z)>halfBore)continue
    const r=1280*scale.x
    assert.ok(player.distanceTo(p)>clearance+r)
    for(const craft of inside)assert.ok(craft.p.distanceTo(p)>r+craft.r)
    inside.push({p,r})
   }
  }
  assert.ok(inside.length>=9)
 }
})

test('Outbound and inbound rows turn to meet the actual discs of both linked worlds',()=>{
 for(const [a,b] of [['arrakis','ix'],['arvon','saturn']] as const){
  const lanes=new PassageLanes(a,b)
  for(const dir of [1,-1])for(const side of [1,-1])for(let wing=0;wing<3;wing++){
   const id=side>0?a:b
   const planet=toBore(linerFrame(id,29114),v())
   if(side<0)planet.applyAxisAngle(v(0,1),Math.PI)
   const {position,velocity}=lanes.sample(dir,0,wing,-side*dir*110)
   const ray=planet.clone().sub(position)
   assert.ok(ray.dot(velocity)*side*dir<0)
   // After the turn the tangent intersects this planet, regardless of
   // its diameter, axial tilt, or which end is currently the local one.
   assert.ok(ray.cross(velocity.normalize()).length()<B[id].r*.68)
  }
 }
})

test('Traffic seen through the aperture keeps the same pose when the two ends of the gate change roles',()=>{
 assert.ok(throughAperture(v(0,0,22000),v(10000,0,-51000)))
 assert.ok(!throughAperture(v(0,0,22000),v(10000,0,-10000)))
 assert.ok(!throughAperture(v(0,0,22000),v(10000,0,12000)))
 const traffic=new ImperialTraffic()
 const camera=new T.PerspectiveCamera(70,1.8,130,32000)
 camera.position.set(17,9,65)
 const poses=()=>traffic.group.children.flatMap(group=>group.children.map(obj=>{
  const ship=obj as T.InstancedMesh
  return [group.name,ship.count,...ship.instanceMatrix.array.slice(0,ship.count*16)]
 }))
 traffic.update('arrakis','ix',12,camera,false,true)
 const before=poses()
 assert.equal(before.length,9) // two hull/light pairs per detail level, plus the Ix wheel
 assert.ok(before.some(row=>row[0]==='Imperial silhouettes · ore'&&Number(row[1])>0))
 assert.ok(before.some(row=>row[0]==='Imperial freight · works'&&Number(row[1])>0))
 traffic.update('ix','arrakis',12,camera,true,true)
 assert.deepEqual(poses(),before)
 traffic.update('ix','arrakis',12.15,camera,true,true)
 assert.notDeepEqual(poses(),before)
 traffic.update('mercury','earth',14,camera,false,false)
 assert.ok(traffic.group.children.every(o=>!o.visible))
})
