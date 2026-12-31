import * as T from 'three'
import {smooth} from '../../sim/math'
import {randomSequence,tau} from './forms'
import type {Site} from './site'

export type Shoal=readonly [x:number,z:number,rx:number,rz:number]
type Spout={x:number,z:number,phase:number,energy:number}
const period=6.92
const swellAt=(t:number)=>.95+.115*Math.sin(t*.214)+.075*Math.sin(t*.079)

// A tile of torn foam for the face of the waves, and a softer, feathered
// cloud of fine drops. Both masks are local to the headland.
function froth(spray=false){
 const n=spray?96:192,data=new Uint8Array(4*n*n)
 const random=randomSequence(15141),cells=Float32Array.from({length:128**2},random)
 function noise(x:number,y:number,n:number){
  const u=Math.floor(x),v=Math.floor(y),a=smooth(x-u),b=smooth(y-v)
  const l=u&(n-1),r=(u+1)&(n-1),i=(v&(n-1))*128,j=((v+1)&(n-1))*128
  return (cells[l+i]*(1-a)+cells[r+i]*a)*(1-b)+(cells[l+j]*(1-a)+cells[r+j]*a)*b
 }
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const u=i/n,v=j/n
  const x=u+noise(u*8,v*8,8)*.081,y=v+noise(v*8,u*8,8)*.081
  const f=noise(x*8,y*8,8)*.4+noise(x*32,y*32,32)*.3+noise(x*64,y*64,64)*.2+random()*.1
  const k=4*(i+n*j)
  const value=255*(spray?1:.69+.31*smooth(f,.28,.66))
  data[k]=data[k+1]=data[k+2]=value
  const radius=(u-.5)**2+(v-.5)**2
  data[k+3]=255*(spray?smooth(.235-radius,0,.19)*smooth(f,.31,.72):.16+.84*smooth(f,.32,.61))
 }
 const map=new T.DataTexture(data,n,n)
 if(!spray)map.wrapS=map.wrapT=T.RepeatWrapping
 map.minFilter=T.LinearMipmapLinearFilter
 map.magFilter=T.LinearFilter
 map.generateMipmaps=true
 map.needsUpdate=true
 return map
}

// Merge overlapping footprints into one strip of shallows, measured from the
// exposed waterline. This keeps white water out of the sheltered rock faces.
function shallows(reefs:Shoal[]){
 const stride=6,width=285,height=145
 const dist=new Float32Array(width*height).fill(1000)
 for(const [x,z,r,d] of reefs){
  const a=(x+1030)/stride,b=(z+650)/stride
  const u=(r+68*Math.sqrt(r/d))/stride,v=(d+68*Math.sqrt(d/r))/stride
  for(let j=Math.max(0,Math.floor(b-v));j<=Math.min(height-1,b+v);j++){
   for(let i=Math.max(0,Math.floor(a-u));i<=Math.min(width-1,a+u);i++){
    const dx=(i-a)*stride/r,dz=(j-b)*stride/d
    const l=(Math.sqrt(dx*dx+dz*dz)-1)*Math.sqrt(r*d)
    const k=j*width+i
    dist[k]=Math.min(dist[k],l)
   }
  }
 }
 const ids=new Int32Array(dist.length).fill(-1)
 const positions:number[]=[],uv:number[]=[],indices:number[]=[],waves:number[]=[]
 const random=randomSequence(5103),spouts:Spout[]=[]
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const k=j*width+i,d=dist[k]
  if(d< -16||d>64)continue
  const x=i*stride-1030,z=j*stride-650
  if(z< -607||x< -998)continue
  const fade=smooth(z,-600,-492)*smooth(x,-991,-836)*smooth(d,-14,-4)*(1-smooth(d,17,57))
  const phase=(z*.94+x*.32)*tau/55+.58*Math.sin(x*.038)+.22*Math.cos(z*.13)
  const cross=(z*.61-x*.79)*tau/32
  const wash=1-smooth(d,1,18)
  const p=ids[k]=positions.length/3
  positions.push(x,-1,z)
  uv.push((x*.94-z*.32)/45,(z*.94+x*.32)/31)
  waves.push(Math.sin(phase),Math.cos(phase),Math.sin(cross),Math.cos(cross),fade,wash,.67+.53*random(),x,z)
  if(i&&j&&ids[k-1]>=0&&ids[k-width]>=0&&ids[k-width-1]>=0){
   indices.push(ids[k-width-1],ids[k-1],p,ids[k-width-1],p,ids[k-width])
  }
  if(fade>.93&&d>0&&d<=6&&dist[k+width]>d+1.4&&random()<.32){
   spouts.push({x,z,phase,energy:.6+random()*.83})
  }
 }
 const geo=new T.BufferGeometry()
 const vertices=new T.Float32BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage)
 const colors=new T.BufferAttribute(new Float32Array(vertices.count*4),4).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',vertices)
 geo.setAttribute('color',colors)
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(indices)
 geo.computeBoundingSphere()
 geo.boundingSphere!.radius+=7
 const map=froth()
 const material=new T.MeshBasicMaterial({map,vertexColors:true,transparent:true,side:T.DoubleSide,
  depthWrite:false,forceSinglePass:true})
 material.addEventListener('dispose',()=>map.dispose())
 const mesh=new T.Mesh(geo,material)
 mesh.name='Caladan surf'
 mesh.renderOrder=-2
 return {mesh,vertices,colors,map,waves:Float32Array.from(waves),spouts}
}

// Two crossing swells steepen over the reef. The longer swell travels
// shoreward, curls forward and leaves a streak of foam behind each crest.
export function breakers(s:Site,reefs:Shoal[]){
 const {mesh,vertices,colors,map,waves,spouts}=shallows(reefs)
 s.group.add(mesh)
 const spray=saltSpray(s,spouts)
 let last=NaN
 s.animate.push((time,eye,low)=>{
  const distance=Math.hypot(eye.x+216,eye.y,eye.z+273)
  const far=low?1860:3200
  mesh.visible=distance<far
  const t=s.reduced?.matches?0:low?Math.floor(time*18)/18:time
  const phase=t*tau/period,swell=swellAt(t)
  spray(t,phase,eye,low,distance)
  if(!mesh.visible)return
  mesh.material.color.setScalar(.074+.926*s.day)
  mesh.material.opacity=1-smooth(distance,far*.69,far)
  if(t===last)return
  last=t
  const sn=Math.sin(phase),cs=Math.cos(phase),sn2=Math.sin(phase*1.41),cs2=Math.cos(phase*1.41)
  for(let i=0,j=0;i<vertices.count;i++,j+=9){
   const face=waves[j+1]*cs-waves[j]*sn,cross=waves[j+3]*cs2-waves[j+2]*sn2
   const forward=waves[j]*cs+waves[j+1]*sn
   const fade=waves[j+4],wash=waves[j+5]
   const ridge=(.5+.5*face)**2,crest=ridge*ridge,slop=.5+.5*cross
   const h=fade*(.41+waves[j+6]*(.67*slop+swell*crest*(2.14+1.9*wash+slop)))
   const roll=forward*fade*(1.16+1.84*crest)
   vertices.setXYZ(i,waves[j+7]-.32*roll,-1.12+h,waves[j+8]-.94*roll)
   const white=smooth(crest+wash*.61+slop*.24+forward*.18,.24,1.05)
   colors.setXYZW(i,.031+.91*white,.132+.85*white,.167+.83*white,
    fade*(.31+.46*white+.21*wash))
  }
  map.offset.set(-.023*t,.122*t)
  vertices.needsUpdate=colors.needsUpdate=true
 })
}

function saltSpray(s:Site,spouts:Spout[]){
 const map=froth(true)
 const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,forceSinglePass:true,side:T.DoubleSide})
 material.addEventListener('dispose',()=>map.dispose())
 const count=10
 const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),material,spouts.length*count)
 mesh.name='Windblown salt spray'
 mesh.visible=false
 mesh.renderOrder=1
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 mesh.boundingSphere=new T.Sphere(new T.Vector3(-218,16,-246),909)
 s.group.add(mesh)
 const random=randomSequence(1415)
 const seeds=Float32Array.from({length:spouts.length*count*5},random)
 const axis=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3(),matrix=new T.Matrix4()
 const lastEye=new T.Vector3()
 let last=NaN,lastLow=false
 return (t:number,phase:number,eye:T.Vector3,low:boolean,distance:number)=>{
  const far=low?1370:2200
  if(distance>=far||s.reduced?.matches){mesh.visible=false;last=NaN;return}
  material.color.setScalar(.059+.941*s.day)
  material.opacity=(low?.71:.55)*(1-smooth(distance,far*.74,far))
  if(last===t&&lastEye.equals(eye)&&low===lastLow)return
  last=t;lastEye.copy(eye);lastLow=low
  let written=0
  for(let i=0;i<spouts.length;i++){
   const {x,z,phase:shift,energy}=spouts[i]
   const age=(((phase+shift+.54)%tau+tau)%tau)*period/tau
   if(age>5.5)continue
   // Sample at impact so the droplets follow ballistic arcs even as
   // a larger set of waves starts building behind the rocks.
   const impact=t-age
   const wave=swellAt(impact)*(.89+.11*Math.sin(.63*impact-x*.089+z*.017))
   for(let j=0;j<(low?3:count);j++){
    const k=(i*count+j)*5,a=age-seeds[k]*.74
    if(a<=0)continue
    const velocity=Math.min(22,(8+seeds[k+1]*10)*energy*wave)
    const vy=velocity-a*9.8,height=1+a*(velocity-a*4.9)
    if(height< -1)continue
    const vx=(seeds[k+2]-.41)*11+1.5*a,vz=seeds[k+3]*5-1.6
    const px=x+vx*a,pz=z+vz*a
    const width=(j<4?6.6:.93)*(.54+seeds[k+4])*smooth(a,0,.43)*smooth(height,-1,3)
    const h=(j<4?1.8:3.1)*width
    axis.set(eye.x-px,eye.y-height,eye.z-pz).normalize()
    up.set(vx,Math.max(3,vy),vz)
    right.crossVectors(up,axis).normalize()
    up.crossVectors(axis,right)
    if(j%2){right.negate();up.negate()}
    matrix.makeBasis(right.multiplyScalar(width),up.multiplyScalar(h),axis).setPosition(px,height,pz)
    mesh.setMatrixAt(written++,matrix)
   }
  }
  mesh.count=written
  mesh.visible=written>0
  mesh.instanceMatrix.clearUpdateRanges()
  mesh.instanceMatrix.addUpdateRange(0,written*16)
  mesh.instanceMatrix.needsUpdate=true
 }
}
