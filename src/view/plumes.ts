import * as T from 'three'
import {Flight} from '../sim/flight'
import {B} from '../sim/world'
import {cross,clamp,smooth,v,V,RAD,seeded} from '../sim/math'

// Representative plume heights from Voyager and Galileo images. Coordinates
// are planetographic, positive west. Activity here is illustrative.
const sites=[
 {name:'Masubi',lat:-50.29,west:57.30,height:100},
 {name:'Pele',lat:-19.4,west:256.8,height:300},
 {name:'Prometheus',lat:-2.9,west:153.0,height:75}
]
const vertex=`
attribute vec3 eject;
uniform vec3 up;
uniform vec3 east;
uniform vec3 north;
uniform vec3 eye;
uniform float time;
uniform float radius;
uniform float height;
uniform float gravity;
uniform float focal;
uniform float sun;
uniform float scale;
varying float alpha;
varying float heat;
void main(){
 float a=eject.x;
 // The potential difference to the plume top determines launch speed.
 float speed=sqrt(2.*gravity*height)*eject.z;
 float theta=eject.y;
 float vx=speed*sin(theta);
 float vy=speed*cos(theta);
 float phase=fract(position.x+time*gravity/(2.*vy));
 float t=phase*2.*vy/gravity;
 vec3 side=east*cos(a)+north*sin(a);
 float h=max(0.,vy*t-gravity*t*t*.5);
 vec3 p=up*(radius+.6+h)+side*(t*vx+.4*position.y);
 vec3 delta=p-eye;
 float range=max(1.,length(delta));
 vec3 mid=eye+delta*clamp(-dot(eye,delta)/dot(delta,delta),0.,1.);
 vec4 clip=projectionMatrix*viewMatrix*vec4(delta,0.);
 gl_Position=vec4(clip.xy,clip.w*.94,clip.w);
 float size=focal*height*(.048+.053*position.z)/range;
 gl_PointSize=clamp(size,1.,min(38.,32.*scale));
 // Occultation by the curved limb is computed independently of point size.
 if(length(mid)<radius||clip.w<=0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;}
 float strength=clamp(size/max(.1,gl_PointSize),0.,1.7);
 alpha=strength*strength*(.33+.67*sun)*(.014+position.y*.032);
 alpha*=smoothstep(.0,.076,phase)*(1.-smoothstep(.53,1.,phase));
 heat=exp(-h/3.)*exp(-phase*9.);
}`
const fragment=`
varying float alpha;
varying float heat;
void main(){
 vec2 d=gl_PointCoord-.5;
 float value=exp(-dot(d,d)*15.);
 vec3 color=mix(vec3(.43,.64,.91),vec3(1.,.52,.083),heat);
 gl_FragColor=vec4(color,alpha*value);
}`
export class Plumes{
 group=new T.Group()
 pieces:T.Points<T.BufferGeometry,T.ShaderMaterial>[]=[]
 constructor(){
  const rand=seeded(10921)
  const pos=[],eject=[]
  for(let i=0;i<17400;i++){
   pos.push(rand(),rand(),rand())
   // A narrow central jet with wider fan trajectories and slight speed dispersion.
   const angle=.012+.91*(rand()**1.26)
   eject.push(rand()*2*Math.PI,angle,.815+rand()**.29*.214)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('eject',new T.Float32BufferAttribute(eject,3))
  for(const site of sites){
   const radius=B.io.r/1e3
   const mat=new T.ShaderMaterial({
    uniforms:{up:{value:v()},east:{value:v()},north:{value:v()},eye:{value:v()},sun:{value:1},time:{value:0},
     height:{value:site.height},radius:{value:radius},focal:{value:100},scale:{value:1},
     gravity:{value:B.io.mu*1e-9/(radius*(radius+site.height))}},
    depthTest:false,depthWrite:false,transparent:true,blending:T.AdditiveBlending,vertexShader:vertex,fragmentShader:fragment
   })
   const points=new T.Points(geo,mat)
   points.name=site.name;points.renderOrder=3;points.frustumCulled=false
   this.pieces.push(points);this.group.add(points)
  }
 }
 update(f:Flight,cam:T.PerspectiveCamera,eye:V,pixelRatio:number){
  const axes=f.e.axes('io'),viewer=eye.clone().sub(f.e.get('io').p).multiplyScalar(.001)
  const n=viewer.clone().normalize(),sun=f.e.sunDir('io')
  const focal=innerHeight*pixelRatio*.5/Math.tan(cam.fov*.5*RAD)
  for(const [i,site] of sites.entries()){
   const obj=this.pieces[i],un=obj.material.uniforms
   const lat=site.lat*RAD,lon=-site.west*RAD
   const normal=un.up.value.copy(axes.x).multiplyScalar(Math.cos(lat)*Math.cos(lon))
    .addScaledVector(axes.z,Math.cos(lat)*Math.sin(lon)).addScaledVector(axes.y,Math.sin(lat))
   const horizon=Math.acos(clamp(B.io.r*.001/viewer.length()))
   const extent=Math.acos(B.io.r/(B.io.r+site.height*1e3))+.16
   obj.visible=n.dot(normal)>Math.cos(horizon+extent)
   if(!obj.visible)continue
   un.east.value.copy(cross(axes.y,normal).normalize())
   un.north.value.copy(cross(normal,un.east.value))
   un.eye.value.copy(viewer);un.time.value=f.time%100000
   un.focal.value=focal;un.scale.value=pixelRatio
   un.sun.value=smooth(normal.dot(sun),-.31,.18)
  }
 }
}
