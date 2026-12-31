import * as T from 'three'
import {isGiant} from '../sim/world'
import {Flight} from '../sim/flight'
import {v,V,TAU,clamp,smooth,seeded} from '../sim/math'

const plasmaVertex=`
 uniform float time;
 varying vec2 vUV;
 varying float vRim;
 varying vec3 local;
 void main(){
  vUV=uv;
  vec3 p=position;
  float noise=sin(uv.x*125.66+time*11.+uv.y*8.)*.23+sin(uv.x*31.416-time*17.-uv.y*22.)*.28;
  p.xy*=1.+noise*uv.y*.39;
  local=p;
  vec4 view=modelViewMatrix*vec4(p,1.);
  vRim=1.-abs(dot(normalize(-view.xyz),normalize(normalMatrix*normal)));
  gl_Position=projectionMatrix*view;
 }`
const plasmaFragment=`
 uniform float power;
 uniform float jovian;
 uniform float time;
 uniform sampler2D rand;
 varying vec2 vUV;
 varying float vRim;
 varying vec3 local;
 float noise(vec2 p){return texture2D(rand,p/256.).x;}
 void main(){
   vec2 st=vUV;
   float x=st.x,y=st.y;
   float ridge=noise(vec2(66.*x,1.7*y-time*1.6));
   float n1=noise(vec2(x*123.+ridge*1.3,7.*y-time*4.8));
   float n2=noise(vec2(x*285.-ridge*1.6,18.*y-time*10.));
   float rough=clamp(ridge*.57+n1*.32+n2*.27,.01,1.);
   float tail=smoothstep(.15,.83,y);
   float erosion=smoothstep(.23+tail*.53,.63+tail*.42,rough);
   float plume=pow(1.-y,2.)*(.25+erosion*1.3);
   float lip=exp(-abs(y-.147)*22.);
   float front=1.-smoothstep(.0,.24,y);
   float bright=(lip*1.45+front*1.3+plume*power)*(.36+vRim*vRim*1.96);
   float fade=smoothstep(.0,.22,power);
   vec3 tint=mix(vec3(1.,.112,.024),vec3(.39,.45,1.),jovian*.6);
   vec3 color=mix(tint,vec3(1.,.50,.105),clamp(bright*.73,0.,1.));
   color=mix(color,vec3(1.,.895,.75),clamp((lip+front)*power+.18*bright,0.,1.));
   color+=vec3(.24,.34,.58)*jovian*erosion;
   float density=power*(.25+vRim*.75)*bright*(1.-smoothstep(.4,.99,y));
   gl_FragColor=vec4(color,fade*min(.76,density*.71));
 }`
const sparksVertex=`
 uniform float time;
 uniform float power;
 attribute vec3 params;
 varying float alpha;
 void main(){
  float t=fract(params.z+time*(1.3+params.y*.68));
  float a=params.x+.021*sin(t*7.+params.z*413.);
  float r=9.8+t*params.y*6.9;
  vec3 p=vec3(cos(a)*r,sin(a)*r,9.-t*49.-position.z*(.6+params.y*5.5));
  alpha=(1.-t)*(1.-position.z*.86)*power;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`
const sparksFragment=`varying float alpha;void main(){gl_FragColor=vec4(1.,.43,.123,alpha);}`
export class Effects{
 group=new T.Group()
 uniforms={rand:{value:new T.Texture()},time:{value:0},power:{value:0},jovian:{value:0}}
 plasmaLight=new T.PointLight(0xff6726,0,45)
 frontLight=new T.PointLight(0xff9a5c,0,26)
 halo=new T.Group()
 flares:T.Sprite[]=[]
 constructor(noise:T.Texture){
  this.uniforms.rand.value=noise
  const p=new T.PlaneGeometry(1,1,112,41)
  const pos=p.getAttribute('position'),uv=p.getAttribute('uv')
  for(let i=0;i<pos.count;i++){
   const a=uv.getX(i)*TAU,t=uv.getY(i)
   const r=t<=.15?Math.sin(t/.15*1.48)*10.1:10.1+Math.pow(t-.15,.68)*4
   const z=t<=.15?12.1-3.85*(1.-Math.cos(t/.15*1.48)):8.6-(t-.15)*61
   pos.setXYZ(i,Math.cos(a)*r,Math.sin(a)*r,z)
  }
  p.computeVertexNormals()
  const mat=new T.ShaderMaterial({vertexShader:plasmaVertex,fragmentShader:plasmaFragment,
   uniforms:this.uniforms,side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
  mat.forceSinglePass=true
  const shock=new T.Mesh(p,mat);shock.frustumCulled=false;shock.renderOrder=10
  this.group.add(shock)
  const rand=seeded(7085),pp=[],attrs=[]
  for(let i=0;i<310;i++){
   const a=TAU*rand(),l=rand(),phase=rand()
   pp.push(0,0,0,0,0,1);attrs.push(a,l,phase,a,l,phase)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pp,3))
  geo.setAttribute('params',new T.Float32BufferAttribute(attrs,3))
  const sparks=new T.LineSegments(geo,new T.ShaderMaterial({
   vertexShader:sparksVertex,fragmentShader:sparksFragment,uniforms:this.uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }))
  sparks.frustumCulled=false;sparks.renderOrder=11
  this.group.add(sparks,this.plasmaLight,this.frontLight)
  this.plasmaLight.position.set(-5,7,5)
  this.frontLight.position.set(6,5,-4)
  const c=document.createElement('canvas');c.width=c.height=256
  const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(128,128,0,128,128,128)
  for(const [w,a] of [[0,1],[.12,.65],[.38,.21],[.68,.04],[1,0]])g.addColorStop(w,'rgba(255,255,255,'+a+')')
  ctx.fillStyle=g;ctx.fillRect(0,0,256,256);const tex=new T.CanvasTexture(c)
  for(const [x,y,z,sz] of [[0,0,10,37],[-8,4,8,27],[9,0,7,24],[0,9,7,28],[0,-9,7,28],[-8,-5,2,24],[6,6,-6,25]]){
   const sprite=new T.Sprite(new T.SpriteMaterial({map:tex,color:0xff5811,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
   sprite.position.set(x,y,z);sprite.scale.setScalar(sz);sprite.renderOrder=9
   this.flares.push(sprite);this.group.add(sprite)
  }
 }
 update(f:Flight){
  const u=this.uniforms
  const p=f.jump?0:smooth(Math.log10(Math.max(1,f.s.heat)),4.36,6.15)
  this.group.visible=p>.003
  if(!this.group.visible)return
  u.time.value=f.clock;u.power.value=p;u.jovian.value=+(isGiant(f.d.id))
  const incoming=f.d.flow.clone().normalize(),upper=f.s.vehicle==='starship'
  if(upper){
   // Orient the bow shock in the plane normal to the incident air. The
   // projected length shrinks during the landing flip and grows broadside.
   const axis=f.s.forward
   const cosine=axis.dot(incoming)
   axis.addScaledVector(incoming,-cosine)
   const broadside=axis.length()
   if(broadside<1e-5)axis.set(1,0,0).applyQuaternion(f.s.q)
   axis.normalize()
   const across=v().crossVectors(incoming,axis).normalize()
   this.group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(axis,across,incoming))
   this.group.scale.set(.63+2.18*broadside,.84,.59+1.62*Math.abs(cosine))
  }else{
   this.group.quaternion.setFromUnitVectors(v(0,0,1),incoming)
   this.group.scale.setScalar(f.s.vehicle==='galactica'?60:1)
  }
  this.plasmaLight.distance=upper?61:45
  this.frontLight.distance=upper?49:26
  const wave=.91+.08*Math.sin(f.clock*54)+.055*Math.cos(f.clock*17)
  this.plasmaLight.intensity=p*(upper?1300:460)*wave;this.frontLight.intensity=p*(upper?870:240)*wave
  for(const sprite of this.flares)sprite.material.opacity=.60*p*wave
 }
}
