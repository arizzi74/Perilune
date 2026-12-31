uniform sampler2D historyAtlas,noiseTable;
uniform vec3 eye;
uniform float immersion,time,ready;
varying vec3 layer;
varying vec4 pane;
varying vec3 position3;
void main(){
 vec2 q=(layer.xy/layer.z-.5)*pane.zw+.5;
 vec3 dir=position3-eye;
 vec3 n=normalize(cross(dFdx(position3),dFdy(position3)));
 float angle=abs(dot(normalize(dir),n));
 // Irregular ribs channel the light near the pane edges. Fragments are
 // clipped in object space, so turning a corner reveals another moment.
 vec2 p=q*2.-1.;
 float e=max(abs(p.x),abs(p.y));
 float depth=length(dir);
 float opacity=smoothstep(.15,.55,angle)*smoothstep(.17,.57,depth);
 float central=1.-smoothstep(.67,.926,e);
 vec2 p4=p*vec2(.77,1.);
 vec2 windowUV=p4*.515+.5;
 float drift=.014*sin(3.21*p.y+time*.37+pane.x);
 vec2 uv=windowUV+drift*vec2(.081,.24);
 float warp=texture2D(noiseTable,vec2(p.x*1.6,p.y*.31)).r;
 uv.x+=.0023*(warp-.5);
 // Interpolation can land an ulp below an integer. Snap before choosing
 // an atlas row so a face never leaks individual texels from its neighbour.
 float windowIndex=floor(pane.x+.5);
 vec2 cell=vec2(mod(windowIndex,2.),1.-floor(windowIndex*.5));
 // Select mip levels from the physical glass, independent of surface
 // grain. Otherwise neighbouring rays can jump between atlas levels.
 vec3 light=textureGrad(historyAtlas,(cell+clamp(uv,.012,.988))*.5,dFdx(windowUV)*.5,dFdy(windowUV)*.5).rgb;
 float luma=dot(light,vec3(.21,.72,.07));
 vec3 glass=pane.y>.5?vec3(.95,.77,.58):vec3(.54,.79,1.);
 vec3 color=mix(light,glass*luma,.36);
 float lines=smoothstep(.2,.8,sin(q.x*142.-.64*time+pane.x))*smoothstep(.0,.015,abs(fwidth(q.x))+.003);
 float veil=texture2D(noiseTable,q*.21).g;
 float trim=smoothstep(.918,.953,e)*(1.-smoothstep(.953,.971,e));
 float ripple=.5+.5*cos(time*.28+pane.x*5.+q.y*.5);
 float reveal=central*(.745+.19*ripple+.025*veil);
 color=mix(glass*.2,color,reveal)*(.84+.16*lines);
 color+=trim*.29*glass;
 // Leave the foreground globe and its limb clear. A camera turned
 // toward the outer galleries still sees unbroken images behind it.
 vec3 ray=dir/max(depth,.0001);
 float focus=(1.-smoothstep(.53,1.05,length(cross(eye,ray))))*smoothstep(.0,.48,-dot(eye,ray));
 float weight=opacity*ready*smoothstep(.15,.95,immersion)*(1.-focus);
 gl_FragColor=vec4(color,weight*(.06+.7*reveal+.44*trim));
}
