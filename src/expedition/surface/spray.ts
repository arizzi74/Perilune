import * as T from 'three'
import {seeded,v} from '../../sim/math'
import type {RideMotion} from './mobility'

// The water separates at the bow and hangs in the air as an expanding
// fan. Keep the two sources on the waterline even while the hull pitches.
const vertexShader=`
 uniform vec3 bows[2];
 uniform vec2 advance;
 uniform float timer,gravity,speed;
 uniform bool methane;
 varying float opacity;
 void main(){
  float lane=position.z<.5?-1.:1.;
  float strength=smoothstep(.31,5.,abs(speed));
  float u=position.x,w=fract(position.z*2.);
  float launch=.28+sqrt(gravity)*(.114+.38*u)*strength;
  float life=2.*launch/gravity;
  float phase=fract(position.y+timer/life);
  float seconds=life*phase;
  float spray=fract(u*49.23+.82*w);
  float wake=(1.-pow(phase,1.8))*(1.-smoothstep(.0,.31,phase)*.31);
  vec2 side=vec2(advance.y,-advance.x)*lane;
  vec3 p=bows[position.z<.5?0:1];
  float spread=(.21+2.6*w)*strength*seconds;
  p.xz+=side*(spread+.24*u)+advance*(speed*seconds*(.31+.46*spray)+.56*w);
  p.y+=launch*seconds-.5*gravity*seconds*seconds+.026;
  vec4 eye=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*eye;
  gl_PointSize=clamp((3.1+23.*spray+.07*abs(speed)*spray)/max(.1,-eye.z),1.,9.);
  opacity=strength*wake*(.31+.63*spray)*(methane?.54:.91);
 }`
const fragmentShader=`
 varying float opacity;
 uniform bool methane;
 void main(){
  float r=distance(gl_PointCoord,vec2(.5));
  vec3 color=methane?vec3(.96,.72,.44):vec3(.83,.959,1.);
  gl_FragColor=vec4(color,opacity*(1.-smoothstep(.08,.51,r)));
 }`
export class BowSpray{
 readonly points:T.Points
 private uniforms={bows:{value:[v(),v()]},advance:{value:new T.Vector2()},
  timer:{value:0},gravity:{value:1},speed:{value:0},methane:{value:false}}
 constructor(state:RideMotion){
  const u=this.uniforms
  u.gravity.value=state.site.gravity
  u.methane.value=state.site.terrain.body==='titan'
  const small=globalThis.innerWidth<740||!!globalThis.matchMedia?.('(pointer:coarse)').matches
  const g=new T.BufferGeometry(),rand=seeded(1814)
  g.setAttribute('position',new T.BufferAttribute(Float32Array.from({length:3*(small?280:610)},rand),3))
  const m=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:u,transparent:true,depthWrite:false})
  this.points=new T.Points(g,m)
  this.points.frustumCulled=false;this.points.renderOrder=-1
  this.points.name='Bow spray'
 }
 update(state:RideMotion){
  const {p,heading,speed,elapsed,site}=state,u=this.uniforms
  this.points.visible=Math.abs(speed)>.31
  if(!this.points.visible)return
  u.speed.value=speed;u.timer.value=elapsed
  const c=Math.cos(heading),s=Math.sin(heading)
  u.advance.value.set(s,c)
  for(let i=0;i<2;i++){
   const off=i===1?1.38:-1.38,fore=speed>0?-2.56:2.62
   const x=p.x+c*off+s*fore,z=p.z-s*off+c*fore
   u.bows.value[i].set(x,site.terrain.surfaceHeight(x,z),z)
  }
 }
}
