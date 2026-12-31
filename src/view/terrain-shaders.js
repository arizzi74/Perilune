import {seaVertex,shorelineLimit} from '../expedition/surface/wave-bands.js'
import {patchApronShader,patchPadSteelShader} from '../expedition/ascent/pad-shaders.js'

// Both display paths apply these exact terrain changes to their lighting shader.
const varying='attribute float terrainDatum; varying vec2 vGround; varying vec3 vEast; varying vec3 vNorth; varying vec3 vTerrain; varying vec3 vTerrainWorld; varying float vRidge;\n'
export function patchGroundShader(shader,groundFrag){
   shader.vertexShader=varying+'uniform float sea; uniform bool coast; uniform float tClock; uniform vec4 grWeather; uniform vec2 patchOffset; uniform vec4 tideField; uniform vec3 tideForm;\n'+shader.vertexShader.replace('#include <beginnormal_vertex>',`
    #include <beginnormal_vertex>
    float elevation=0.;
    vRidge=0.;
    vGround=vec2(terrainDatum,clamp(1.-objectNormal.y,0.,1.));
    if(sea>.5||(coast&&terrainDatum<${shorelineLimit})){
     // Deep-water gravity waves. Each phase rate obeys omega² = g k.
     vec2 a=vec2(.325,.084),b=vec2(.12,-.57),c=vec2(-.67,-.92);
     vec2 spot=position.xz+patchOffset;
     vec3 phases=vec3(dot(spot,a)+1.815*tClock,dot(spot,b)-2.39*tClock,dot(spot,c)+3.34*tClock);
     float decay=1.-smoothstep(25.,310.,length(position.xz));
     elevation=dot(sin(phases),vec3(.21,.105,.048))*decay;
     vec3 d=cos(phases)*vec3(.21,.105,.048);
     vec2 slope=(a*d.x+b*d.y+c*d.z)*decay;
     if(sea<1.5){
      ${seaVertex}
      if(coast){
       float weight=1.-smoothstep(.0,${shorelineLimit},terrainDatum);
       elevation*=weight;
       slope*=weight;
       vRidge*=weight;
      }
     }
     if(sea>1.5){
      // Displace the curved mesh with the actual tide used by flight radar.
      // Reduce its phase at the patch origin on the CPU for float precision.
      float angle=tideField.w+dot(tideField.xyz,position);
      float basis=.5+.5*cos(angle);
      vRidge=pow(basis,tideForm.y);
      elevation+=tideForm.x*vRidge-tideForm.z;
      slope+=-.5*sin(angle)*tideField.xz*tideForm.x*tideForm.y*pow(basis,tideForm.y-1.);
      slope-=objectNormal.xz;
     }
     objectNormal=normalize(vec3(-slope.x,1.,-slope.y));
    }
   `).replace('#include <begin_vertex>',`
    #include <begin_vertex>
    transformed.y+=elevation;
    vTerrain=transformed;
    vEast=normalMatrix*vec3(1.,0.,0.);
    vNorth=normalMatrix*vec3(0.,0.,-1.);
    vTerrainWorld=(modelMatrix*vec4(transformed,1.)).xyz;
   `)
   shader.fragmentShader=groundFrag+'\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`
    #include <color_fragment>
    diffuseColor.rgb=mixGround();
   `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec2 px=vTerrain.xz+patchOffset;
    float dst=length(vTerrainWorld-cameraPosition);
    float k=smoothstep(.1,6.,dst);
    float rough=sand(px*(1.9-.04*k)+sand(px*.13));
    float speck=grain(px*19.);
    float waves=sand(px*vec2(.26,.64)+tClock*.54+rough*.25);
    float seaCover=coast?lakeCover():step(.5,sea);
    vec2 micron=sea>.5?seaNormal(px):grains(px).rg-.5;
    float depth=sea>1.5?.91:sea>.5?.42+.28*grWeather.y:planet==13.?1.18:1.75;
    if(planet>=20.){
     depth=planet==21.||planet==26.||planet==27.||planet==29.?.83:1.27;
     if(coast){
      if(seaCover>.0)micron=mix(micron,seaNormal(px),seaCover);
      depth=mix(depth,.42+.28*grWeather.y,seaCover);
     }else if(planet==25.||(planet>=28.&&planet!=30.)){
      float liquid=lakeCover();
      vec2 ripple=texture2D(rocks,(px*vec2(.48,1.52)+tClock*vec2(.11,.38))/256.).xy-.5;
      micron=mix(micron,planet==25.?ripple*.073:seaNormal(px)*.49,liquid);
     }
    }
    if(grWeather.x>.01){
     vec2 rings=rainRings(px,dst);
     micron+=rings*(seaCover>.5||planet==25.&&lakeCover()>.5?1.:.11);
    }
    normal=normalize(normal+depth*(micron.x*vEast+micron.y*vNorth));
    float contactFoam=0.;
    if(splashWave.y>0.&&dot(vTerrainWorld,vTerrainWorld)<1024.){
     vec3 lateral=vTerrainWorld-direction*dot(vTerrainWorld,direction);
     float radius=length(lateral);
     vec2 rings=splashRings(radius,rough,speck,waves);
     vec3 radial=mat3(viewMatrix)*lateral/max(.01,radius);
     normal=normalize(normal+radial*rings.x);
     contactFoam=rings.y;
    }
   `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor*=1.-.44*grWeather.x;
    if(planet==25.||(planet>=28.&&planet!=30.))roughnessFactor=mix(roughnessFactor,.15,lakeCover());
   `).replace('#include <opaque_fragment>',`
    float dist=length(vTerrainWorld-cameraPosition);
    float scale=planet==0.?1.-exp(-dist*.000059):1.-exp(-dist*.000003);
    vec3 haze=planet==3.?vec3(.28,.158,.085):vec3(.135,.137,.16);
    if(planet==0.){
     // Keep the air column dark on the night side. As the ship
     // descends, only the foreground retains the local fill light.
     haze=vec3(.266,.393,.591)*(.011+.989*grDay*grDay);
     outgoingLight*=1.-.69*(1.-grDay)*smoothstep(80.,3150.,dist);
    }
    if(planet>=20.){
     float sunH=dot(sunVec,direction);
     float day=.055+.945*smoothstep(-.215,.26,sunH+.085);
     float towards=max(0.,dot(normalize(vTerrainWorld-cameraPosition),sunVec));
     haze=hazeColor*day*(.74+.37*pow(towards,4.));
     scale=1.-exp(-dist*fogDensity);
     if(planet==24.||planet==25.){
      outgoingLight+=diffuseColor.rgb*haze*.21;
     }
     if(planet==25.||(!coast&&planet>=28.&&planet!=30.)){
      vec3 N=inverseTransformDirection(normal,viewMatrix);
      vec3 V=normalize(cameraPosition-vTerrainWorld);
      vec3 R=reflect(-V,N);
      float f=.038+.962*pow(1.-clamp(dot(N,V),0.,1.),5.);
      vec3 sky=mix(haze,.19*haze,pow(max(0.,dot(R,direction)),.41));
      sky+=(planet==25.?vec3(.69,.42,.13):vec3(.728,.802,.92))*pow(max(0.,dot(R,sunVec)),39.)*day;
      float range=length(vTerrainWorld-direction*dot(vTerrainWorld,direction));
      float wake=exp(-abs(range-6.94)*.31)*smoothstep(.12,1.,sin(range*4.2-1.6*tClock+waves*.86));
      sky+=(planet==25.?vec3(.58,.307,.136):vec3(.75,.843,.98))*wake*floating*day;
      sky+=vec3(.82,.77,.59)*contactFoam*(.4+.6*day);
      outgoingLight=mix(outgoingLight,outgoingLight*.18+sky*f,lakeCover());
     }
     // Diffuse occlusion directly underneath a low hull persists when
     // the Sun is behind clouds and direct shadows become very faint.
     float contact=length(vTerrainWorld-direction*dot(vTerrainWorld,direction));
     outgoingLight*=1.-.41*(1.-smoothstep(2.,8.,contact))*(1.-smoothstep(10.,17.,length(vTerrainWorld)));
     if(planet==30.)outgoingLight+=vec3(3.21,.34,.031)*molten(px);
    }else if(planet>=11.){
     float lightHeight=dot(sunVec,direction);
     float day=.07+.93*smoothstep(-.16,.19,lightHeight+.065);
     float dawn=exp(-abs(lightHeight+.052)*6.);
     float towards=max(0.,dot(normalize(vTerrainWorld-cameraPosition),sunVec));
     vec3 tint=planet==11.?vec3(.164,.35,.47):vec3(.61,.306,.147);
     haze=tint*day+vec3(.38,.112,.021)*dawn*(.36+towards*.64);
     scale=1.-exp(-dist*(planet==11.?.00012:.000103));
    }
    if(seaCover>.0){
     vec3 beach=outgoingLight;
     // Fresnel reflection from the local sky with a narrow solar glitter path.
     vec3 N=inverseTransformDirection(normal,viewMatrix);
     vec3 V=normalize(cameraPosition-vTerrainWorld);
     vec3 R=reflect(-V,N);
     float fresnel=.022+.978*pow(1.-clamp(dot(N,V),0.,1.),5.);
     float dlight=smoothstep(-.18,.18,dot(sunVec,direction));
     float zenith=max(0.,dot(R,direction));
     vec3 sky=mix(vec3(.58,.73,.88),vec3(.056,.191,.43),pow(zenith,.45))*(.063+.937*dlight);
     if(sea<1.5){
      // The sky dome darkens overhead. Break up the reflection with
      // broad cloud patches and the smooth side of a moving swell.
      float glint=max(0.,dot(R,sunVec));
      float low=1.-smoothstep(.0,.37,zenith);
      float cloud=.61+.26*waves+.24*rough;
      sky*=mix(vec3(.56,.78,.85),vec3(.46,.51,.56)*cloud,grWeather.y);
      sky+=vec3(.21,.21,.17)*pow(glint,13.)*dlight*(1.-grWeather.y);
      fresnel*=.72+.25*cloud-.37*low;
      float body=.46+.47*waves+.36*vRidge;
      outgoingLight=mix(outgoingLight,vec3(.004,.075,.098)*body*(.06+.94*dlight),.54);
     }
     if(sea>1.5){
      float sunH=dot(sunVec,direction);
      dlight=smoothstep(-.33,.25,sunH+.07);
      sky=mix(haze*.83,vec3(.024,.081,.159)*(.1+.9*dlight),pow(zenith,.67));
      float phase=length(R-sunVec);
      float disk=exp(-abs(phase-.432)*39.);
      float glare=pow(max(0.,dot(R,sunVec)),9.);
      sky+=vec3(.95,.535,.24)*(disk*2.55+.21*glare)*dlight*(.43+.75*waves);
      fresnel*=.79+.16*rough;
     }
     outgoingLight=mix(outgoingLight*.63,sky,fresnel);
     if(sea>1.5){
      float white=smoothstep(.84,.989,vRidge+waves*.08);
      float s=sand(px*.36+vec2(.031,.47)*tClock);
      float bubbles=.61*s+.23*rough+.16*speck;
      float froth=smoothstep(.46,.693,bubbles);
      float spray=smoothstep(.71,.96,vRidge+.18*rough+.14*speck);
      outgoingLight+=vec3(.365,.577,.706)*(white*froth+.057*spray)*(.08+.92*dlight);
      vec4 wall=tidalFace(px,dlight,dist);
      outgoingLight=mix(outgoingLight,wall.rgb,wall.a);
      scale*=1.-.61*wall.a;
     }
     if(sea<1.5){
      float white=whiteWater(px,rough,speck,waves,dist);
      // Interpolation across the outer wave boundary can produce tiny
      // negative values. pow(x,3) is undefined there on mobile GPUs.
      outgoingLight+=vec3(.012,.083,.074)*(vRidge*vRidge*vRidge)*dlight;
      outgoingLight=mix(outgoingLight,vec3(.72,.855,.886)*(.073+.927*dlight),white);
      outgoingLight+=vec3(3.63,3.38,2.69)*pow(max(dot(R,sunVec),0.),200.)*dlight*(1.-.86*grWeather.y);
      outgoingLight*=vec3(1.)-grWeather.y*vec3(.48,.44,.37);
     }
     vec3 alongWater=vTerrainWorld-direction*dot(vTerrainWorld,direction);
     float range=length(alongWater);
     float contact=range+(sea>1.5?.0:(rough-.5)*1.76+(waves-.5)*2.1);
     float wave=sin(contact*3.1-3.85*tClock+rough*(sea>1.5?7.4:3.9));
     float wake=exp(-abs(range-6.94)*.53)*smoothstep(.24,1.04,wave+speck*.71);
     wake*=sea>1.5?1.:.13+.59*waves+.24*rough;
     outgoingLight+=vec3(.21,.32,.38)*wake*floating*(.13+.87*dlight);
     outgoingLight=mix(outgoingLight,vec3(.59,.79,.84)*(.27+.73*dlight),contactFoam);
     if(coast)outgoingLight=mix(beach,outgoingLight,seaCover);
    }
    outgoingLight=mix(outgoingLight,haze,scale*(planet>=20.?.96:.76));
    if(grKind>.5){
     float depth=dist*grFog.w*grWeather.y;
     float curtain=1.-exp(-depth);
     vec3 tint=grFog.xyz*(.13+.87*grDay+.29*grFlash);
     outgoingLight=mix(outgoingLight,tint,curtain*.96);
     outgoingLight+=vec3(.051,.065,.091)*grFlash;
    }
    if(grTerrain==3.&&planet==0.){
     outgoingLight=mix(outgoingLight,outgoingLight*.63,smoothstep(80.,390.,length(px)));
     outgoingLight+=streetLights(px,dist);
    }
    // Blend the near terrain back into the curved, optically lit globe
    // before the horizon. Ground shading should not draw a hard edge over clouds.
    float localFade=planet>=20.?1.-smoothstep(.62,.98,length(vTerrain.xz)/extent):
     planet==0.?1.-smoothstep(4500.,15500.,dist):planet>=11.?1.-smoothstep(10500.,18600.,dist):1.;
    if(planet==0.&&sea<.5&&(grTerrain==0.||grTerrain==3.)){
     // Keep the globe's radiance map visible beyond the nearest
     // settlements while individual lamps resolve on the ground.
     float remote=grTerrain==3.?.42*smoothstep(2100.,7800.,dist):.77*smoothstep(610.,3700.,dist);
     localFade*=1.-remote*(1.-grDay)*(1.-.73*grWeather.y);
    }
    diffuseColor.a*=fade*localFade;
    #include <opaque_fragment>
   `).replace('#include <colorspace_fragment>',`
    #include <colorspace_fragment>
    if(grKind>.5){
     float mist=1.-exp(-dist*grFog.w);
     gl_FragColor.rgb=mix(gl_FragColor.rgb,grHaze,mist*mist);
    }
   `)
}

export function patchRockShader(shader){
    shader.vertexShader='varying vec3 vStone;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vStone=position;')
    shader.fragmentShader='uniform sampler2D stone; varying vec3 vStone;\n'+shader.fragmentShader
     .replace('#include <color_fragment>','#include <color_fragment>\n vec3 shell=texture2D(stone,(vStone.xz+vStone.y*.31)*.27).rgb; diffuseColor.rgb*=pow(max(shell.b*2.7,.1),1.25)*smoothstep(-.51,.7,vStone.y)*1.48;')
     .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=normalize(normal+vec3(shell.rg-.5,0.));')
}

export function patchGlacierShader(shader,glacier){
  shader.vertexShader=`
   varying vec3 icePoint;
   varying vec3 iceNormal;
   #ifdef USE_INSTANCING
    varying vec3 iceCut;
   #endif
  `+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   iceNormal=normal;
   #ifdef USE_INSTANCING
    icePoint=(instanceMatrix*vec4(position,1.)).xyz;
    mat3 m=mat3(instanceMatrix);
    iceNormal=m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
    iceCut=position;
   #else
    icePoint=position;
   #endif
  `)
  shader.fragmentShader=glacier+'\n'+shader.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 relief;
    float spindrift;
    vec4 crust=glacier(relief,spindrift);
    diffuseColor.rgb*=crust.rgb;
   `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=mix(.49,.83,crust.w);
   `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    normal=iceRelief(normal,relief);
   `).replace('#include <opaque_fragment>',`
    float dist=length(vViewPosition);
    vec3 n=inverseTransformDirection(normal,viewMatrix);
    vec3 V=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
    #ifdef ICE_SLAB
     diffuseColor.a*=iceCover;
    #else
     outgoingLight*=iceShadow(icePoint.xz);
     // Keep the near valleys on downward rays, but let the suspended
     // cloud banks occlude the distant ridges as the camera rises.
     float high=smoothstep(2300.,5000.,iceHeight);
     float clear=smoothstep(.082,.42,dot(direction,V));
     float aerial=1.-smoothstep(8800.+6000.*high,17100.+6500.*high,dist);
     diffuseColor.a*=fade*aerial*mix(1.,clear,high);
    #endif
    outgoingLight=frostLight(outgoingLight,n,V,dist,crust.w,spindrift);
    #include <opaque_fragment>
   `)
}

const varyings=`
 varying vec3 vPlace;
 varying vec3 vTags;
 varying vec3 vObserver;
 varying float vGrade;
 uniform float grTime;
 uniform float grWind;
 uniform float grMotion;
 uniform vec3 grAnchor;
`
const vertex=`
 #include <begin_vertex>
 vTags=marks;
 vGrade=normal.y;
 // Bend the tips, retaining the roots and trunks at the terrain height.
 if(marks.x==7.||marks.x==8.||marks.x==12.||marks.x==13.){
  float shortLeaf=marks.x==8.?1.:0.;
  float phase=grTime*(1.71+shortLeaf*1.12)+dot(position.xz,vec2(.31,.43));
  float displacement=sin(phase)+.42*sin(phase*1.781+position.z);
  float weight=marks.x==7.?1.:marks.z;
  transformed.x+=weight*grMotion*(.061+.10*grWind)*(displacement+grWind*.83);
  transformed.z+=weight*grMotion*.033*cos(phase*1.485);
 }
 vPlace=transformed-grAnchor;
 vObserver=(modelMatrix*vec4(transformed,1.)).xyz-cameraPosition;
`
const fragment=`
 uniform sampler2D grNoise,grStone;
 uniform vec4 grFog,grWeather;
 uniform float grDay,grFlash,grFade,grKind,grTerrain;
 uniform vec3 grSun,grHaze;
 float surfaceSample(vec2 p){return texture2D(grNoise,p/256.).x;}
`
const color=`
 #include <color_fragment>
 float type=floor(vTags.x+.5);
 vec2 raw=vPlace.xz+vPlace.y*vec2(.46,.79);
 vec2 p=raw+vPlace.zy*vec2(.097,-.21);
 float range=length(vObserver);
 if(grFade<.995&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>grFade)discard;
 vec3 highlights=vec3(0.);
 float facet=.0;
 float iceRough=.42;
 if(type<1.5||type==10.||type==6.||type==11.){
  vec3 shell=texture2D(grStone,p/11.+vec2(.17,.61)).rgb;
  float large=surfaceSample(p*.23);
  float chip=surfaceSample(p*1.52+large*.49);
  float fracture=abs(.69*chip+.31*large-.52);
  float edge=smoothstep(.001,.036+min(.31,fwidth(fracture)),fracture);
  float veins=1.-(.037/(.037+fwidth(fracture)))*(1.-edge);
  float bedding=vPlace.y*15.3+2.56*large+chip*1.31+shell.g;
  float band=sin(bedding)*(1.-smoothstep(.75,4.76,fwidth(bedding)));
  float bright=clamp(.24+shell.b*1.88+chip*.35,.43,1.71);
  if(type==1.&&vTags.x>1.125){
   // Europa. Use the actual face slope to accumulate opaque frost above
   // clearer, blue pressure ice. All detail is fixed to the local crust.
   float grain=surfaceSample(p*8.9+chip*.26);
   float frost=smoothstep(.22,.91,.72*abs(vGrade)+.53*large+.42*chip+.26*grain-.32);
   // Thin, dipping layers, disrupted where the plates have been sheared.
   float plane=dot(vPlace,vec3(-.14,1.,.207));
   float stratum=plane+.52*large+.19*chip+.026*grain;
   vec2 cleave=vec2(dot(vPlace.xz,vec2(1.37,2.4))+grain,stratum*14.3);
   vec2 dust=texture2D(grNoise,(cleave+.39*chip)/256.).rg;
   float fine=stratum*41.7+2.3*chip;
   float lines=sin(fine)*(1.-smoothstep(.74,4.2,fwidth(fine)));
   float folds=sin(stratum*8.29+large*5.4+1.63*grain)*(1.-smoothstep(.06,.22,fwidth(stratum)));
   // A narrow split and its pale broken lip follow the local stress.
   // Filter both sides of the break before it becomes subpixel.
   float slip=dot(vPlace,vec3(.69,.24,-.56))+.42*large+.15*chip+.031*grain;
   float gap=fract(slip)-.5;
   float aa=min(.33,fwidth(slip));
   float reveal=smoothstep(.26,.64,.65*chip+.35*large)*(.034/(.034+aa));
   float split=(1.-smoothstep(.003,.017+aa,abs(gap)))*reveal;
   float lip=(1.-smoothstep(.004,.023+aa,abs(gap-.032)))*reveal;
   vec3 tint=mix(vec3(.82,.92,1.),vec3(1.13,1.08,1.03),frost);
   float grit=.52*(grain-.5)+.43*(dust.r-.5)+.29*(shell.b-.31)+.23*(chip-.5);
   float flakes=smoothstep(.6,.9,dust.g)*(.29+.45*frost);
   diffuseColor.rgb*=tint*max(.14,1.02+grit+flakes+.043*folds+.051*lines+.78*lip-.66*split);
   float rim=1.-clamp(abs(dot(normalize(vNormal),normalize(vViewPosition))),0.,1.);
   highlights=vec3(.019,.046,.069)*(.14+.65*grDay)*(.48+.48*large+rim*rim)*(1.-.73*frost);
   iceRough=.265+.39*frost+.062*grain;
   facet=.128+.141*frost;
  }else if(type==1.){
   vec3 through=vec3(.037,.129,.19)*(.64+.55*large);
   diffuseColor.rgb*=mix(vec3(.51,.68,.84),vec3(1.),veins)*(.48+bright*.43+.079*band);
   highlights=through*(.29+grDay*.42)*(.55+.45*edge);
   facet=.19;
  }else if(type==6.||type==11.){
   // A cooling skin shears and separates over the stream. The sides and
   // rafts carry the dark crust while hot material shows in the cracks.
   vec2 path=vTags.yz;
   vec2 adv=vec2(path.x,path.y-grTime*2.7);
   float lift=surfaceSample(adv*vec2(4.,.27));
   float skin=surfaceSample(adv*vec2(11.,.94)+lift*1.63);
   float vents=surfaceSample(adv*vec2(26.,2.83)+skin);
   float fissure=1.-smoothstep(.005,.116,abs(.69*skin+.31*vents-.5));
   float molten=smoothstep(.39,.73,lift*.67+.33*skin);
   float channel=smoothstep(.01,.19,min(path.x,1.-path.x)+skin*.15);
   float intensity=clamp((.61*fissure+.78*molten+.287)*channel,0.,1.);
   if(type==11.)intensity=.42+.41*fissure+.21*large;
   intensity*=.51+.49*grWeather.w;
   diffuseColor.rgb=vec3(.023,.011,.007)*bright;
   highlights=mix(vec3(.87,.026,.002),vec3(5.41,.94,.037),intensity)*intensity;
   facet=.52;
  }else{
   diffuseColor.rgb*=bright*(.85+.24*large+.11*band)*(.59+.41*veins);
   if(type==10.)highlights=vec3(.31,.018,.002)*pow(1.-veins,2.)*(.44+grWeather.w);
   facet=.45;
  }
 }else if(type==14.||type==15.){
  // Differential slope and elevation break up the snow line and the
  // exposed strata. The same shade convention continues over the foothills.
  float upright=abs(vGrade);
  vec2 slope=vPlace.xz+vPlace.y*vec2(.73,.52);
  float cliff=surfaceSample(slope*.011);
  float face=surfaceSample(slope*.046+cliff*.162);
  float stones=surfaceSample(slope*.29);
  float rock=.25*cliff+.43*face+.22*stones+.1*surfaceSample(slope*1.72);
  if(type==14.){
   float high=smoothstep(51.,913.,vPlace.y+cliff*116.);
   float retain=upright*.62+high*.29+.89*(rock-.49);
   float snow=smoothstep(.518,.79,retain);
   vec3 blue=mix(vec3(.326,.509,.641),vec3(.917,.966,.998),.26+.54*face+.15*stones);
   vec3 granite=mix(vec3(.042,.046,.057),vec3(.25,.234,.198),rock);
   diffuseColor.rgb=mix(granite,blue,snow);
   highlights=vec3(.092,.116,.166)*(.31+snow)*grDay;
  }else{
   float level=vPlace.y+11.*cliff+3.46*face+stones;
   float band=sin(level*.128)+sin(level*.473)*.51+sin(level*.019)*.32;
   band*=1.-smoothstep(.72,5.3,fwidth(level));
   vec3 dust=grTerrain==4.?vec3(.216,.088,.048):vec3(.522,.198,.087);
   vec3 layers=grTerrain==4.?vec3(.048,.028,.021):vec3(.166,.044,.012);
   diffuseColor.rgb=mix(layers,dust,smoothstep(.22,.91,.86*rock+.34*upright+.12*band));
   diffuseColor.rgb*=.43+.75*rock+.096*band;
  }
  facet=.27;
 }else if(type==3.){
  // Building dimensions are supplied in metres so floor heights agree
  // on the street and on the distant skyline.
  vec2 units=vTags.yz/vec2(2.15,3.46);
  vec2 pane=fract(units);
  vec2 width=clamp(fwidth(units),.014,1.);
  float blur=smoothstep(.25,1.63,length(fwidth(units)));
  vec2 lines=smoothstep(vec2(.064,.12)-.41*width,vec2(.068,.123)+.57*width,.5-abs(pane-.5));
  float wall=1.-smoothstep(.75,.96,abs(vGrade));
  float glass=mix(lines.x*lines.y,.586,blur)*wall;
  vec2 seed=floor(vec2(vPlace.x,vPlace.z)*.011)*29.;
  vec2 slot=floor(units)+seed;
  vec2 zone=textureLod(grNoise,(floor(slot*.23)+.5)/256.,0.).xy;
  vec2 power=textureLod(grNoise,(slot+.5)/256.,0.).xy;
  float room=smoothstep(.689,.77,power.x+.23*(zone.x-.59));
  room=mix(room,.061+.23*zone.x,blur);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.055,.086),glass*.85);
  highlights=(vec3(.007,.018,.036)+vec3(.049,.064,.086)*grDay)*glass;
  highlights+=mix(vec3(.93,.46,.165),vec3(.49,.65,.85),step(.74,zone.y))*room*glass*(1.-grDay)*(.79+.6*power.y);
  if(grTerrain==3.){
   float gleam=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),3.);
   highlights+=mix(vec3(.002,.011,.036),vec3(.11,.065,.09),gleam)*glass;
   diffuseColor.rgb*=.24+.29*gleam;
  }
 }else if(type==4.){
  highlights=diffuseColor.rgb*(2.5+.45*sin(grTime*3.1+vPlace.z));
 }else if(type==5.){
  vec2 grid=abs(fract(vTags.yz*vec2(5.,3.))-.5);
  float seam=smoothstep(.426,.5,max(grid.x,grid.y));
  diffuseColor.rgb*=.78+seam*2.45;
 }else if(type==7.||type==13.){
  vec2 leaves=p*3.93;
  float leaf=surfaceSample(leaves+vPlace.y*.47);
  float fine=surfaceSample(vPlace.xy*12.3+vPlace.z*4.68+leaf);
  float spray=surfaceSample(vPlace.zy*7.7+vPlace.x*5.36+fine);
  float opacity=.36*leaf+.35*fine+.29*spray;
  float blade=length((vTags.yz-.5)*2.);
  float amount=abs(dot(normalize(vNormal),normalize(vViewPosition)));
  float cut=type==13.?.286+.36*pow(blade,2.):.21+.32*(1.-amount);
  if(opacity<cut)discard;
  diffuseColor.rgb*=.26+leaf*.68+1.41*fine*fine;
  highlights=diffuseColor.rgb*vec3(.21,.26,.06)*grDay*(.41+fine);
 }else if(type==9.){
  float wave=surfaceSample(raw*vec2(1.6,5.1)+grTime*.81);
  float ripple=surfaceSample(raw*vec2(7.5,23.3)-grTime*1.62);
  float f=.031+.91*pow(1.-abs(normalize(vObserver).y),5.);
  highlights=vec3(.53,.235,.085)*f*grDay*(.75+wave*.52);
  highlights+=vec3(.47,.263,.173)*smoothstep(.63,.91,.63*wave+.37*ripple)*grWeather.x;
  if(grTerrain==3.){
   float bend=surfaceSample(vPlace.xz*vec2(.047,.16)+grTime*.11);
   float band=surfaceSample(vPlace.xz*vec2(.067,.003)+bend*2.7+ripple*.59);
   float mask=surfaceSample(vec2(vPlace.x*.011,3.)+bend*.18);
   float rim=1.-smoothstep(.0,139.,abs(vPlace.z+560.));
   highlights=vec3(.006,.019,.039)*(.51+.75*bend);
   highlights+=mix(vec3(.077,.29,.46),vec3(.84,.24,.059),step(.48,mask))*pow(band,4.)
    *(.46+.76*wave)*(.12+.88*rim)*(.26+.74*mask);
  }
 }
`
const fog=`
 vec3 mist=grFog.rgb*(.136+.864*grDay+.24*grFlash);
 float optical=1.-exp(-range*grFog.w);
 outgoingLight=mix(outgoingLight,mist,optical);
 #include <opaque_fragment>
`
export function patchLandscapeShader(shader){
  shader.vertexShader='attribute vec3 marks;\n'+varyings+shader.vertexShader.replace('#include <begin_vertex>',vertex)
  shader.fragmentShader=varyings+fragment+shader.fragmentShader
   .replace('#include <color_fragment>',color)
   .replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    if(type==1.)roughnessFactor=iceRough;
    if(type==2.)roughnessFactor=.64;
    if(type==3.||type==5.||type==9.)roughnessFactor=.161;
   `)
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    if(facet>0.){
     vec2 bevel=texture2D(grStone,p/11.+vec2(.17,.61)).rg-.5;
     normal=normalize(normal+vec3(bevel,0.)*facet);
    }
   `)
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=highlights;')
   .replace('#include <opaque_fragment>',fog)
   .replace('#include <colorspace_fragment>',`
    #include <colorspace_fragment>
    if(grKind>.5)gl_FragColor.rgb=mix(gl_FragColor.rgb,grHaze,optical*optical);
   `)
}

export const terrainVariants={
 ground:{},
 ocean:{OPEN_OCEAN:1},
 glacier:{},
 slab:{ICE_SLAB:1,USE_INSTANCING:1,USE_INSTANCING_COLOR:1},
 rock:{USE_INSTANCING:1,USE_INSTANCING_COLOR:1},
 landscape:{DOUBLE_SIDED:1,USE_COLOR:1},
 apron:{},
 padSteel:{USE_COLOR:1},
}
const nativeChunks={
 beginnormal_vertex:'vec3 objectNormal=normal;',
 begin_vertex:'vec3 transformed=position;',
 opaque_fragment:'gl_FragColor=vec4(outgoingLight,diffuseColor.a);',
}

export function terrainShader(kind,vertex,fragment,ground,glacier,slab){
 const shader={vertexShader:vertex,fragmentShader:fragment}
 if(kind==='ground'||kind==='ocean')patchGroundShader(shader,ground)
 else if(kind==='glacier'||kind==='slab')patchGlacierShader(shader,glacier)
 else if(kind==='rock')patchRockShader(shader)
 else if(kind==='apron')patchApronShader(shader,slab)
 else if(kind==='padSteel'){
  patchPadSteelShader(shader)
  shader.fragmentShader=shader.fragmentShader.replace('vColor.rgb','surfaceColor.rgb')
 }
 else patchLandscapeShader(shader)
 const resolve=source=>source.replace(/^[ \t]*#include <(\w+)>/gm,(_,name)=>nativeChunks[name]??'')
 return {vertexShader:resolve(shader.vertexShader),fragmentShader:resolve(shader.fragmentShader),defines:terrainVariants[kind]}
}
