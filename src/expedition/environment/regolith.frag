varying vec3 localPos;
varying vec3 outward;
varying vec3 worldPos;
varying float ao;
uniform sampler2D rocks;
uniform vec3 sun;
uniform float icy;
uniform float opacity;
uniform float lit;
uniform float shadowPass;
uniform mat4 shadowClip;
uniform sampler2D shadowMapTex;
float visibility(vec3 point,float angle){
 if(shadowPass<.5)return 1.;
 vec3 shadow=(shadowClip*vec4(point,1.)).xyz*.5+.5;
#ifdef PERILUNE_NATIVE
 shadow.y=1.-shadow.y;
#endif
 float value=0.;
 float offset=.00059+.00106*(1.-angle);
 for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){
  float depth=texture2D(shadowMapTex,shadow.xy+vec2(float(i),float(j))/1024.).r;
  value+=step(shadow.z-offset,depth);
 }
 return value/9.;
}

vec4 grit(vec3 p){
 vec3 i=floor(p),d=fract(p);
 d=d*d*(3.-2.*d);
 vec2 uv=(i.xy+vec2(73.,29.)*i.z+d.xy+.5)/256.;
 return mix(textureLod(rocks,uv,0.),textureLod(rocks,uv+vec2(73.,29.)/256.,0.),d.z);
}
void main(){
 vec3 n=normalize(outward);
 vec3 a=normalize(cross(dFdx(worldPos),dFdy(worldPos)));
 vec3 p=localPos;
 vec4 low=grit(p*14.25);
 vec4 medium=grit(p*53.76+low.xyz*2.7);
 vec4 grass=grit(p*141.67+medium.yzx*1.3);
 vec4 grain=grit(p*353.82);
 vec4 dust=grit(p*713.36);
 float layer=sin((p.y+.12*p.x+.056*p.z+low.z*.041)*106.);
 float cliff=smoothstep(.15,.83,low.x+.41*medium.w-.186);
 float cracks=exp(-72.*abs(low.w+.1*medium.w-.493));
 float bed=low.y*.39+medium.y*.23+grass.x*.183+grain.x*.125+dust.x*.072;
 float height=.008*medium.x+.0036*grass.z+.00175*grain.z+.00096*dust.z+.0013*low.x+.0004*layer;
 vec3 dpdx=dFdx(localPos),dpdy=dFdy(localPos);
 vec3 dx=dFdx(worldPos),dy=dFdy(worldPos);
 vec3 left=cross(dy,n),right=cross(n,dx);
 vec3 slope=left*dFdx(height)+right*dFdy(height);
 vec3 bump=slope*length(dx)/max(.0000001,abs(dot(dx,left))*length(dpdx));
 float fade=1.-smoothstep(.005,.04,max(length(dpdx),length(dpdy)));
 n=normalize(mix(n,a,.23)-bump*(.048+.205*cliff)*fade);
 float facing=dot(n,sun);
 float direct=smoothstep(-.19,.25,dot(normalize(outward),sun))*visibility(worldPos,max(0.,facing));
 vec3 eye=normalize(cameraPosition-worldPos);
 vec3 rust=mix(vec3(.497,.422,.367),vec3(.788,.743,.691),cliff);
 vec3 carbon=mix(vec3(.408,.419,.43),vec3(.828,.791,.753),cliff);
 vec3 c=mix(rust,carbon,icy);
 c*=.52+bed*.82+.027*layer-.2*cracks;
 c=mix(c,vec3(.567,.565,.553)*(.671+bed*.48+.061*layer-.17*cracks),icy*.92);
 float sheen=pow(max(0.,dot(n,normalize(sun+eye))),10.);
 float exposed=smoothstep(.03,.422,medium.x+low.y*.65-.412);
 float gap=1.-smoothstep(.22,.42,dust.x+grain.w*.3);
 c*=1.-icy*.34*gap*exposed;
 vec3 light=vec3(.044,.067,.096)+vec3(1.,.959,.86)*pow(max(0.,facing),.81)*direct*lit*1.16;
 c=c*light*ao+.052*sheen*direct*lit;
 c+=.045*vec3(.79,.858,.96)*pow(1.-clamp(dot(n,eye),0.,1.),5.)*(.25+direct);
 gl_FragColor=vec4(c,opacity);
}
