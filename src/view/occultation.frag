// Physical angular radii of any stars between the camera and this object.
// Use a cross product so even a tiny disk stays resolved with a long lens.
uniform vec4 foregroundA;
uniform vec4 foregroundB;
bool eclipsed(vec3 ray,vec4 lamp){
 return lamp.w>0.&&dot(ray,lamp.xyz)>0.&&length(cross(ray,lamp.xyz))<lamp.w;
}
void clipStars(vec3 ray){
 if(eclipsed(ray,foregroundA)||eclipsed(ray,foregroundB))discard;
}
