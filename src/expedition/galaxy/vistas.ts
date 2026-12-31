import type {Controls} from '../../ui/controls'
import type {Rig} from '../../view/rig'
import {Flight} from '../../sim/flight'
import {B,circular} from '../../sim/world'
import {Q,RAD,orient,right,tangent,up,v} from '../../sim/math'
import {ensureGalaxyBody} from './install'
import {inertialDirection,position} from './spatial'

const views=[
 {id:'finisio',address:51705241857,body:'mw51705241857w3',name:'Finisio d',title:'The dust lanes',
  description:'Look toward the center of the Milky Way from a planet orbiting two stars in the local arm.',
  epoch:32000,fov:56,roll:-23,tilt:-12,radii:2.6,shift:9,x:.37,y:.53,scale:.27,course:26},
 {id:'bulge',address:30149651658,body:'mw30149651658w4',name:'Zeisdia e',title:'The inner galaxy',
  description:'See the amber light of the central bulge through clouds of dust from just inside a spiral arm.',
  epoch:44000,fov:74,roll:23,tilt:9,radii:2.3,shift:13,x:.65,y:.49,scale:.25,course:-37},
 {id:'halo',address:65154744332,body:'mw65154744332w3',name:'Shaisyn d',title:'Above the disk',
  description:'Look down on the curving spiral arms from 9,774 light-years above the Galactic plane.',
  epoch:20000,fov:86,roll:-12,tilt:11,radii:1.75,shift:14,x:.31,y:.58,scale:.19,course:17},
 {id:'rim',address:58333647884,body:'mw58333647884w3',name:'Zeotor d',title:'The outer rim',
  description:'Watch the narrow band of starlight rise over an ice world 48,000 light-years from the center.',
  epoch:300000,fov:37,roll:-16,tilt:-10,radii:2.6,shift:5,x:.68,y:.49,scale:.23,course:22}
] as const
const base=import.meta.env?.BASE_URL??'./'
export const vistas=views.map(view=>({...view,image:base+'explore/sky/'+view.id+'.webp',photo:'sky/'+view.id}))
export type VistaId=typeof views[number]['id']

// These are ordinary circular orbits. The camera points from the star's
// position on the chart toward the Galactic center, independently of
// the pilot's prograde attitude. No special flight mode runs afterwards.
export function placeVista(f:Flight,rig:Rig,id:string){
 const view=vistas.find(item=>item.id===id)
 if(!view||!ensureGalaxyBody(view.body))return false
 const forward=inertialDirection(position(view.address)).normalize().negate()
 const q=orient(forward,inertialDirection(v(0,1))).multiply(new Q().setFromAxisAngle(v(0,0,1),view.roll*RAD))
 const elevation=Math.asin(1/view.radii)+view.shift*RAD
 const radial=up(q).applyAxisAngle(forward,view.tilt*RAD).multiplyScalar(Math.sin(elevation)).addScaledVector(forward,-Math.cos(elevation))
 const course=tangent(right(q),radial).applyAxisAngle(radial,view.course*RAD)
 const planet=B[view.body],r=planet.r*view.radii
 // Use the ordinary checkpoint path so orbit phase, elapsed time and
 // the primary all refer to this placement, including after a restart.
 const seed=new Flight()
 seed.reset(view.body,'pl01',view.epoch)
 seed.s.place(view.body,radial.clone().multiplyScalar(r),course.clone().multiplyScalar(circular(planet,r)),orient(course,radial))
 if(!f.resumeSnapshot(seed.snapshot()))return false
 f.paused=false
 rig.frameOrbit(f,q,view)
 return true
}
export function startVista(c:Controls,id:string){
 if(!vistas.some(view=>view.id===id))return false
 c.exp.close()
 c.prepareOverlay()
 c.computer.reset()
 if(!placeVista(c.f,c.hud.view.rig,id))return false
 c.displayedEnd=false
 c.hud.update(true)
 return true
}
