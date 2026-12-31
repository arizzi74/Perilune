import '../scripts/terrain'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {RAD,TAU,v,pole} from '../src/sim/math'
import {AU,B,Ephemeris,LIGHT_YEAR,circular} from '../src/sim/world'
import {emitterLight,shadowCasters} from '../src/sim/eclipse'
import {vehicleIds} from '../src/sim/vehicles'
import {Flight} from '../src/sim/flight'
import {JUNCTION} from '../src/sim/warp'
import {validMapJump} from '../src/sim/map-jump'
import {saturnBandAt,saturnRingRisk} from '../src/sim/saturn-rings'
import {sampleIce,coverage,ringPole,radialFrame,angularRate} from '../src/expedition/environment/ice'
import {passRock,beltPass,beltRock,trackOrbit,resonances,nearbyRock,perTrack,beltTracks} from '../src/expedition/environment/belt'
import {cloudAxes,flightCamera,galacticCenter,cloudIds,clouds} from '../src/expedition/environment/routes'
import {toInertial,SUN} from '../src/expedition/galaxy/spatial'
import {readNucleus} from '../src/expedition/environment/comet'
import {cometJets} from '../src/expedition/environment/jets'
import {fluxRatio,planetShadows,stellarAppearance} from '../src/expedition/environment/stars'
import {ensureGalaxyBody} from '../src/expedition/galaxy/install'

function patch(radius:number,angle=0,altitude=0,time=0){
 const points=new Map<number,{x:number,y:number,z:number,size:number}>()
 sampleIce(radius,angle,altitude,time,true,(x,y,z,size,key)=>points.set(key,{x,y,z,size}))
 return points
}

test('The A, B and C rings share their advisory boundaries and named gaps with the local ice field',()=>{
 const populations=[83500,106200,125268].map(r=>patch(1000*r))
 assert.ok(populations[1].size>populations[2].size)
 assert.ok(populations[2].size>populations[0].size)
 for(const field of populations){
  assert.ok(field.size>1000)
  assert.ok([...field.values()].every(p=>Math.abs(p.y)<6.23&&p.size>0&&p.size<=6.4))
 }
 for(const r of [72000,77783,87413,88691,90210,120000,133540,136500,138000]){
  assert.equal(coverage(1000*r),0)
  assert.equal(patch(1000*r).size,0)
 }
 for(const r of [77877,87510,88710]){
  assert.equal(saturnBandAt(r)?.name,'C')
  assert.ok(patch(1000*r).size>500)
 }
 assert.equal(patch(125268000,0,1807).size,0)
})

test('Circular ice tracks preserve their identities across 2π and shear at the local J2 rate',()=>{
 const radius=125268000,t=45208,angle=.414
 const dt=83
 const a=patch(radius,angle,0,t)
 const b=patch(radius,angle+dt*angularRate(radius)-TAU,0,t+dt)
 let matched=0
 for(const [id,p] of a){
  const q=b.get(id)
  if(!q||Math.abs(p.x)<20)continue
  matched++
  const r=Math.hypot(radius+p.x,p.z)
  const expected=(angularRate(r)-angularRate(radius))*dt*r
  assert.ok(Math.abs((q.z-p.z)-expected)<.00002)
 }
 assert.ok(matched>2300)
 assert.ok(angularRate(radius+90000)<angularRate(radius))
 assert.ok(Math.abs(angularRate(radius)*radius-circular(B.saturn,radius))<1e-8)
})

test('A ring review uses a standard equatorial jump and coasts inside the visible ice layer',()=>{
 const f=new Flight('earth')
 f.navigate('warp','saturn',65000,0)
 assert.ok(f.jump)
 for(let i=0;i<60&&f.jump;i++)f.advance(.143)
 assert.equal(f.s.primary,'saturn')
 assert.equal(saturnRingRisk(f.s.p,f.s.u)?.band,'A')
 for(let i=0;i<120;i++)f.advance(.25)
 const frame=radialFrame(f.s.p)
 assert.equal(saturnBandAt(frame.radius/1000)?.name,'A')
 assert.ok(Math.abs(frame.altitude)<10)
 assert.ok(Math.abs(frame.east.dot(ringPole))<1e-12)
 assert.ok(frame.east.dot(f.s.u)>17000)
 assert.ok(!f.s.destroyed)
})

test('Two million circular main-belt objects stay spatially sparse and avoid the modeled Kirkwood gaps',()=>{
 assert.equal(perTrack*beltTracks,2097152)
 let previous=0
 for(let row=0;row<beltTracks;row++){
  const track=trackOrbit(row)
  assert.ok(track.r>2.2*AU&&track.r<3.2*AU)
  assert.ok(track.r-previous>770000)
  previous=track.r
  for(const gap of resonances)assert.ok(Math.abs(track.r-gap.center)>=gap.strength*gap.extent)
  if(row%29)continue
  const t=68912*row,slot=row%perTrack
  const rock=beltRock(track,slot,t)
  const other=beltRock(track,slot+1,t)
  assert.ok(rock.p.distanceTo(other.p)>8e9)
  assert.ok(Math.abs(rock.p.length()-track.r)<.0005)
  assert.ok(Math.abs(rock.u.length()-circular(B.sun,track.r))<1e-8)
  const near=nearbyRock(rock.p.clone().addScaledVector(rock.n,4300),t)
  assert.equal(near?.key,rock.key)
  assert.equal(nearbyRock(rock.p.clone().addScaledVector(rock.n,222000),t),undefined)
 }
 assert.equal(nearbyRock(v(AU),0),undefined)
 assert.equal(nearbyRock(v(5.2*AU),0),undefined)
})

test('Every vehicle can preview and complete an ordinary Sun-centered insertion by the flyby rock',()=>{
 for(const id of vehicleIds){
  const f=new Flight('earth',id),time=f.time+JUNCTION,point=beltPass(time)
  assert.equal(f.s.vehicle,id)
  const reference=passRock(time)
  assert.ok(point.p.distanceTo(reference.p)>3.9*reference.radius)
  assert.ok(Math.abs(point.u.distanceTo(reference.u)-10.7)<.01)
  assert.ok(validMapJump(point,f.e,time,id))
  f.navigate('warp',point.target,undefined,undefined,point)
  assert.ok(f.jump,id)
  for(let i=0;i<70&&f.jump;i++)f.advance(.133)
  assert.equal(f.s.primary,'sun')
  assert.equal(f.s.vehicle,id)
  assert.ok(!f.s.destroyed)
  const arrived=nearbyRock(f.s.p,f.time)
  assert.equal(arrived?.key,reference.key)
  assert.ok(arrived!.p.distanceTo(f.s.p)>5000)
  f.setRate(100)
  for(let i=0;i<10;i++)f.advance(.143)
  const later=passRock(f.time)
  assert.ok(later.p.distanceTo(f.s.p)>3*later.radius)
  assert.ok(later.p.distanceTo(f.s.p)<8000)
 }
})

test('Chart locations and local camera axes point to the same inertial Messier fields',()=>{
 for(const id of cloudIds){
  const {distance,ra,dec}=clouds[id]
  const chart=galacticCenter(id),ray=pole(ra,dec)
  assert.ok(Math.abs(chart.distanceTo(SUN)-distance)<1e-8)
  assert.ok(toInertial(chart).divideScalar(distance*LIGHT_YEAR).distanceTo(ray)<1e-12)
  const {x,y,z}=cloudAxes(id)
  assert.ok(z.dot(ray)<-.999999999)
  assert.ok(x.clone().cross(y).distanceTo(z)<1e-12)
  assert.ok(y.y>0)
  for(const other of [true,false]){
   const camera=flightCamera(id,.463,{yaw:.273,pitch:.2,other})
   const offset=v(.15,.202,-.241)
   const moved=flightCamera(id,.463,{yaw:.273,pitch:.2,other,offset})
   assert.ok(moved.eye.sub(camera.eye).distanceTo(offset)<1e-10)
   assert.ok(moved.forward.distanceTo(camera.forward)<1e-12)
   assert.ok(moved.right.cross(moved.up).dot(moved.forward)<-.999999999)
  }
 }
})

test('67P retains its kilometre-scale OSIRIS plates and dust sources on the irregular nucleus',()=>{
 const buffer=readFileSync(new URL('../src/expedition/environment/shap5.bin',import.meta.url))
 const geometry=readNucleus(buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength))
 const positions=geometry.getAttribute('position'),index=geometry.index!
 assert.equal(positions.count,24877)
 assert.equal(index.count,3*49748)
 const a=v(),b=v(),c=v()
 let volume=0
 for(let i=0;i<index.count;i+=3){
  a.fromBufferAttribute(positions,index.getX(i))
  b.fromBufferAttribute(positions,index.getX(i+1))
  c.fromBufferAttribute(positions,index.getX(i+2))
  volume+=a.dot(b.cross(c))/6
 }
 assert.ok(volume>18&&volume<20)
 geometry.computeBoundingBox()
 const size=geometry.boundingBox!.getSize(v())
 assert.ok(size.x>4.7&&size.x<5.1&&size.y>3&&size.z>3)
 assert.throws(()=>readNucleus(new ArrayBuffer(23)))
 const jets=cometJets(geometry)
 const origins=jets.geometry.getAttribute('position'),directions=jets.geometry.getAttribute('outflow')
 assert.ok(origins.count>10000&&origins.count===directions.count)
 for(let i=0;i<origins.count;i+=997){
  const o=v().fromBufferAttribute(origins,i),d=v().fromBufferAttribute(directions,i)
  let gap=Infinity
  for(let j=0;j<positions.count;j++)gap=Math.min(gap,a.fromBufferAttribute(positions,j).distanceToSquared(o))
  assert.ok(gap<.071**2)
  assert.ok(d.length()>2.3&&d.length()<4.25)
 }
 jets.geometry.dispose()
 jets.material.dispose()
 geometry.dispose()
})

test('A cool white dwarf and a hot main sequence star retain their spectral classes',()=>{
 for(const id of ['mw200a','mw6199a'])assert.ok(ensureGalaxyBody(id))
 const cool=stellarAppearance('mw200a'),hot=stellarAppearance('mw6199a'),red=stellarAppearance('betelgeuse')
 assert.ok(cool.temperature<10000&&cool.kind===2)
 assert.ok(hot.temperature>16000&&hot.kind===0)
 assert.ok(red.kind===1&&red.tint.x>red.tint.z)
 assert.ok(hot.tint.x<hot.tint.z)
 assert.equal(stellarAppearance('siriusb').kind,2)
 const ratio=fluxRatio('siriusa','siriusb',.1,.001)
 assert.ok(Math.abs(ratio*fluxRatio('siriusb','siriusa',.001,.1)-1)<1e-12)
})

test('A circumbinary planet retains light from the foreground star in both mutual eclipses',()=>{
 assert.ok(ensureGalaxyBody('mw1r1'))
 const e=new Ephemeris(),id='mw1r1',a='mw1a',b='mw1b'
 assert.deepEqual(shadowCasters(e,'betelgeuse',v()),{bodies:[],width:0,inverse:0})
 assert.ok(ensureGalaxyBody('mw18r1'))
 e.at(1296)
 const light=emitterLight(e,e.get('mw18r1').p,'mw18a','mw18r1')
 assert.ok(light>.21&&light<.23)
 for(const [t,front,back] of [[41082,a,b],[94027,b,a]] as const){
  e.at(t)
  const p=e.get(id).p,dir=e.sunDir(id)
  const pair=planetShadows(e,id,dir)
  assert.deepEqual(pair.bodies,[front])
  assert.equal(pair.split,front===b?1:0)
  assert.equal(emitterLight(e,p,front,id),1)
  assert.equal(emitterLight(e,p,back,id),0)
  const {weight,direction}=pair.secondary!
  assert.ok(weight>0&&weight<1)
  assert.ok(direction.angleTo(dir)<.03)
  // A ship on the far side is in shadow even while the substellar
  // point sees an unobscured, luminous foreground star.
  const ship=p.clone().addScaledVector(dir,-2*B[id].r)
  assert.equal(emitterLight(e,ship,front),0)
  assert.equal(emitterLight(e,ship,back),0)
 }
})

test('A smaller foreground disk transits Kepler-16 A, then disappears behind it',()=>{
 const e=new Ephemeris()
 for(const [t,near] of [[1050000,'k16dwarf'],[3566400,'k16a']] as const){
  // The Kepler-16 ephemeris is analytic and independent of the Sol integrator.
  e.time=t
  const eye=e.get('kepler16b').p.clone().addScaledVector(e.sunDir('kepler16b'),2*B.kepler16b.r)
  const da=e.get('k16a').p.distanceTo(eye),db=e.get('k16dwarf').p.distanceTo(eye)
  assert.ok(B.k16a.r/da>B.k16dwarf.r/db)
  assert.equal(da<db?'k16a':'k16dwarf',near)
  assert.equal(emitterLight(e,eye,near),1)
  if(near==='k16a')assert.equal(emitterLight(e,eye,'k16dwarf'),0)
  else assert.ok(Math.abs(emitterLight(e,eye,'k16a')-.77564)<.0001)
 }
})

test('Both stellar disks project onto the Finisio d sky at their topocentric locations',()=>{
 const id='mw51705241857w3'
 assert.ok(ensureGalaxyBody(id))
 const e=new Ephemeris()
 e.time=26000
 const lat=-81.1*RAD,lon=-72.41*RAD,{x,y,z}=e.axes(id)
 const axis=x.multiplyScalar(Math.cos(lat)*Math.cos(lon)).addScaledVector(y,Math.sin(lat))
  .addScaledVector(z,Math.cos(lat)*Math.sin(lon))
 const eye=axis.clone().multiplyScalar(1+745/B[id].r)
 const pos=e.get(id).p.clone().addScaledVector(eye,B[id].r)
 const dir=e.sunDir(id),pair=planetShadows(e,id,dir)
 assert.deepEqual(pair.bodies,[])
 assert.ok(pair.secondary)
 for(const [star,light,geometry] of [['mw51705241857a',dir,pair],['mw51705241857b',pair.secondary.direction,pair.secondary]] as const){
  const ray=light.clone().addScaledVector(eye,-geometry.inverse)
  const actual=e.get(star).p.clone().sub(pos)
  assert.ok(Math.abs(geometry.width/ray.length()-B[star].r/actual.length())<1e-12)
  assert.ok(actual.normalize().distanceTo(ray.normalize())<1e-10)
  const elevation=Math.asin(axis.dot(actual))/RAD
  assert.ok(elevation>1&&elevation<5)
 }
 assert.ok(dir.angleTo(pair.secondary.direction)>1.1*RAD)
})
