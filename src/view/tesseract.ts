import * as T from 'three'
import {Tesseract,hyperEdges,hyperFaces,projectTesseract} from '../sim/tesseract'
import {clamp,mix,seeded,smooth,v} from '../sim/math'
import {assets,Textures} from './assets'
import type {Rig} from './rig'
import beamVert from './tesseract-beam.vert?raw'
import beamFrag from './tesseract-beam.frag?raw'
import echoFrag from './tesseract-echo.frag?raw'
import skyFrag from './tesseract-sky.frag?raw'
import compositeFrag from './tesseract-film.frag?raw'
import paneVert from './tesseract-pane.vert?raw'
import paneFrag from './tesseract-pane.frag?raw'
import fiberVert from './tesseract-fiber.vert?raw'
import fiberFrag from './tesseract-fiber.frag?raw'
import sparkVert from './tesseract-spark.vert?raw'
import sparkFrag from './tesseract-spark.frag?raw'

const quadVertex=`varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,1.,1.);}`
export type Gallery={camera:T.PerspectiveCamera,scene:T.Scene,film:T.Scene,width:number,height:number,ease:number,light:boolean}
const flat=new T.PlaneGeometry(2,2)
type Uniforms=Record<string,T.IUniform>
type Triple=[number,number,number]
type Indices=[number,number,number,number]
const instance=(data:number[],size:number)=>new T.InstancedBufferAttribute(new Float32Array(data),size)
const field=(template:T.BufferGeometry)=>{
 const g=new T.InstancedBufferGeometry()
 g.index=template.index
 for(const [key,attr] of Object.entries(template.attributes))g.setAttribute(key,attr)
 return g
}

// All concentric galleries are in world space. The camera moves through
// their open cells during the transition and orbits the projection inside.
function galleries(uniforms:Uniforms,projected=false){
 const begin:number[]=[],end:number[]=[],kind:number[]=[],nodes:number[]=[]
 const rand=seeded(projected?991:245),box=field(new T.BoxGeometry())
 // Put optional detail last so mobile GPUs can draw a smaller prefix of
 // the exact same gallery, without reallocating buffers or moving a node.
 const fineA:number[]=[],fineB:number[]=[],fineKind:number[]=[]
 const rail=(a:Triple,b:Triple,width:number,tint:number,light:number,ids?:Indices,fine=false)=>{
  if(fine){
   fineA.push(...a);fineB.push(...b);fineKind.push(width,tint,light,rand())
   return
  }
  begin.push(...a);end.push(...b)
  kind.push(width,tint,light,rand())
  if(ids)nodes.push(...ids)
 }
 if(projected){
  for(const [a,b,axis] of hyperEdges){
   // The primary twelve edges at either W sign and the eight joining
   // struts always meet at the same transformed vertices.
   const cross=axis===1?2:1,quad:Indices=[a,b,a^cross,b^cross]
   const tint=axis===8?.35:a&8?.06:.94
   rail([0,0,0],[0,1,0],.065,tint,1.4,quad)
   for(const s of [-1,1]){
    rail([0,0,s*.057],[0,1,s*.057],.011,tint,.96,quad)
    rail([s*.023,0,0],[s*.023,1,0],.009,tint,.9,quad)
   }
   for(const j of [0,.063,.906,.969]){
    rail([0,j,0],[0,j+.031,0],.12,tint,.67,quad)
   }
  }
  for(const face of hyperFaces){
   const tint=(face[0]&8)?.1:.78
   // Filaments sheet across the sides of each 4D cell. Leave the
   // middle of each pane open so its projected depth remains readable.
   for(const s of [0,1])for(let n=0;n<9;n++){
    const u=s+(s?-1:1)*(.032+.154*((n+rand()*.45)/9)**1.85)
    const w=rand()**3
    rail([u,0,0],[u,1,0],.0018+.003*w,tint,.25+.45*rand(),face)
   }
  }
  box.setAttribute('corners',instance(nodes,4))
 }else{
  const side=9
  // Leave the entire camera orbit hollow. Even the nearest offset
  // strands lie beyond it, including on a user-controlled polar orbit.
  const grid=(i:number)=>(i+.5)*side+Math.sign(i+.5)*4.65
  // The three perpendicular sets of beams share the same intersections.
  // Unequal offsets and lengths break up the repeating perspective.
  for(let axis=0;axis<3;axis++)for(let i=-5;i<5;i++)for(let j=-5;j<5;j++){
   const point=(a:number,b:number,z:number):Triple=>{
    const p:Triple=[0,0,0]
    p[axis]=z;p[(axis+1)%3]=grid(i)+a;p[(axis+2)%3]=grid(j)+b
    return p
   }
   const rear=axis===2?72:62
   const post=(x:number,y:number,d:number,t:number,l:number,fine=false)=>rail(point(x,y,-52),point(x,y,rear),d,t,l,undefined,fine)
   const range=Math.max(Math.abs(i+.5),Math.abs(j+.5))
   const tint=rand()<.77?.05+rand()*.22:.75+.25*rand()
   const light=.18+.49*rand()
   post(0,0,.91,tint,light)
   for(const sign of [-1,1]){
    post(sign*.71,.01,.19,tint,.88,range>=3)
    post(.32,sign*.77,.32,tint,.41,range>=2)
   }
   const count=range<1?68:range<2?32:range<3?15:6
   for(let r=0;r<count;r++){
    const mirror=rand()<.5
    const a=(rand()>.5?1:-1)*(.82+rand()**2*1.78)
    const b=(rand()-.5)*(r%5===0?2.3:.87)
    const w=r%6===0?.125+rand()*.15:.005+.048*rand()**3
    post(mirror?b:a,mirror?a:b,w,rand()>.89?1-tint:tint,.18+rand()*.75,r%3!==0||range>=3)
   }
   if(range>=3)continue
   for(let k=-4;k<6;k++){
    const z=grid(k)
    const distant=Math.abs(k+.5)>=2||range>=2
    for(const dir of [-1,1]){
     const z0=z+dir*.72
     // Abutments cast a dark silhouette against the distant threads.
     rail(point(0,0,z0),point(0,0,z0+dir*.32),1.79,tint,.36,undefined,distant&&dir===1)
     rail(point(0,0,z0+dir*.4),point(0,0,z0+dir*.45),1.49,tint,.96,undefined,distant)
    }
    const a=rand(),flip=rand()>.5?1:-1
    for(let n=0;n<3;n++)rail(point(flip*(.9+n*.26),1.18,z-.18),point(flip*(.9+n*.26),1.18,z+1+3*a),.21,tint,.4+rand()*.42,undefined,distant||n!==0)
   }
  }
 }
 box.userData.basicCount=begin.length/3
 begin.push(...fineA);end.push(...fineB);kind.push(...fineKind)
 box.setAttribute('aStart',instance(begin,3))
 box.setAttribute('aEnd',instance(end,3))
 box.setAttribute('aType',instance(kind,4))
 box.instanceCount=begin.length/3
 const mesh=new T.Mesh(box,new T.ShaderMaterial({
  uniforms,vertexShader:beamVert,fragmentShader:beamFrag,
  defines:projected?{HYPERCUBE:1}:{}
 }))
 mesh.frustumCulled=false;mesh.renderOrder=projected?2:1
 return mesh
}

// Each pane belongs to one of the 24 squares of the projected hypercube.
// Its image comes from an actual simulator frame assembled by echoes.mjs.
function panes(uniforms:Uniforms,noise:T.Texture,history:T.Texture){
 const g=field(flat)
 const data:number[]=[],ids:number[]=[]
 for(const [i,face] of hyperFaces.entries()){
  // Keep the vertical dimension upright on all faces containing Y.
  if((face[0]^face[1])===2)ids.push(face[0],face[2],face[1],face[3])
  else ids.push(...face)
  data.push((i*3+Math.floor(i/4))%4,+(i%3===0))
 }
 g.setAttribute('indices',instance(ids,4))
 g.setAttribute('cell',instance(data,2))
 g.instanceCount=ids.length/4
 const mat=new T.ShaderMaterial({uniforms:{...uniforms,noiseTable:{value:noise},historyAtlas:{value:history}},
  vertexShader:paneVert,fragmentShader:paneFrag,side:T.DoubleSide,transparent:true,depthWrite:false})
 mat.forceSinglePass=true
 const mesh=new T.Mesh(g,mat)
 mesh.frustumCulled=false;mesh.renderOrder=2.5
 return mesh
}

function fibers(uniforms:Uniforms){
 const rand=seeded(10971),g=field(new T.PlaneGeometry(2,2,38,1))
 const data:number[]=[]
 for(let n=0;n<16;n++)for(let j=0;j<21;j++){
  const width=j===0?.077:j===1?.021:.0028+.011*rand()**3
  data.push(n,j<2?.04:rand()*2-1,rand(),width)
 }
 g.setAttribute('strand',instance(data,4));g.instanceCount=data.length/4
 const mat=new T.ShaderMaterial({uniforms,vertexShader:fiberVert,fragmentShader:fiberFrag,side:T.DoubleSide,
  transparent:true,blending:T.AdditiveBlending,depthWrite:false})
 mat.forceSinglePass=true
 const mesh=new T.Mesh(g,mat)
 mesh.frustumCulled=false;mesh.renderOrder=4
 return mesh
}

function sparks(uniforms:Uniforms){
 const rand=seeded(9628),g=field(flat)
 const data:number[]=[]
 // Nodes and their diffraction halos are anchored to the geometry. The
 // remaining motes occupy a surrounding volume, not a screen overlay.
 for(let i=0;i<16;i++)data.push(0,0,0,i+1)
 for(let i=0;i<3800;i++)data.push((rand()-.5)*26,(rand()-.5)*26,(rand()-.4)*51,-rand())
 g.setAttribute('datum',instance(data,4));g.instanceCount=data.length/4
 const mesh=new T.Mesh(g,new T.ShaderMaterial({uniforms,vertexShader:sparkVert,fragmentShader:sparkFrag,
  transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
 mesh.frustumCulled=false;mesh.renderOrder=5
 return mesh
}

export class TesseractView{
 private camera=new T.PerspectiveCamera(51,1,.04,114)
 private scene=new T.Scene()
 private film=new T.Scene()
 private reduced=matchMedia('(prefers-reduced-motion: reduce)')
 private target=new T.WebGLRenderTarget(1,1,{depthBuffer:true,stencilBuffer:false,
  generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 private memories:T.Texture
 private panels:T.Mesh
 private gallery:T.InstancedBufferGeometry
 private uniforms={
  immersion:{value:0},ready:{value:0},
  eye:{value:v()},look:{value:v()},side:{value:v()},top:{value:v()},
  frame:{value:new T.Vector2()},lens:{value:new T.Vector2()},
  time:{value:0},degrees:{value:0},progress:{value:0},gentle:{value:0},
  points4:{value:projectTesseract(0)},picture:{value:this.target.texture}
 }
 constructor(maps:Textures){
  const u=this.uniforms
  const screen=(fragmentShader:string,extra:Uniforms={},options:T.ShaderMaterialParameters={})=>{
   const quad=new T.Mesh(flat,new T.ShaderMaterial({uniforms:{...u,noiseTable:{value:maps.noise},...extra},
    vertexShader:quadVertex,fragmentShader,depthTest:false,depthWrite:false,...options}))
   quad.frustumCulled=false;return quad
  }
  const sky=screen(skyFrag)
  sky.renderOrder=-2
  // Echoes are reconstructed from the simulator's actual planet maps.
  const earth=screen(echoFrag,{blue:maps.values.earth,cloudMap:maps.values.clouds,sea:maps.values.miller,ice:maps.values.mann,rock:maps.values.edmunds},
   {depthTest:true,depthWrite:true,transparent:true})
  earth.renderOrder=3
  this.memories=new T.TextureLoader().load(assets+'echoes.webp',()=>{u.ready.value=1})
  this.panels=panes(u,maps.noise,this.memories)
  const gallery=galleries(u)
  this.gallery=gallery.geometry
  this.scene.add(sky,gallery,galleries(u,true),earth,this.panels,fibers(u),sparks(u))
  this.film.add(screen(compositeFrag,{},{transparent:true}))
 }
 // Start shader compilation during the fall. The offscreen scene and
 // the composite pass target different framebuffer formats.
 prepare(r:T.WebGLRenderer){
  const previous=r.getRenderTarget()
  try{
   r.setRenderTarget(this.target)
   void r.compileAsync(this.scene,this.camera)
  }finally{r.setRenderTarget(previous)}
  void r.compileAsync(this.film,this.camera)
 }
 layout(canvas:HTMLCanvasElement,rig:Rig,quality:string,t:number,echo?:Tesseract,budget=1):Gallery{
  const u=this.uniforms,cam=this.camera
  const {width:w,height:h}=canvas
  const pixels=quality==='high'?3150000:quality==='low'?690000:1690000
  const scale=Math.min(1,Math.sqrt(pixels/Math.max(1,w*h)))
  const width=Math.max(2,Math.round(w*scale)),height=Math.max(2,Math.round(h*scale))
  const light=quality==='low'||quality==='auto'&&budget<.68
  this.gallery.instanceCount=light?this.gallery.userData.basicCount:this.gallery.getAttribute('aStart').count
  u.frame.value.set(width,height)
  const reduced=this.reduced.matches
  const age=Math.max(0,t),ease=smooth(t,-1.2,0),glide=1-(1-smooth(t,-1.2,6.6))**2
  const phase=echo?.angle??0
  const into=smooth(echo?.travel??0)*smooth(age,0,3.8)
  u.immersion.value=into;this.panels.visible=into>.14&&!!u.ready.value
  u.progress.value=ease;u.time.value=t;u.degrees.value=phase;u.gentle.value=+reduced
  projectTesseract(phase,u.points4.value)
  const pathTime=reduced?0:age,free=smooth(glide,.69,.97)
  const swing=smooth(glide,.57,.97)
  const outerYaw=mix(.016,.375+.156*Math.sin(pathTime*.16),swing)
  const outerPitch=mix(-.018,.216+.14*Math.sin(pathTime*.144+.18),swing)
  const yaw=mix(outerYaw,.27*Math.sin(pathTime*.112),into)+rig.yaw*free*(1.-into)
  const pitch=clamp(mix(outerPitch,.132*Math.cos(pathTime*.17),into)+rig.pitch*free*(1.-into),-1.525,1.525)
  const roll=(reduced?0:mix(-.58,.045+.158*Math.sin(pathTime*.098),glide))
  const orbit=mix(reduced?10:43,8.7+.38*Math.cos(pathTime*.28),glide)
  const radius=orbit*Math.pow((1.32+.044*Math.cos(pathTime*.208))/orbit,into)
  const zoom=mix(1,clamp(rig.zoom,.49,2.1),free)
  const aspect=cam.aspect=w/h
  const withHud=!document.body.classList.contains('clean')
  const compact=withHud&&aspect>=1
  const screenMargin=compact?Math.min(.48,Math.max(.09,150/innerHeight)):.01
  const lens=mix(.475/Math.min(1,Math.max(.34,aspect)**.84)*(1.+screenMargin*glide),
   1.05/Math.min(1,Math.max(.34,aspect)**.64),into)*zoom
  cam.fov=2*Math.atan(lens)*180/Math.PI
  // Rotate around the actual projection so every drag or pinch changes
  // the depth order of the luminous cells and the larger galleries.
  cam.quaternion.setFromEuler(new T.Euler(-pitch,yaw,roll,'YXZ'))
  cam.position.set(0,0,radius).applyQuaternion(cam.quaternion)
  // Compose above the controls on wide screens without moving the orbit.
  const narrowDeck=innerHeight<=520&&aspect>=1
  const gap=narrowDeck?(innerWidth<556?89:37):aspect>=1?93:54
  const bias=withHud?Math.min(.33,gap/innerHeight):0
  if(into>0){
   cam.rotateY(into*(rig.yaw+.084*Math.sin(pathTime*.18)))
   cam.rotateX(into*(rig.pitch+(withHud?0:.142)+.089*Math.cos(pathTime*.27)))
  }
  cam.rotateX(-Math.atan(bias*lens)*glide)
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  u.eye.value.copy(cam.position)
  u.look.value.set(0,0,-1).applyQuaternion(cam.quaternion)
  u.side.value.set(1,0,0).applyQuaternion(cam.quaternion)
  u.top.value.set(0,1,0).applyQuaternion(cam.quaternion)
  u.lens.value.set(lens*aspect,lens)
  return {camera:cam,scene:this.scene,film:this.film,width,height,ease,light}
 }
 draw(r:T.WebGLRenderer,rig:Rig,quality:string,t:number,echo?:Tesseract,budget=1){
  const {camera:cam,width,height,ease,light}=this.layout(r.domElement,rig,quality,t,echo,budget)
  const aa=Math.min(r.capabilities.maxSamples,light?0:quality==='high'?4:2)
  if(aa!==this.target.samples){this.target.dispose();this.target.samples=aa}
  this.target.setSize(width,height)
  const previous=r.getRenderTarget()
  try{
   r.setRenderTarget(this.target)
   r.clear()
   r.render(this.scene,cam)
  }finally{r.setRenderTarget(previous)}
  if(ease===1)r.clear()
  r.render(this.film,cam)
 }
 release(){
  this.target.dispose()
  this.memories.dispose()
  for(const scene of [this.scene,this.film])scene.traverse(o=>{
   if(!(o instanceof T.Mesh))return
   if(o.geometry!==flat)o.geometry.dispose()
   o.material.dispose()
  })
 }
}

