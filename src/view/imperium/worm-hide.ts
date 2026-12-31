import * as T from 'three'
import {clamp,mix,seeded,smooth} from '../../sim/math'

// A square crop of the living surface in linear RGB. Worn ridges expose
// pale mineral inclusions. Narrow stress cracks interrupt the grain that
// runs along the direction of travel. Both height and colour tile exactly.
const width=256
function striae(){
 const random=seeded(912803),size=width*width
 const color=new Uint8Array(size*4),normal=new Uint8Array(size*4)
 const grain=Float32Array.from({length:size},random)
 const height=new Float32Array(size)
 const value=(x:number,y:number,n:number,m:number)=>grain[(x&(n-1))+width*(y&(m-1))]
 const noise=(u:number,v:number,n:number,m:number)=>{
  const x=Math.floor(u*n),y=Math.floor(v*m),a=smooth(u*n-x),b=smooth(v*m-y)
  return mix(mix(value(x,y,n,m),value(x+1,y,n,m),a),
   mix(value(x,y+1,n,m),value(x+1,y+1,n,m),a),b)
 }
 for(let i=0;i<size;i++){
  const u=(i%width)/width,v=Math.floor(i/width)/width
  const drift=u+.053*noise(u,v,8,4)+.007*noise(u,v,32,8)
  const flow=v+.09*noise(u,v,4,4)+.025*noise(u,v,16,16)
  const streak=noise(drift,flow,64,8),lines=noise(drift,flow,128,16)
  const wear=noise(u,v,32,32),chip=noise(u,v,64,64),dust=grain[i]
  const crack=smooth(.12-Math.abs(noise(drift,flow,8,16)-.48),.04,.12)*smooth(chip+.6*wear,.56,.98)
  const exposed=clamp(streak*.6+lines*.3+wear*.4-.32)
  const tone=clamp(.27+.5*exposed+.24*chip+.28*dust-.41*crack,.14,1)
  height[i]=.31*streak+.17*lines+.21*chip+.08*dust-.18*crack+.23*wear
  color[4*i]=255*tone
  color[4*i+1]=255*tone*(.98+.02*exposed)
  color[4*i+2]=255*tone*(.947+.053*exposed)
  color[4*i+3]=255
 }
 const h=(x:number,y:number)=>height[(x&(width-1))+width*(y&(width-1))]
 for(let i=0;i<size;i++){
  const x=i%width,y=Math.floor(i/width)
  const dx=2.15*(h(x-1,y)-h(x+1,y)),dy=2.15*(h(x,y-1)-h(x,y+1))
  const gain=127/Math.hypot(dx,dy,1)
  normal[4*i]=128+dx*gain
  normal[4*i+1]=128+dy*gain
  normal[4*i+2]=128+gain
  normal[4*i+3]=255
 }
 function tile(data:Uint8Array<ArrayBuffer>){
  const t=new T.DataTexture(data,width,width)
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.generateMipmaps=true
  t.minFilter=T.LinearMipmapLinearFilter
  t.magFilter=T.LinearFilter
  t.anisotropy=4
  t.needsUpdate=true
  return t
 }
 return {map:tile(color),normalMap:tile(normal),users:0}
}

let tiles:ReturnType<typeof striae>|undefined
export function wormMaterials(){
 const shared=tiles??=striae()
 shared.users++
 const create=(name:string,roughness:number,metalness:number,bump:number)=>{
  const material=new T.MeshStandardMaterial({name,vertexColors:true,roughness,metalness,
   map:shared.map,normalMap:shared.normalMap,envMapIntensity:.22})
  material.normalScale.setScalar(bump)
  return material
 }
 const shell=create('Weathered scutes',.91,.025,.94)
 const muscle=create('Pharyngeal folds',.98,.20,.43)
 const comb=create('Keratin combs',.73,.02,.38)
 // Site disposal also walks materials. Release the two shared maps
 // whether a site is retired or a lone roaming animal is removed.
 const release=()=>{
  shell.removeEventListener('dispose',release)
  if(--shared.users===0){
   shared.map.dispose()
   shared.normalMap.dispose()
   tiles=undefined
  }
 }
 shell.addEventListener('dispose',release)
 // Past the last fold the lining is fully occluded from sky and sun.
 const throat=new T.MeshBasicMaterial({name:'Throat depth',vertexColors:true})
 return [shell,muscle,comb,throat]
}
