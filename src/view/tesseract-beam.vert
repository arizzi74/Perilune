attribute vec3 aStart,aEnd;
attribute vec4 aType;
uniform vec3 eye;
uniform vec2 lens,frame;
#ifdef HYPERCUBE
attribute vec4 corners;
uniform vec3 points4[16];
#endif
varying vec3 world,norm;
varying vec2 tile;
varying vec4 data;
varying float atten;
void main(){
 vec3 a=aStart,b=aEnd;
 #ifdef HYPERCUBE
 vec3 n0=points4[int(corners.x)],n1=points4[int(corners.y)];
 vec3 along=normalize(n1-n0+vec3(1e-7));
 vec3 adjacent=points4[int(corners.z)];
 vec3 opposite=points4[int(corners.w)];
 vec3 perp=normalize(cross(along,adjacent-n0)+vec3(1.e-7));
 a=mix(mix(n0,adjacent,aStart.x),mix(n1,opposite,aStart.x),aStart.y)+aStart.z*perp;
 b=mix(mix(n0,adjacent,aEnd.x),mix(n1,opposite,aEnd.x),aEnd.y)+aEnd.z*perp;
 #endif
 vec3 axis=normalize(b-a+vec3(1.e-7));
 #ifdef HYPERCUBE
 vec3 axisB=perp;
 #else
 vec3 axisB=vec3(axis.z,axis.x,axis.y);
 #endif
 vec3 axisC=cross(axis,axisB);
 float q=position.x+.5;
 vec3 p=mix(a,b,q);
 float size=aType.x;
 float pixel=length(eye-p)*lens.y*2./frame.y;
 #ifndef HYPERCUBE
 pixel=min(.027,pixel*.57);
 #endif
 float w=max(size,pixel*.81);
 atten=min(1.,size/max(.0001,pixel))*.96+.04;
 world=p+(axisB*position.y+axisC*position.z)*w;
 norm=axis*normal.x+axisB*normal.y+axisC*normal.z;
 tile=vec2(q*length(a-b),abs(normal.y)>.5?position.z:position.y);
 data=aType;
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}
