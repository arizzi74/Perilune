import * as T from 'three'

// One oversized triangle keeps derivatives valid across the whole viewport.
const quad=new T.BufferGeometry()
quad.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
const vertexShader=`
varying vec2 coord;
void main(){
 coord=position.xy*.5+.5;
 gl_Position=vec4(position.xy,0.,1.);
}`
const camera=new T.Camera()
export const ref=<A>(value:A)=>({value})
export function target(w=1,h=1,depthBuffer=false,mips=false){
 return new T.WebGLRenderTarget(w,h,{
  type:T.HalfFloatType,depthBuffer,stencilBuffer:false,
  minFilter:mips?T.LinearMipmapLinearFilter:T.LinearFilter,magFilter:T.LinearFilter,
  generateMipmaps:mips
 })
}
export class Pass {
 scene=new T.Scene()
 mat:T.ShaderMaterial
 constructor(fragmentShader:string,uniforms:Record<string,T.IUniform>){
  this.mat=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthWrite:false,depthTest:false,blending:T.NoBlending,toneMapped:false})
  const obj=new T.Mesh(quad,this.mat)
  obj.frustumCulled=false
  this.scene.add(obj)
 }
 into(r:T.WebGLRenderer,out:T.WebGLRenderTarget|null){
  r.setRenderTarget(out)
  r.render(this.scene,camera)
 }
}
