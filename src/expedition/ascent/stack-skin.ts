import * as T from 'three'
import {seeded} from '../../sim/math'
import {registerTankFrost} from '../../webgpu/ascent-binding'

// Four tileable, independent turbulence bands. One shared procedurally
// generated texture for the ice, cold gas, shock cells and hot staging.
export function turbulence(){
 const n=256, pixels=new Uint8Array(4*n*n),random=seeded(9128)
 for(let channel=0;channel<4;channel++){
  const size=8<<channel,grid=Float32Array.from({length:size*size},()=>random()*255)
  const value=(i:number,j:number)=>grid[(i%size)+(j%size)*size]
  const ease=(t:number)=>t*t*(3-2*t)
  for(let y=0;y<n;y++){
   const v=y*size/n,b=Math.floor(v),t=ease(v-b)
   for(let x=0;x<n;x++){
    const u=x*size/n,a=Math.floor(u),s=ease(u-a)
    const p=(1-s)*value(a,b)+s*value(a+1,b)
    const q=(1-s)*value(a,b+1)+s*value(a+1,b+1)
    pixels[(y*n+x)*4+channel]=Math.round(p+(q-p)*t)
   }
  }
 }
 const tex=new T.DataTexture(pixels,n,n,T.RGBAFormat)
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.needsUpdate=true
 return tex
}

// Layer a patchy dielectric over the existing welded stainless shader.
// Coordinates on the ship and on the booster are measured in metres.
// Restrict the effect to the tank barrels. No ice on the fins, tiles or tip.
export function chill(alloy:T.MeshStandardMaterial,noise:T.Texture,ship:boolean){
 const base=alloy.onBeforeCompile,amount={value:1}
 registerTankFrost(alloy,noise,amount,ship)
 const key=alloy.customProgramCacheKey()+(ship?' • ship tanks':' • booster tanks')
 alloy.customProgramCacheKey=()=>key
 alloy.onBeforeCompile=(shader,renderer)=>{
  base.call(alloy,shader,renderer)
  shader.uniforms.iceNoise={value:noise}
  shader.uniforms.ice=amount
  shader.fragmentShader='uniform sampler2D iceNoise; uniform float ice;\n'+shader.fragmentShader
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    // The seams disturb the ice as the cryogenic propellant draws down.
    vec4 rime=texture2D(iceNoise,plate*vec2(.0707355,.033));
    vec4 grain=texture2D(iceNoise,plate*vec2(.565884,.25));
    float speck=dot(grain,vec4(.17,.28,.22,.33))-.48;
    float mottling=dot(rime,vec4(.43,.29,.19,.09))-.5;
    float station=plate.y+mottling*.35+.112*speck;
    float oxide=${ship?
     'smoothstep(2.84,3.35,station)*(1.-smoothstep(20.3,20.77,station))*step(plate.x,10.)':
     'smoothstep(-28.94,-28.61,station)*(1.-smoothstep(30.48,30.77,station))*step(plate.x,29.)'};
    float depth=${ship?'ice-.365':'ice-.192'}+mottling*.84+.42*speck;
    depth-=.22*patina+.12*stitch;
    depth-=${ship?'.08*smoothstep(3.,4.,abs(plate.x))':'.085*(1.-smoothstep(-5.4,-5.27,station))'};
    float frost=oxide*smoothstep(.05,.98,depth)*smoothstep(0.,.26,ice);
    float drop=.97-.21*patina-.135*stitch+.196*mottling+.237*speck+.095*(sheet-.5);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.701,.756,.791)*drop,frost);
    metalnessFactor=mix(metalnessFactor,.015,frost);
    roughnessFactor=mix(roughnessFactor,.79+.11*speck,frost);
    ${ship?'':`
     // Fine vertical stringer welds and heat tint along the dry skirt.
     float braced=smoothstep(-7.3,-4.8,plate.y)*(1.-smoothstep(31.3,32.1,plate.y));
     float rib=abs(fract(plate.x*4.52707+.5)-.5);
     float seam=(1.-smoothstep(.035,.078+dx,rib))*min(1.,.04/dx);
     diffuseColor.rgb*=1.-braced*(1.-frost)*(.091*seam+.04*cos(28.44*plate.x)*min(1.,.09/dx));
     diffuseColor.rgb*=mix(vec3(1.),vec3(.47,.37,.31),smoothstep(30.8,34.4,plate.y));
    `}
   `)
 }
 return amount
}
