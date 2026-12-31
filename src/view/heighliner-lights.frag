varying vec2 localUV;
varying float axial;
uniform vec3 signalPhase;
void main(){
 // Travelling guide pulses. Each composited light sits just clear of
 // the wall, so it remains occluded by the structural ribs at grazing angles.
 float lane=signalPhase.z;
 float crest=.5+.5*cos(.0017*axial+signalPhase.x*lane);
 float pulse=crest*crest*crest*crest;
 float level=.46+.64*pulse;
 vec2 p=localUV*2.-1.;
 float r2=dot(p,p);
 float diffusion=exp(-r2*5.)*(1.-smoothstep(.72,1.,r2));
 float inset=length(vec2(p.x*1.78,p.y));
 float dx=clamp(fwidth(inset),.012,.72);
 float core=(1.-smoothstep(.11-dx,.11+dx,inset))*min(1.,.165/dx);
 vec3 light=mix(vec3(1.,.43,.085),vec3(.39,.75,1.),signalPhase.y);
 vec3 col=light*(.32*diffusion+1.6*core)+vec3(1.,.85,.56)*core;
 // The lamp adds radiance to its own HDR layer without hiding the
 // destination sky wherever the mouth tapers away behind its quad.
 gl_FragColor=vec4(level*col,0.);
}
