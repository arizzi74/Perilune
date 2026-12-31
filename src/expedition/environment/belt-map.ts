import * as T from 'three'
import {AU} from '../../sim/world'
import {TAU,v,seeded} from '../../sim/math'
import {trackOrbit,beltRock,perTrack,beltTracks,ecliptic,passRock} from './belt'

const vertex=`
uniform float year;
attribute vec3 tangentOrbit;
attribute float motion;
attribute vec4 tint;
varying vec4 light;
void main(){
 float a=motion*year;
 vec3 p=position*cos(a)+tangentOrbit*sin(a);
 vec4 eye=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*eye;
 gl_PointSize=clamp((1.95+1.6*tint.w)*8.55/(-eye.z),1.,15.);
 light=tint;
}`
const fragment=`
varying vec4 light;
void main(){
 vec2 d=gl_PointCoord*2.-1.;
 gl_FragColor=vec4(light.rgb,light.w*exp(-dot(d,d)*3.48));
}`
function tracks(){
 const rand=seeded(8657)
 const geo=new T.BufferGeometry()
 const positions:number[]=[],tangent:number[]=[],motion:number[]=[],tint:number[]=[]
 for(let i=0;i<beltTracks;i++){
  const track=trackOrbit(i),rock=beltRock(track,Math.floor(rand()*perTrack),0)
  const {p,u,radius}=rock
  positions.push(p.x/AU,p.y/AU,p.z/AU)
  u.multiplyScalar(1/track.rate/AU)
  tangent.push(u.x,u.y,u.z)
  motion.push(track.rate*31557600)
  const icy=rand()<.22
  tint.push(icy?.63:1,icy?.83:.79,icy?1:.58,.24+Math.min(.7,radius*.000136))
 }
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('tangentOrbit',new T.Float32BufferAttribute(tangent,3))
 geo.setAttribute('motion',new T.Float32BufferAttribute(motion,1))
 geo.setAttribute('tint',new T.Float32BufferAttribute(tint,4))
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
  uniforms:{year:{value:0}},transparent:true,blending:T.AdditiveBlending,depthWrite:false})
 return new T.Points(geo,material)
}
function circle(radius:number){
 const points=Array.from({length:420},(_,i)=>v(radius,0,0).applyAxisAngle(ecliptic,TAU*i/420))
 const mat=new T.LineBasicMaterial({color:0x9ca8d0,transparent:true,opacity:.32,blending:T.AdditiveBlending})
 return new T.LineLoop(new T.BufferGeometry().setFromPoints(points),mat)
}

export class BeltMap{
 group=new T.Group()
 private field=tracks()
 private orbit=[circle(1),circle(1.524),circle(2.2),circle(3.2)]
 private sun=new T.Mesh(new T.SphereGeometry(.071,20,16),new T.MeshBasicMaterial({color:0xffe7ac}))
 private marker=new T.Mesh(new T.SphereGeometry(.032,8,8),new T.MeshBasicMaterial({color:0x9cedff}))
 constructor(){
  this.group.add(this.field,this.sun,this.marker,...this.orbit)
 }
 draw(time:number){
  this.field.material.uniforms.year.value=time*4
  this.marker.position.copy(passRock(time*4*31557600).p).divideScalar(AU)
 }
 dispose(){
  for(const node of [this.field,this.sun,this.marker,...this.orbit]){
   node.geometry.dispose();node.material.dispose()
  }
 }
}
