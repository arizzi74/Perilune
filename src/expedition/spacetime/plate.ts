import * as T from 'three'
import {chapter,type Chapter} from './catalog'
import vertexShader from '../../view/fold.vert?raw'
import sky from './sky.glsl?raw'
import film from './film.glsl?raw'

const art=import.meta.glob<string>('./scenes/*.glsl',{query:'?raw',import:'default',eager:true})
const memory='perilune.passage'

// The selection is purely optical. It is never a new jump destination
// or a change to the coordinate handoff, flight clock, speed or energy.
export class PassageChoice{
 selected?:Chapter
 constructor(){
  if(typeof location==='undefined')return
  const p=new URLSearchParams(location.search)
  try{this.selected=chapter(p.has('passage')?p.get('passage'):localStorage.getItem(memory))}catch{}
 }
 set(entry?:Chapter){
  this.selected=entry
  try{
   if(entry)localStorage.setItem(memory,entry.id)
   else localStorage.removeItem(memory)
  }catch{}
 }
}

export class PassagePlate{
 readonly scene=new T.Scene()
 private programs=new Map<Chapter,T.ShaderMaterial>()
 private quad?:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
 private uv=new T.Vector4()
 constructor(private noise:T.Texture){}
 prepare(entry:Chapter,u:number,aspect:number,pixels:number,quality:string,
    yaw=0,pitch=0,zoom=1,depart?:T.Texture,arrive?:T.Texture,pilot?:{x:number,y:number,w:number,q:T.Quaternion}){
  let material=this.programs.get(entry)
  if(!material){
   const code=art['./scenes/'+entry.id+'.glsl']
   if(!code)throw Error('Missing spacetime shader '+entry.id)
   material=new T.ShaderMaterial({
    name:'Spacetime · '+entry.concept,depthWrite:false,depthTest:false,
    uniforms:{grain:{value:this.noise},departure:{value:this.noise},destination:{value:this.noise},
     helm:{value:new T.Vector4()},attitude:{value:new T.Vector4()},
     look:{value:this.uv},shortSide:{value:1},aspect:{value:1},phase:{value:u},detail:{value:1}},
    vertexShader,fragmentShader:[sky,code,film].join('\n')
   })
   this.programs.set(entry,material)
  }
  if(!this.quad){
   this.quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
   this.quad.frustumCulled=false
   this.scene.add(this.quad)
  }else this.quad.material=material
  const vars=material.uniforms
  vars.phase.value=u;vars.aspect.value=aspect;vars.shortSide.value=pixels
  vars.detail.value=quality==='low'?0:quality==='photo'?2:1
  this.uv.set(yaw,pitch,zoom,depart?0:1)
  const q=pilot?.q
  vars.helm.value.set(pilot?.x??0,pilot?.y??0,pilot?.w??0,pilot?1:0)
  vars.attitude.value.set(q?.x??0,q?.y??0,q?.z??0,q?.w??1)
  vars.departure.value=depart??this.noise
  vars.destination.value=arrive??this.noise
  return this.scene
 }
}
