import * as T from 'three'
import {ImprovedNoise} from 'three/addons/math/ImprovedNoise.js'
import {clamp,seeded,v,TAU,type V} from '../../sim/math'
import {type BeltRock} from './belt'
import fragment from './regolith.frag?raw'

const vertex=`
attribute float occlusion;
varying vec3 localPos;
varying vec3 outward;
varying vec3 worldPos;
varying float ao;
void main(){
 ao=occlusion;
 localPos=position;
 worldPos=(modelMatrix*vec4(position,1.)).xyz;
 outward=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
 gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);
}`

// Displace an actual three-dimensional lithosphere. Each impact has a
// rounded floor, a raised rim and a short ejecta apron.
export function makeStone(key:number,noise:T.Texture){
 const n=new ImprovedNoise(),rand=seeded(key^248666),phase=rand()*37.4
 const shape=new T.SphereGeometry(1,240,136)
 const pos=shape.getAttribute('position'),occlusion=new Float32Array(pos.count)
 const scars=Array.from({length:49},(_,i)=>{
  const y=2*rand()-1,a=TAU*rand(),s=Math.sqrt(1-y*y)
  const w=i===0?.529:i===1?.367:.053+.205*rand()**1.8
  return {axis:v(s*Math.cos(a),s*Math.sin(a),y),w,depth:.247+.137*rand()}
 })
 const p=v()
 for(let i=0;i<pos.count;i++){
  p.fromBufferAttribute(pos,i)
  const {x,y,z}=p
  const height=(f:number)=>n.noise(x*f+phase,y*f+1.31,z*f+phase*.47)
  const a=height(1.62),b=height(4.63),c=height(13.71),d=height(26.63),e=height(51.5)
  let r=1+.245*a+.073*b+.023*c+.0108*d+.005*e
  let ao=.85+.14*c+.17*d+.15*e
  for(const s of scars){
   const ds=2*(1-p.dot(s.axis))
   if(ds>2.16*s.w*s.w)continue
   const q=Math.sqrt(Math.max(0,ds))/s.w
   const rim=Math.max(0,1-Math.abs(q-.99)*4.45)
   const depth=Math.max(0,1-q*q)**1.11
   r+=s.w*(.079*rim-s.depth*depth)
   ao+=.11*rim-.43*depth
  }
  pos.setXYZ(i,x*r*1.13,y*r*.811,z*r*.946)
  occlusion[i]=clamp(ao,.3,1.12)
 }
 shape.setAttribute('occlusion',new T.BufferAttribute(occlusion,1))
 shape.computeVertexNormals()
 return rockyMesh(shape,noise,false)
}

export function rockyMesh(shape:T.BufferGeometry,noise:T.Texture,comet:boolean){
 const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
  uniforms:{shadowPass:{value:0},shadowMapTex:{value:noise as T.Texture},shadowClip:{value:new T.Matrix4()},sun:{value:v()},lit:{value:1},opacity:{value:1},icy:{value:comet?1:.23},rocks:{value:noise}}})
 return new T.Mesh(shape,mat)
}

export class BeltField{
 private mesh?:ReturnType<typeof makeStone>
 private last?:number
 constructor(private scene:T.Scene,private noise:T.Texture){}
 update(rock:BeltRock|undefined,origin:V,time:number,sun:V,visibility:number){
  if(this.mesh)this.mesh.visible=false
  if(!rock)return
  const distance=rock.p.distanceTo(origin)
  if(distance<1.46*rock.radius)return
  if(this.last!==rock.key||!this.mesh){
   if(this.mesh){
    this.scene.remove(this.mesh)
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
   }
   this.last=rock.key
   this.mesh=makeStone(rock.key,this.noise)
   this.scene.add(this.mesh)
  }
  const m=this.mesh
  m.visible=true
  m.scale.setScalar(rock.radius)
  m.position.copy(rock.p).sub(origin)
  m.quaternion.setFromAxisAngle(rock.axis,(time*rock.spin)%TAU)
  const uniforms=m.material.uniforms
  uniforms.lit.value=visibility
  uniforms.sun.value.copy(sun)
 }
}
