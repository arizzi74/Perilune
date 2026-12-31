import * as T from 'three'
import {randomSequence,tau} from './forms'
import type {Site} from './site'

const ease=(t:number)=>T.MathUtils.smoothstep(t,0,1)

// Ink-dark exhaust reads against the pale sky. A turbulent, tapered tail
// ends in a dark bead. Its direction is supplied by each projectile's path.
function smoke(){
 const w=48,h=192,data=new Uint8Array(w*h*4)
 const random=randomSequence(9838)
 const wind=Float32Array.from({length:48},()=>random()-.5)
 for(let row=0;row<h;row++)for(let col=0;col<w;col++){
  const t=(row+.5)/h,pos=t*46,k=Math.floor(pos)
  const gust=T.MathUtils.lerp(wind[k],wind[k+1],pos-k)
  const shift=Math.sin(t*7.5)*.11+.073*Math.sin(18*t)+gust*.089
  const u=(col+.5)*2/w-1-shift
  const r=(.29+.108*Math.sin(t*34)+.18*gust)*(.72+1.3*t)*(1-.66*t)
  const d=u*u/(r*r)
  const grain=.45+.55*random()
  const streak=(Math.exp(-d*7)*.91+Math.exp(-d*.7)*.48*grain)*ease(t*7)*ease((1-t)*18)
  const bead=Math.exp(-24*u*u-1210*(t-.95)**2)
  const i=(row*w+col)*4
  data[i]=data[i+1]=data[i+2]=255
  data[i+3]=255*Math.min(1,streak+.83*bead)
 }
 const map=new T.DataTexture(data,w,h)
 map.minFilter=T.LinearMipmapLinearFilter
 map.magFilter=T.LinearFilter
 map.generateMipmaps=true
 map.needsUpdate=true
 return map
}

export function inkBursts(s:Site){
 const map=smoke(),plane=new T.PlaneGeometry(1,1)
 const random=randomSequence(s.grain+731)
 // The particles travel in world space. Only the width of each ribbon
 // faces the eye. A high pass reveals the same three-dimensional burst.
 const facing=new T.Vector3(),length=new T.Vector3(),across=new T.Vector3(),normal=new T.Vector3()
 const matrix=new T.Matrix4(),mid=new T.Vector3()
 function shell(x:number,y:number,z:number,r:number,phase:number,n:number){
  const mat=new T.MeshBasicMaterial({color:0x080808,map,transparent:true,side:T.DoubleSide,
   depthWrite:false,forceSinglePass:true,alphaTest:.008,fog:false})
  const mesh=new T.InstancedMesh(plane,mat,n)
  mesh.name='Ink burst'
  mesh.position.set(x,y,z)
  mesh.boundingSphere=new T.Sphere(new T.Vector3(),r*1.95)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.visible=false
  s.group.add(mesh)
  const rays=Array.from({length:n},()=>{
   const tilt=random()*2-1,t=random()*tau,h=Math.sqrt(1-tilt*tilt)
   const direction=new T.Vector3(Math.cos(t)*h,tilt,Math.sin(t)*h)
   return {direction,reach:r*(.29+random()**.59*.76),width:r*(.047+.107*random()),speed:.61+.65*random()}
  })
  let last=NaN,lastLow=false
  const lastEye=new T.Vector3()
  s.animate.push((time,eye,low)=>{
   const t=s.reduced?.matches?0:time,age=((t+phase)%8+8)%8
   const distance=eye.distanceTo(mesh.position)
   const fade=ease(age/.66)*ease((8-age)/3.3)*ease((distance-56)/150)*ease((8300-distance)/3500)
   mesh.visible=fade>.003&&s.day>.08
   if(!mesh.visible)return
   // Preserve the near infrared contrast. At the approach fix the haze
   // attenuates the dark powder along with the refinery skyline.
   const haze=ease((distance-1350)/4100)
   mat.color.setScalar(.002+.124*haze)
   mat.opacity=fade*(.78+.22*s.day)*(1-.4*haze)
   if(t===last&&eye.equals(lastEye)&&low===lastLow)return
   last=t;lastEye.copy(eye);lastLow=low
   const count=low?Math.ceil(n*.48):n
   for(let i=0;i<count;i++){
    const {direction,reach,width,speed}=rays[i]
    // Drag limits the initial spread. A westerly wind carries the suspended
    // powder as the dense tips fall faster than the newly formed smoke.
    const radius=reach*(1-Math.exp(-age*speed))
    const fall=2.74*age**2,drift=age*(3.3+.74*speed)
    const inner=radius*ease((age-2.7)/6.7)*.74
    mid.copy(direction).multiplyScalar((inner+radius)*.5)
    mid.y-=fall*.62;mid.x+=drift
    length.copy(direction).multiplyScalar(radius-inner)
    length.y-=fall*.71
    facing.copy(eye).sub(mesh.position).sub(mid)
    across.crossVectors(length,facing).normalize()
    across.multiplyScalar(width*(.62+age*.24)*(low?1.27:1)*(i%2?1:-1))
    normal.crossVectors(across,length).normalize()
    matrix.makeBasis(across,length,normal).setPosition(mid)
    mesh.setMatrixAt(i,matrix)
   }
   mesh.count=count
   mesh.instanceMatrix.clearUpdateRanges()
   mesh.instanceMatrix.addUpdateRange(0,count*16)
   mesh.instanceMatrix.needsUpdate=true
  })
  return mat
 }
 const primary=shell(767,488,-291,192,1.31,108)
 shell(-668,586,-305,149,4.96,87)
 shell(1387,521,-415,139,6.51,73)
 primary.addEventListener('dispose',()=>map.dispose())
}
