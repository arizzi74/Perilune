import * as T from 'three'

// In dense air the background is optically diffuse. Use a smaller buffer for
// the volume integration and a tent filter to reduce ray sampling noise. The
// vehicle, plasma, ground and instrument layers keep their usual resolution.
export class AtmospherePass{
 private scene=new T.Scene()
 private target=new T.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false})
 private pixel=new T.Vector2()
 constructor(){
  const mat=new T.ShaderMaterial({
   depthTest:false,depthWrite:false,
   uniforms:{volume:{value:this.target.texture},pixel:{value:this.pixel}},
   vertexShader:`varying vec2 coord;
    void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`varying vec2 coord;
    uniform sampler2D volume;
    uniform vec2 pixel;
    void main(){
     vec2 a=pixel*.69,b=vec2(a.x,-a.y);
     vec3 col=.36*texture2D(volume,coord).rgb;
     col+=.16*(texture2D(volume,coord+a).rgb+texture2D(volume,coord-a).rgb+texture2D(volume,coord+b).rgb+texture2D(volume,coord-b).rgb);
     float dither=fract(52.982*.999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
     gl_FragColor=vec4(col+dither/256.,1.);
    }`
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  quad.frustumCulled=false;this.scene.add(quad)
 }
 draw(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,sky:T.Scene,quality:string){
  const max=quality==='high'?1090000:quality==='low'?124000:400000
  const {width:w,height:h}=renderer.domElement
  const scale=Math.min(quality==='high'?.95:quality==='low'?.55:.76,Math.sqrt(max/w/h))
  const width=Math.max(2,Math.round(w*scale)),height=Math.max(2,Math.round(h*scale))
  this.target.setSize(width,height);this.pixel.set(1/width,1/height)
  const destination=renderer.getRenderTarget()
  renderer.setRenderTarget(this.target)
  renderer.clear()
  renderer.render(sky,camera)
  renderer.setRenderTarget(destination)
  renderer.clear()
  renderer.render(this.scene,camera)
 }
}
