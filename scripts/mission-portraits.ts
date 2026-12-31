import * as T from 'three'
import {StationModel} from '../src/expedition/fleet/stations'
import {isStation} from '../src/expedition/fleet/orbit'
import {Fleet} from '../src/view/fleet'
import {Shuttle} from '../src/view/shuttle'
import {Flight} from '../src/sim/flight'
import {vehicleIds} from '../src/sim/vehicles'

const gl=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
gl.toneMapping=T.ACESFilmicToneMapping
gl.toneMappingExposure=1.02
gl.shadowMap.enabled=true
gl.shadowMap.type=T.PCFShadowMap
const shipyard=new T.Scene(),camera=new T.OrthographicCamera(-12,12,8,-8,.1,95)
const key=new T.DirectionalLight(0xfff6df,4.2),rim=new T.DirectionalLight(0x99ccff,4.2)
key.position.set(-11,21,14);rim.position.set(6,7,-14);key.castShadow=true
Object.assign(key.shadow.camera,{near:1,far:68,left:-14,right:14,top:14,bottom:-14})
key.shadow.camera.updateProjectionMatrix();key.shadow.mapSize.set(2048,2048)
key.shadow.bias=-.0002;key.shadow.normalBias=.023
const side=new T.DirectionalLight(0xffd5ab,1.34)
side.position.set(15,1,6)
const mount=new T.Group()
shipyard.add(mount,key,rim,side,new T.HemisphereLight(0xc5e2ff,0x8293aa,1.79))
const fleet=new Fleet(new Shuttle())
export function preview(id:string){
 const station=isStation(id)
 mount.clear()
 if(station){
  const model=new StationModel(id)
  mount.add(model.group)
  mount.rotation.set(id==='wheel'?.14:0,id==='wheel'?.76:id==='gateway'?.67:.43,id==='wheel'?0:-.05)
  mount.scale.setScalar(id==='wheel'?.112:id==='iss'?.169:.375)
 }else{
  const ship=vehicleIds.find(v=>v===id)
  if(!ship)throw Error('Unknown vehicle '+id)
  const f=new Flight('earth',ship)
  f.s.q.identity()
  fleet.show(f,false,false,4)
  mount.add(fleet.group)
  mount.rotation.set(0,id==='eagle'?.81:id==='asterion'?-.99:1.04,id==='eagle'?-.27:0)
  mount.scale.setScalar(17.6/Math.max(f.s.spec.length,f.s.spec.beam*1.04))
 }
 const pitch=station?(id==='gateway'?.35:.23):.51
 camera.position.set(0,39*Math.sin(pitch),39*Math.cos(pitch))
 camera.lookAt(0,0,0);camera.rotateZ(station?.22:.09)
 gl.setSize(1200,800,false)
 gl.render(shipyard,camera)
 return gl.domElement.toDataURL('image/png')
}
