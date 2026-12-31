import * as T from 'three'
import {Parts} from '../../view/model'
import type {Textures} from '../../view/assets'
import type {Flight} from '../../sim/flight'
import {TAU,v} from '../../sim/math'
import type {Finishes} from './finish'

export const tablePosition=v(-1.85,1.56,-3.69)
// A schematic of the spacecraft's orbital plane. The sub-spacecraft point
// faces the operator. Geographic features and the terminator use the
// simulator's body axes and sunlight at the current ephemeris time.
export class NavigationTable{
 group=new T.Group()
 private sphere=new T.Group()
 private uniforms={
  surface:{value:null as T.Texture|null},mapped:{value:false},sun:{value:v()},clock:{value:0},
  color:{value:new T.Color()},axisX:{value:v()},axisY:{value:v()},axisZ:{value:v()}
 }
 private ring=new T.Mesh(new T.TorusGeometry(.531,.005,6,96),new T.MeshBasicMaterial({color:0x91ffff}))
 private marker=new T.Mesh(new T.SphereGeometry(.027,10,8),new T.MeshBasicMaterial({color:0xffbe5b,toneMapped:false}))
 constructor(m:Finishes,private maps:Textures){
  const p=new Parts()
  this.group.position.set(tablePosition.x,0,tablePosition.z)
  p.tube([0,.01,0],[0,.12,0],.655,m.rubber,24,.566)
  p.tube([0,.1,0],[0,.751,0],.487,m.plates,24,.34)
  p.tube([0,.67,0],[0,.875,0],.41,m.metal,28,.724)
  p.tube([0,.875,0],[0,.947,0],.744,m.black,36)
  p.tube([0,.948,0],[0,.959,0],.653,m.dark,48)
  for(const [i,y] of [.158,.682,.818,.942,.971].entries())p.rim([0,y,0],[.477,.429,.655,.731,.484][i],.016,i%2?m.alloy:m.ice,[-Math.PI/2,0,0],48)
  for(let i=0;i<32;i++){
   const a=TAU*i/32
   p.box([.023,.022,.091],[.605*Math.sin(a),.966,.605*Math.cos(a)],i%4?m.blue:m.amber,0,[0,a,0])
  }
  m.shade(p,0,0,2.4,2.25)
  m.halo(p,[0,.99,0],1.6,1.6,[-Math.PI/2,0,0])
  m.halo(p,[0,1.56,-.56],2.22,2.3)
  p.finish(this.group,false)
  const globe=new T.Mesh(new T.SphereGeometry(.401,48,32),new T.ShaderMaterial({
   uniforms:this.uniforms,
   vertexShader:`
    varying vec3 local;
    varying float edge;
    void main(){
     local=normal;
     vec4 mv=modelViewMatrix*vec4(position,1.);
     edge=1.-abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz)));
     gl_Position=projectionMatrix*mv;
    }`,
   fragmentShader:`
    varying vec3 local;
    varying float edge;
    uniform sampler2D surface;
    uniform bool mapped;
    uniform vec3 axisX,axisY,axisZ,sun,color;
    uniform float clock;
    void main(){
     vec3 n=normalize(local);
     vec3 sphere=vec3(dot(n,axisX),dot(n,axisY),dot(n,axisZ));
     vec2 uv=vec2(atan(sphere.z,sphere.x)*.15915494+.5,.5+asin(clamp(sphere.y,-1.,1.))*.318309886);
     vec3 base=mapped?texture2D(surface,uv).rgb:color;
     vec2 field=uv*vec2(24.,12.);
     vec2 line=abs(fract(field-.5)-.5)/max(fwidth(field),vec2(.0001));
     float grid=1.-smoothstep(.15,.83,min(line.x,line.y));
     float light=.18+.82*max(0.,dot(n,sun));
     float scan=.5+.5*cos(clock*2.7+n.y*88.);
     vec3 c=base*base*light*.97+vec3(.014,.19,.28)*(.36+.77*grid+.17*scan);
     c+=vec3(.08,.83,.98)*pow(edge,3.);
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
    }`
  }))
  this.sphere.position.y=tablePosition.y
  this.sphere.rotation.set(.24,.45,-.26)
  this.marker.position.set(0,0,.531)
  this.sphere.add(globe,this.marker,this.ring)
  this.group.add(this.sphere)
 }
 update(f:Flight){
  const {d,e}=f,u=this.uniforms
  const into=(source:T.Vector3,out:T.Vector3)=>out.set(d.east.dot(source),d.north.dot(source),d.n.dot(source))
  const axes=e.axes(d.id)
  into(axes.x,u.axisX.value);into(axes.y,u.axisY.value);into(axes.z,u.axisZ.value)
  into(e.sunDir(d.id),u.sun.value)
  u.color.value.set(d.b.color)
  u.clock.value=f.clock
  u.surface.value=this.maps.values[d.id]?.value??null
  u.mapped.value=!!u.surface.value
  this.ring.quaternion.setFromUnitVectors(v(0,0,1),into(d.normal,v()).normalize())
  this.marker.scale.setScalar(1+.22*Math.sin(f.clock*3.1))
 }
}
