import {radioFrame} from './radio'
import * as T from 'three'
import {type Flight} from '../../sim/flight'
import {smooth} from '../../sim/math'
import {ContactScene,contactKey} from './contact'
import {isContact} from './model'

// A physical foreground at the far end of a fold must be drawn into the
// arrival camera, before the optical boundary distorts either image.
export class CityPlate{
 readonly scene=new T.Scene()
 readonly city=new ContactScene()
 private fill=new T.DirectionalLight(0x50eaff,2.45)
 constructor(){
  const key=new T.DirectionalLight(0xffe6bc,3.7)
  key.position.fromArray(contactKey).multiplyScalar(44)
  const ambient=new T.HemisphereLight(0xa6c8ff,0x5b4f7f,.48)
  this.scene.add(key,key.target,this.fill,this.fill.target,ambient,this.city.group)
 }
 update(f:Flight,low:boolean,arrival=false){
  const d=f.s.deep
  if(!d||!isContact(d.id)){this.city.group.visible=false;return}
  this.fill.position.fromArray(d.focus).multiplyScalar(44).addScaledVector(new T.Vector3(...contactKey),-12)
  const offset=new T.Vector3(...d.local).negate()
  const signal=radioFrame(d,f.time)?.intensity??0
  const phase=d.answer===undefined?0:smooth(f.time-d.answer,0,12)
  this.city.update({offset,time:arrival?0:f.time-(d.entered??0),phase,signal,distance:offset.length(),mobile:low})
  return this.scene
 }
}
