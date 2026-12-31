attribute vec4 indices;
attribute vec2 cell;
uniform vec3 points4[16],eye;
varying vec3 layer;
varying vec4 pane;
varying vec3 position3;
void main(){
 vec3 a=points4[int(indices.x)],b=points4[int(indices.y)];
 vec3 c=points4[int(indices.z)],d=points4[int(indices.w)];
 vec3 p=mix(mix(a,b,uv.x),mix(c,d,uv.x),uv.y);
 vec3 axis=normalize(b-a);
 vec3 paneNormal=normalize(cross(axis,c-a));
 // Every pre-projection Z coordinate is +/-1. Its transformed absolute
 // value supplies the inverse fourth-distance of the original 4D point.
 layer=vec3(uv,1.)*abs(p.z);
 float view=dot(paneNormal,normalize(eye-p));
 pane=vec4(cell,view<0.?-1.:1.,1.);
 position3=p;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
