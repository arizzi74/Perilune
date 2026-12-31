uniform vec4 earthLimb;
uniform vec3 earthAxis;
vec3 projectEarth(vec3 ray){
 return normalize(ray+.00336409*earthAxis*dot(ray,earthAxis));
}
float limbAngle(vec3 ray){
 return bendAir(length(earthLimb.xyz),dot(projectEarth(ray),earthLimb.xyz))*earthLimb.w;
}
vec3 shiftRay(vec3 rd,float radians){
 vec3 vertical=earthLimb.xyz-rd*dot(earthLimb.xyz,rd);
 return normalize(rd+vertical*(radians/max(length(vertical),.001)));
}
vec3 limbExtinction(float a){
 return exp(-vec3(1.72,3.98,9.40)*(a/.0197804));
}
