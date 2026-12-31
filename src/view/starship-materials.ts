import * as T from 'three'
import {standard} from './model'

// Plate coordinates are measured in metres on both the curved skin and
// the moving flaps. Keep Three's physical lighting, reflections and shadows.
function surface(m:T.MeshStandardMaterial,pattern:string,finish=''){
 m.onBeforeCompile=shader=>{
  const varying='varying vec2 plate; varying vec3 longitudinal;\n'
  shader.vertexShader=varying+shader.vertexShader.replace('#include <uv_vertex>',`
   #include <uv_vertex>
   plate=uv;
   longitudinal=normalize(normalMatrix*vec3(0.,0.,1.));`)
  shader.fragmentShader=varying+shader.fragmentShader
   .replace('#include <color_fragment>','#include <color_fragment>\n'+pattern)
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+finish)
 }
 m.customProgramCacheKey=()=>m.name
 return m
}

function alloy(){
 const steel=standard(0xe4e5e3,.782,.264)
 steel.name='Starship • rolled stainless steel'
 return surface(steel,`
  float band=(plate.y-25.87)/1.825;
  float n=floor(band);
  float sheet=fract(sin(n*84.172+7.13)*763.392);
  float join=(fract(band+.5)-.5)*1.825;
  float dy=max(.002,fwidth(plate.y)),dx=max(.002,fwidth(plate.x));
  float weld=1.-smoothstep(.012,.036+dy*.45,abs(join));
  float vertical=abs(plate.x-10.4*(sheet-.5));
  float stitch=1.-smoothstep(.004,.016+dx*.5,vertical);
  float patina=exp(-19.*abs(join));
  float brush=sin(plate.y*151.+sin(plate.x*2.7))*.023*(1.-smoothstep(.01,.08,dy));
  float ripple=sin(plate.x*3.1+sheet*11.+plate.y*.34)*sin(band*3.14159);
  diffuseColor.rgb*=.875+.185*sheet+brush+.031*ripple;
  diffuseColor.rgb*=1.-.41*weld*min(1.,.092/dy)-.32*stitch*min(1.,.053/dx);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.95,.83,.73),patina);
 `,`
  vec3 around=cross(longitudinal,normal);
  vec3 axial=cross(normal,around);
  float curl=sin(join*45.)*patina*.099*min(1.,.07/dy);
  float scallop=.022*sin(band*6.28318)+.016*ripple+.029*(sheet-.5);
  normal=normalize(normal+around*(.009*ripple+.008*sin(plate.x*8.))+axial*(curl+scallop));
  roughnessFactor=clamp(roughnessFactor+.115*(sheet-.5)+.095*patina+.062*stitch,.19,.53);
 `)
}

function ceramic(){
 const tiles=standard(0x323539,.11,.73)
 tiles.name='Starship • windward ceramic tiles'
 return surface(tiles,`
  // The nearest point of two offset rectangular lattices identifies the
  // hexagon. Fade sub-pixel grout rather than sparkle at chase distance.
  vec2 q=plate/.303;
  vec2 sz=vec2(1.,1.7320508);
  vec2 a=mod(q,sz)-sz*.5,b=mod(q+sz*.5,sz)-sz*.5;
  vec2 c=dot(a,a)<dot(b,b)?a:b;
  vec2 id=floor((q-c)*vec2(2.,1.1547005)+.5);
  float ceramic=fract(sin(dot(mod(id,173.),vec2(41.193,12.731)))*791.982);
  float w=max(.001,max(fwidth(q.x),fwidth(q.y)));
  float visible=1.-smoothstep(.46,1.35,w);
  float wall=max(abs(c.x),dot(abs(c),vec2(.5,.8660254)));
  float gap=smoothstep(.467-w*.4,.493+w*.4,wall)*min(1.,.154/w);
  float chamfer=exp(-abs(wall-.437)*65.)*min(1.,.14/w);
  diffuseColor.rgb*=1.+visible*(.34*(ceramic-.5)-.88*gap+chamfer*(.32+.44*c.y));
  // The stagnation region and tile boundaries get incandescent first.
  // The flaps occupy a second UV island with their own leading edge.
  float nose=exp(-.235*(plate.y+26.));
  float hot=.078+.82*nose+.29*smoothstep(4.7,7.4,abs(plate.x));
  hot+=.083*exp(-.41*abs(plate.x))+.117*smoothstep(22.,26.,plate.y);
  if(plate.x>10.){
   float leading=max(0.,plate.y-1.6*(plate.x-16.));
   hot=.096+.68*exp(-1.3*leading)+.22*smoothstep(18.5,20.,plate.x);
  }
  totalEmissiveRadiance*=hot*(1.+visible*(1.12*gap+.45*(ceramic-.5)));
 `)
}

export function liner(){
 const mat=standard(0x9e8e7d,.61,.41)
 mat.name='Starship • regeneratively cooled bell'
 return surface(mat,`
  float d=plate.y;
  float ribs=sin(plate.x*603.18579)*min(1.,.008/max(.0001,fwidth(plate.x)));
  float seam=pow(max(0.,cos(d*37.6991)),17.);
  diffuseColor.rgb*=mix(vec3(.073,.056,.043),vec3(.88,.96,1.12),smoothstep(.04,1.,d));
  diffuseColor.rgb*=1.+ribs*.19-.25*seam;
  totalEmissiveRadiance*=pow(1.-d,2.)+.07;
 `)
}

export function shipMaterials(){
 return {
  alloy:alloy(),tiles:ceramic(),
  steel:standard(0xc4c9cf,.69,.32),gunmetal:standard(0x5c636c,.72,.36),
  graphite:standard(0x171d24,.23,.55),carbon:standard(0x06080b,.25,.7),
  bronze:standard(0xb78a58,.76,.31),seal:standard(0x292a2b,.14,.67),
  white:new T.MeshBasicMaterial({color:0xe6f4ff}),
  port:new T.MeshBasicMaterial({color:0xff392a}),starboard:new T.MeshBasicMaterial({color:0x50ffc7})
 }
}
export type ShipMaterials=ReturnType<typeof shipMaterials>

// A curved stencil on the leeward side, drawn locally at construction.
export function stencil(){
 if(typeof document==='undefined')return
 const image=document.createElement('canvas')
 image.width=1536;image.height=256
 const g=image.getContext('2d')
 if(!g)return
 g.scale(1.5,1.5)
 g.fillStyle=g.strokeStyle='#11161c';g.lineWidth=7
 g.beginPath();g.arc(77,81,48,.23,5.83);g.stroke()
 g.beginPath();g.ellipse(77,81,78,13,-.54,0,Math.PI*2);g.stroke()
 g.fillStyle='#11161c'
 g.font='bold 119px Arial, sans-serif'
 g.textAlign='center'
 for(const [i,letter] of [...'STARSHIP'].entries())g.fillText(letter,219+i*89,121,82)
 g.textAlign='left'
 g.fillRect(910,38,3,87)
 g.font='bold 48px monospace';g.fillText('02',934,93)
 for(let i=0;i<17;i++)g.fillRect(935+i*3.3,103,i%4?1:2.5,17)
 const tex=new T.CanvasTexture(image)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 return standard(0xffffff,.27,.54,{map:tex,transparent:true,alphaTest:.03,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
}
