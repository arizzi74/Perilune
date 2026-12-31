import * as T from 'three'
import {smooth} from '../../sim/math'
import type {PadFrame,PadModel} from './contract'
import {Kit} from './pad-kit'
import {ServiceTower,mount,type Glint} from './pad-steel'
import {PadLight,glints} from './pad-light'
import {horizon,yard} from './pad-yard'
import {apron,coast} from './pad-land'
import {DeckSteam} from './pad-steam'

// All geometry and animation use the launch site's local metres. The
// ascent renderer owns the transformation into its floating origin.
export class LaunchPad implements PadModel{
 readonly root=new T.Group()
 private readonly light=new PadLight()
 private readonly tower:ServiceTower
 private readonly mount:T.Mesh
 private readonly yard:T.Mesh
 private readonly far:T.Mesh
 private readonly apron=apron(this.light)
 private readonly coast:T.Mesh
 private readonly steam:DeckSteam
 private readonly lamps:T.Mesh
 constructor(mobile:boolean){
  this.root.name='South Texas coast'
  const lights:Glint[]=[],steel=this.light.alloy
  this.tower=new ServiceTower(steel,lights,mobile)
  const base=new Kit()
  mount(base,lights,mobile)
  this.mount=base.mesh(steel,'Launch mount')
  this.yard=yard(steel,lights,mobile)
  this.far=horizon(steel,lights)
  this.coast=coast(this.light,mobile)
  this.steam=new DeckSteam(mobile,this.light)
  this.lamps=glints(lights,this.light)
  this.root.add(this.tower.group,this.mount,this.light.flood,this.lamps,this.yard,this.far,this.coast,this.apron,this.steam.group)
 }
 update(frame:PadFrame){
  const range=frame.camera.length()
  // Fade hardware into the flats before the weather layer takes over.
  // Ground tracking cameras retain the buildings throughout ascent.
  const visibility=1-smooth(frame.camera.y,2430,5840)
  this.light.alloy.opacity=this.apron.material.opacity=visibility
  const hardware=visibility>.002&&range<9600
  this.tower.group.visible=hardware;this.mount.visible=hardware
  this.yard.visible=hardware;this.far.visible=hardware
  this.apron.visible=hardware
  this.coast.visible=frame.camera.y<7900
  this.lamps.visible=range<4620
  this.tower.update(frame.time)
  this.light.update(frame)
  this.steam.update(frame)
 }
 dispose(){
  const materials=new Set<T.Material>()
  this.root.traverse(o=>{
   if(o instanceof T.Mesh){
    o.geometry.dispose()
    if(Array.isArray(o.material))o.material.forEach(m=>materials.add(m))
    else materials.add(o.material)
   }
  })
  for(const mat of materials)mat.dispose()
  this.light.noise.dispose();this.light.flood.dispose()
  this.root.clear()
 }
}
