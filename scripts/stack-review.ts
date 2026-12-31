import * as T from 'three'
import {LaunchStack,stackViews} from '../src/expedition/ascent/stack'
import {LaunchPhysics} from '../src/expedition/ascent/physics'
import {v} from '../src/sim/math'

type V3=[number,number,number]
type Take=[number,V3,V3,number]|[number,keyof typeof stackViews]
const takes:Record<string,Take>={
 deck:[-7,[34,21,85],[0,0,25],70],
 tower:[-4,[110,90,-16],[0,0,32],55],
 hotring:[-5,[6,13,16],[0,0,27],45],
 grid:[-6,[-11,-6,19],[-2,-1,30],49],
 base:[-8,[4,5,109],[0,0,97],47],
 ignite:[-1,[6,12,108],[0,0,98],49],
 rising:[7,[87,-111,89],[0,0,52],58],
 lift:[11,[17,23,126],[0,0,102],54],
 sound:[46,[123,170,93],[0,0,65],51],
 above:[99,[-135,-163,68],[0,0,86],63],
 hot:[141.78,[41,18,24],[0,0,31],54],
 release:[143.33,[23,56,4],[0,0,33],51],
 coast:[146.75,[97,93,-85],[0,0,64],55],
 ship:[201,[58,87,-21],[0,0,38],58],
 bells:[266,[15,21,44],[0,0,23],46],
 down:[-3,'down'],up:[-3,'up'],interstage:[-5,'interstage'],
 split:[143.4,'interstage'],boost:[34,'down'],turn:[144.1,'down'],
}
export function review(mobile:boolean){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const renderer=new T.WebGLRenderer({antialias:true,stencil:false})
 const [w,h]=mobile?[630,1050]:[1060,730]
 camera.aspect=w/h;camera.near=.04;camera.far=3500
 renderer.setSize(w,h)
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04
 const sky=new T.HemisphereLight(0xb7d2f3,0x9a8f81,1.18)
 const lamp=new T.DirectionalLight(0xfff0de,4)
 const rim=new T.DirectionalLight(0xa6c9ff,.45)
 const sun=v(.71,.39,-.52).normalize()
 lamp.position.copy(sun);rim.position.copy(sun).negate()
 const data=new Uint8Array(256*128*4)
 for(let y=0;y<128;y++)for(let x=0;x<256;x++){
  const k=(y*256+x)*4,d=y/128
  const c=d<.39?.47+.15*Math.sin(x*.17+y*.3):d<.414?.8:d<.75?.062:.11
  data[k]=158*c;data[k+1]=205*c;data[k+2]=240*c;data[k+3]=255
 }
 const env=new T.DataTexture(data,256,128,T.RGBAFormat)
 env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true
 scene.environment=env;scene.environmentIntensity=.65
 const stack=new LaunchStack(mobile)
 scene.add(stack.ship,stack.booster,sky,lamp,rim)
 function draw(id:string){
  const shot=takes[id]
  const f=new LaunchPhysics()
  f.advance(shot[0]+10)
  const local=f.q.clone().invert()
  const b=f.booster
  stack.booster.position.copy(b.p).sub(f.p).applyQuaternion(local)
  stack.booster.quaternion.copy(local).multiply(b.q)
  stack.booster.visible=b.alt>0
  if(typeof shot[1]==='string'){
   const mount=stackViews[shot[1]],stage=stack[mount.stage]
   camera.position.copy(stage.localToWorld(mount.eye.clone()))
   camera.up.copy(mount.up).applyQuaternion(stage.quaternion)
   camera.lookAt(stage.localToWorld(mount.target.clone()))
   camera.fov=mount.fov
  }else{
   camera.position.set(...shot[1])
   camera.up.set(0,0,-1);camera.lookAt(v(...shot[2]!))
   camera.fov=shot[3]!*(mobile?1.15:1)
  }
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  stack.update({time:f.time,dt:.05,alt:f.alt,boosterAlt:b.alt,throttle:f.throttle,
   boosterThrottle:b.throttle,separated:f.separated,separationTime:f.separatedAt,hotAt:f.hotAt,
   camera,sun,mach:f.mach,dynamicPressure:f.dynamicPressure})
  scene.background=new T.Color(f.alt>45000?0x081020:f.alt>15000?0x173b60:0x76a1c8)
  renderer.render(scene,camera)
  const image=renderer.domElement.toDataURL('image/jpeg',.952)
  return {image,gl:renderer.getContext().getError(),alt:Math.round(f.alt),time:Math.round(f.time*100)/100,
   calls:renderer.info.render.calls,tris:renderer.info.render.triangles}
 }
 const finish=()=>{
  stack.dispose();env.dispose()
  renderer.dispose()
  const memory={...renderer.info.memory}
  return memory
 }
 return {names:Object.keys(takes),draw,finish}
}
