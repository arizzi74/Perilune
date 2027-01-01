import * as T from 'three'
import {Flight} from '../src/sim/flight'
import type {VehicleId} from '../src/sim/vehicles'
import type {View} from '../src/view/view'

// Produce selection thumbnails directly from the flight meshes.
// Load only from the development server, in a disposable browser context.
export async function portrait(view:View,id:VehicleId|'selene'){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
 renderer.setSize(1280,920)
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.toneMappingExposure=1.09
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-12.8,12.8,9.2,-9.2,.1,95)
 scene.environment=view.scene.environment
 scene.environmentIntensity=.94
 const light=new T.DirectionalLight(0xfffcf4,4.0)
 light.position.set(-11,21,14)
 light.castShadow=true
 Object.assign(light.shadow.camera,{near:1,far:68,left:-14,right:14,top:14,bottom:-14})
 light.shadow.camera.updateProjectionMatrix();light.shadow.mapSize.set(2048,2048)
 light.shadow.bias=-.0002;light.shadow.normalBias=.021
 const rim=new T.DirectionalLight(0xb1ddff,4.7)
 rim.position.set(6,7,-14)
 const side=new T.DirectionalLight(0xffd5aa,1.3)
 side.position.set(15,1,6)
 const mount=new T.Group()
 scene.add(mount,light,rim,side,new T.HemisphereLight(0xc5e2ff,0x7d89a4,1.32))
 const f=new Flight('earth',id==='selene'?'pl01':id)
 f.seleneLander=id==='selene'
 if(f.seleneLander){f.s.gear=1;f.s.gearDown=true}
 f.s.q.identity()
 mount.add(view.fleet.group)
 view.fleet.show(f,false,false,4)
 mount.rotation.y=id==='selene'?2.17:id==='viper'?2.23:id==='ornithopter'?2.61:id==='lighter'?2.26:id==='ixian'?2.33:id==='pl01'?1.:1.13
 mount.scale.setScalar((id==='selene'?16:20)/Math.max(f.s.spec.length,f.s.spec.beam))
 const pitch=id==='ornithopter'?.749:id==='lighter'?.373:id==='ixian'?.622:id==='starship'?.42:.56
 camera.position.set(0,39*Math.sin(pitch),39*Math.cos(pitch))
 camera.lookAt(0,0,0)
 camera.rotateZ(.09)
 renderer.render(scene,camera)
 const url=renderer.domElement.toDataURL('image/png')
 renderer.dispose();renderer.forceContextLoss()
 return url
}
