// Apply the same launch site surface detail in each display backend.
export function patchApronShader(shader,slab){
  shader.vertexShader='varying vec3 localGround;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalGround=position;')
  shader.fragmentShader=slab+shader.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    float saturation;
    vec3 pavement=slabColor(localGround.xz,saturation);
    diffuseColor.rgb*=pavement;
   `)
   .replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,.192,saturation);
   `)
   .replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    totalEmissiveRadiance+=apronLight(localGround.xz,pavement);
   `)
   .replace('#include <opaque_fragment>',`
    float air=1.-exp(-.00016*max(0.,length(vViewPosition)-105.));
    outgoingLight=mix(outgoingLight,yardHaze,min(.94,air));
    #include <opaque_fragment>
   `)
}

export function patchPadSteelShader(s){
   s.vertexShader='attribute float luminous; varying float vLamp; varying vec3 vMetal;\n'+s.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nvLamp=luminous;vMetal=position;')
   s.fragmentShader=`varying vec3 vMetal; varying float vLamp;
    uniform sampler2D yardNoise;
    uniform vec3 yardHaze;
    uniform float yardNight,yardFlash,yardTime;\n`+s.fragmentShader
    .replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 surface=vMetal.xz+vMetal.y*vec2(.33,-.74);
     vec2 grime=texture2D(yardNoise,surface*.018).rg-.5;
     float stain=texture2D(yardNoise,(vMetal.xz+.067*vMetal.y)*.0025).r-.5;
     diffuseColor.rgb*=1.+.129*grime.r+.102*grime.g+.175*stain;
    `)
    .replace('#include <emissivemap_fragment>',`
     #include <emissivemap_fragment>
     float pulse=1.;
     if(vLamp>5.)pulse=.21+.79*smoothstep(-.57,.82,sin(yardTime*3.1));
     totalEmissiveRadiance+=vColor.rgb*vLamp*pulse*(.46+.76*yardNight);
     float wash=smoothstep(.04,1.,yardNight);
     float bright=pow(.5+.5*cos((vMetal.y-33.)*.4553),4.);
     float tower=1.-smoothstep(8.,25.,length(vMetal.xz));
     totalEmissiveRadiance+=wash*(.024+.041*tower+.29*bright*tower)*diffuseColor.rgb*vec3(.97,.85,.68);
    `)
    .replace('#include <opaque_fragment>',`
     float air=1.-exp(-.00016*max(0.,length(vViewPosition)-105.));
     outgoingLight=mix(outgoingLight,yardHaze,min(.94,air));
     #include <opaque_fragment>
    `)
}
