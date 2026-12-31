import * as T from 'three'
import type {PadLight} from './pad-light'
import coastFragment from './pad-coast.glsl?raw'
import slab from './pad-slab.glsl?raw'
import {patchApronShader} from './pad-shaders.js'
import {registerTerrain} from '../../webgpu/terrain-binding'

// A local curved patch with more vertices around the camera's closest
// approaches. The outer edge blends into the orbital renderer.
export function coast(light:PadLight,mobile:boolean){
 const n=mobile?62:94,earth=6371000
 const grid=new T.PlaneGeometry(2,2,n,n)
 const p=grid.attributes.position
 const field=(t:number)=>285*t+24200*t*t*t
 for(let i=0;i<p.count;i++){
  const x=field(p.getX(i)),z=field(-p.getY(i))
  const dune=Math.exp(-((x-385-z*.048)**2)/5600)*(.98+.44*Math.cos(.042*z)+.71*Math.cos(.109*z-.065*x))
  const a=Math.abs(x+20),b=Math.abs(z+7)
  const shoulder=Math.max(a-146,b-122,(a+b-239)*.7071)
  // Reclaimed fill and aggregate slope gently away from the hardstand.
  const base=Math.min(1,Math.max(0,(shoulder-38)/36))
  p.setXYZ(i,x,-.081-1.26*base+1.47*dune-(x*x+z*z)/(2*earth),z)
 }
 grid.deleteAttribute('normal');grid.deleteAttribute('uv')
 grid.computeBoundingSphere()
 const material=new T.ShaderMaterial({
  depthWrite:false,transparent:true,uniforms:light.uniforms,defines:{COAST_DETAIL:mobile?0:1},
  vertexShader:`
   varying vec3 land;
   void main(){
    land=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:coastFragment
 })
 const floor=new T.Mesh(grid,material)
 floor.name='Coastal flats and Gulf';floor.renderOrder=-111
 return floor
}

export function apron(light:PadLight){
 const s=new T.Shape()
 const path=[[-166,-107],[-144,-129],[96,-129],[126,-99],[126,78],[89,115],[-137,115],[-166,86]]
 path.forEach(([x,z],i)=>{if(!i)s.moveTo(x,-z);else s.lineTo(x,-z)})
 s.closePath()
 const g=new T.ExtrudeGeometry(s,{depth:1.75,bevelEnabled:false})
 g.rotateX(-Math.PI*.5);g.translate(0,-1.75,0)
 // Keep concrete in the same draw list as the coastal patch. The coast
 // writes no depth and is drawn first, so a distant stage camera with a
 // centimetre near plane can still resolve the shallow paved shoulders.
 const mat=new T.MeshStandardMaterial({roughness:.82,metalness:.036,transparent:true})
 mat.name='Launch apron'
 registerTerrain(mat,'apron',light.uniforms)
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,light.uniforms)
  patchApronShader(shader,slab)
 }
 const m=new T.Mesh(g,mat)
 m.name='Concrete and roads';m.receiveShadow=true;m.renderOrder=-110
 return m
}
