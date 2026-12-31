varying vec2 coord;
uniform vec3 eye,side,top,look;
uniform vec2 lens;
uniform sampler2D noiseTable;
uniform float time;
void main(){
 vec2 uv=(coord-.5)*2.*lens;
 vec3 ray=normalize(look+side*uv.x+top*uv.y);
 vec3 warm=normalize(vec3(.64,.42,-.45));
 vec3 cool=normalize(vec3(-.84,.13,-.52));
 vec2 q=ray.xy+.31*ray.z+.00027*eye.xy;
 float mist=texture2D(noiseTable,q*.03).r+
 .59*texture2D(noiseTable,q*.075).r+
 .29*texture2D(noiseTable,q*.19).g+
 .12*texture2D(noiseTable,q*.39).r;
 float through=1.-smoothstep(.05,.47,length(ray.xy));
 vec3 gas=vec3(.014,.028,.051)+vec3(.11,.054,.032)*through;
 gas+=vec3(.11,.055,.028)*pow(max(0.,dot(ray,warm)),6.);
 gas+=vec3(.026,.06,.098)*pow(max(0.,dot(ray,cool)),7.);
 float fan=pow(max(0.,1.-abs(dot(ray,vec3(.16,.97,.07)))),15.);
 gas+=vec3(.103,.082,.062)*fan;
 vec3 axis=abs(ray);
 float axial=max(max(axis.x,axis.y),axis.z);
 float aperture=length(cross(ray,axis.x==axial?vec3(1,0,0):axis.y==axial?vec3(0,1,0):vec3(0,0,1)));
 vec3 halo=mix(vec3(.165,.348,.66),vec3(.87,.41,.162),smoothstep(-.33,.66,-ray.z+.43*ray.x));
 vec3 col=gas*(.45+.53*mist);
 col+=halo*(.051/(.046+aperture))*.3;
 col+=halo*exp(-aperture*91.)*.84;
 gl_FragColor=vec4(col,1.);
}
