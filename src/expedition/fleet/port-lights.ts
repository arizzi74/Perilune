import * as T from 'three'
import {clamp,smooth,TAU} from '../../sim/math'
import type {Flight} from '../../sim/flight'
import type {P} from '../../view/model'
import {Yard} from './yard'
import {relativePort} from './orbit'
import {portGuide} from './port-camera'

// Small forward-facing optics with a faint local scattering halo. They
// avoid adding a light or changing the material program of the whole fleet.
let bloom:T.Texture|undefined
function lens(){
 if(bloom)return bloom
 const pixels=new Uint8Array(64*64*4)
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  const i=4*(64*y+x),r=Math.hypot(x-31.5,y-31.5)/32
  const glow=(1-smooth(r,.08,1))/(1+10*r*r)
  pixels[i]=pixels[i+1]=pixels[i+2]=255
  pixels[i+3]=Math.round(255*glow)
 }
 const map=new T.DataTexture(pixels,64,64)
 map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true
 return bloom=map
}

export class PortLights{
 readonly group=new T.Group()
 private markers=new T.MeshBasicMaterial({toneMapped:false})
 private halo=new T.MeshBasicMaterial({map:lens(),transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
 private latches=new T.Group()
 private clock=-1
 constructor(p:Yard,z:number){
  const m=p.m
  const point=(a:number,r:number,d:number):P=>[r*Math.sin(a),r*Math.cos(a),z+d]
  for(const [r,h,w,mat] of [[.82,.016,.028,m.metal],[.919,.016,.009,m.brass],[1.135,.015,.013,m.grey],
   [.606,.024,.009,m.shadow],[.391,.022,.005,m.grey]] as const)p.rim([0,0,z+h],r,w,mat,undefined,48)
  for(let i=0;i<24;i++){
   const a=TAU*(i+.5)/24
   p.tube(point(a,.879,.018),point(a,.879,.04),.026,m.metal,6)
   p.tube(point(a,.879,.038),point(a,.879,.043),.011,m.shadow,6)
   const tab=point(a,1.052,.008)
   p.box([.092,.083,.05],tab,i%2?m.shadow:m.grey,0,[0,0,-a])
   p.box([.059,.024,.006],point(a,1.052,.035),m.brass,0,[0,0,-a])
   if(i%2)continue
   p.box([.043,.107,.008],point(a,.525,.025),m.carbon,0,[0,0,-a])
  }
  for(let i=0;i<4;i++){
   const a=i*TAU/4
   // Two opposed V marks create a clocking cue even on the night side.
   p.box([.027,.371,.008],point(a,.261,.071),m.lamp,0,[0,0,-a])
   p.box([.112,.031,.011],point(a,.444,.073),m.carbon,0,[0,0,-a])
   for(const j of [-1,1]){
    p.box([.031,.126,.014],point(a+j*.068,.704,.048),this.markers,0,[0,0,-a-j*.62])
    p.box([.084,.055,.028],point(a+j*.12,.711,.036),m.shadow,0,[0,0,-a])
   }
   const lensZ=.087
   p.tube(point(a+.185,.704,.036),point(a+.185,.704,lensZ),.043,m.grey,14)
   p.tube(point(a+.185,.704,lensZ),point(a+.185,.704,lensZ+.008),.033,this.markers,12)
   p.plane(.46,.46,point(a+.185,.704,lensZ+.014),this.halo,[0,0,0])
  }
  for(let i=0;i<3;i++){
   const a=TAU*i/3
   for(const j of [-1,1]){
    p.box([.053,.177,.155],point(a+.135*j,1.062,.088),m.metal,.009,[0,0,-a])
    p.box([.034,.142,.019],point(a+.135*j,1.062,.169),m.carbon,0,[0,0,-a])
   }
   p.box([.118,.038,.009],point(a,1.054,.227),this.markers,0,[0,0,-a])
   p.plane(.61,.61,point(a,1.054,.238),this.halo,[0,0,0])
  }
  p.finish(this.group,false)
  for(let i=0;i<12;i++){
   const a=TAU*(i+.5)/12
   p.box([.108,.099,.066],point(a,.968,.078),m.grey,.012,[0,0,-a])
   p.box([.062,.076,.019],point(a,.968,.115),m.metal,0,[0,0,-a])
   p.box([.032,.053,.009],point(a,.963,.127),m.shadow,0,[0,0,-a])
  }
  p.finish(this.latches,false);this.group.add(this.latches)
 }
 update(f:Flight){
  const t=f.s.station!,r=relativePort(f.s,t),guide=portGuide(f,r)
  this.group.visible=r.range<140
  if(!this.group.visible)return
  if(!t.docked)this.clock=-1
  else if(this.clock<0)this.clock=f.time
  const closure=this.clock<0?0:smooth(f.time-this.clock,.08,1.21)
  this.latches.rotation.z=closure*.122
  this.latches.position.z=-.064*closure
  const hue=t.docked?0xecfff9:guide.danger?0xff932d:guide.aligned?0x4eff99:0x55ccff
  this.markers.color.setHex(hue).multiplyScalar(1.7)
  const pulse=.5+.5*Math.cos(TAU*f.time/(t.assist?1.31:2.17))
  this.halo.color.setHex(hue)
  this.halo.opacity=t.docked?.24:clamp(.53+.22*pulse+.18*smooth(r.gap,10,37))
 }
}
