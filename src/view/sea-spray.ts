import * as T from 'three'
import {B} from '../sim/world'

// Thin sheets of wind-borne spindrift at the breaking shoulder of the
// nearest three crests. Follow the same curved, moving tide as the water.
export function seaSpray(shared:Record<string,T.IUniform>){
 const {rocks,tideField,tideForm,tClock,direction,sunVec,patchOffset}=shared
 const geometry=new T.BufferGeometry(),points:number[]=[],triangles:number[]=[]
 const count=440
 for(let crest=-1;crest<=1;crest++){
  for(let i=0;i<=count;i++){
   const x=26000*(i/count-.5),j=points.length/3
   points.push(x,0,crest,x,1,crest)
   if(i<count)triangles.push(j,j+1,j+2,j+1,j+3,j+2)
  }
 }
 geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geometry.setIndex(triangles)
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  uniforms:{rocks,tideField,tideForm,tClock,direction,sunVec,patchOffset,radius:{value:B.miller.r}},
  vertexShader:`
   uniform vec4 tideField;
   uniform vec3 tideForm;
   uniform vec2 patchOffset;
   uniform float radius;
   varying vec2 trail;
   varying float opacity;
   void main(){
    float k=max(length(tideField.xz),.00001);
    vec2 axis=tideField.xz/k,lateral=vec2(-axis.y,axis.x);
    float phase=3.14159265-mod(3.14159265+tideField.w,6.28318531)+position.z*6.28318531;
    float offsetPhase=clamp(.24/(.77+abs(phase)),.047,.236);
    float center=phase/k;
    float d=center-sign(center)*offsetPhase/k;
    vec2 p=axis*d+lateral*position.x;
    float sag=dot(p,p)*(.5/radius);
    p+=axis*(sag*tideField.y/k);
    float h=tideForm.x*pow(.5+.5*cos(offsetPhase),tideForm.y)-tideForm.z;
    vec3 loc=vec3(p.x,h-sag-13.+position.y*85.,p.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(loc,1.);
    trail=vec2(position.x+dot(lateral,patchOffset),position.y);
    opacity=smoothstep(.00004,.00012,k)*smoothstep(510.,1010.,abs(center))*(1.-smoothstep(8400.,12750.,length(p)));
   }
  `,
  fragmentShader:`
   uniform sampler2D rocks;
   uniform vec3 direction;
   uniform vec3 sunVec;
   uniform float tClock;
   varying vec2 trail;
   varying float opacity;
   void main(){
    if(opacity<.003)discard;
    vec2 p=vec2(trail.x*.007+trail.y*.145,trail.y*.92);
    vec2 wind=vec2(-.021,-.11)*tClock;
    vec2 gust=texture2D(rocks,(p+wind)/256.).rg;
    vec2 foam=texture2D(rocks,(p*3.1+wind*3.4+gust*.97)/256.).gb;
    vec2 spray=texture2D(rocks,(p*11.3+wind*15.1+foam*2.35)/256.).rg;
    float shape=.46*gust.r+.31*foam.r+.23*spray.g;
    float alpha=smoothstep(.05,.52,shape-.91*trail.y+.16);
    float day=.082+.918*smoothstep(-.28,.19,dot(sunVec,direction));
    vec3 salt=mix(vec3(.267,.464,.55),vec3(.95,.986,1.),.2*gust.g+.51*foam.g+.29*spray.r);
    gl_FragColor=vec4(salt*day,.91*alpha*opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }
  `
 })
 const mist=new T.Mesh(geometry,mat)
 mist.frustumCulled=false;mist.renderOrder=-4;mist.visible=false
 return mist
}
