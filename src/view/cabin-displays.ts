import * as T from 'three'
import {clamp,LIGHT,RAD,TAU,v} from '../sim/math'
import {deepView,findGalaxy,lyLabel} from '../expedition/deep/model'
import {contactWorldPoint} from '../expedition/deep/contact-geometry'
import type {Flight} from '../sim/flight'
import {hullAttitude} from '../sim/ship'
import {kiteMotion} from '../sim/kite-flight'
import {approachZ,clearRadius,linerClearance} from '../sim/heighliner'
import {B} from '../sim/world'
import {hasDedicatedDrive,type VehicleId} from '../sim/vehicles'
import {driveName,driveMarks} from '../sim/drive'
import {relativePort,stations} from '../expedition/fleet/orbit'
import {rescueGap} from '../expedition/fleet/rescue'
import {survival} from '../expedition/survival'
import type {P,Parts} from './model'

// A pair of physical screens uses one sRGB texture, shared by every deck.
// Keep the two panes legible on a narrower console in portrait orientation.
const names:Record<VehicleId,string>={
 ornithopter:'KITE',lighter:'SPICE',ixian:'IX',
 viper:'VIPER  VIIb',pl01:'PL   01',starship:'SHIP',galactica:'CV   73',dragon:'DRAGON',soyuz:'TMA',shuttle:'OV',apollo:'CSM',
 eagle:'LM',nuclear:'NTR',modular:'MRD',aurora:'AURORA',lyra:'LYRA',asterion:'ASTERION',enterprise:'1701-D'
}
function colors(id:VehicleId){
 if(id==='ornithopter')return ['#1a0f06','#ffb667','#ffefd2','#916645','#76522b']
 if(id==='lighter')return ['#180d09','#ff945f','#fff4dc','#885239','#613528']
 if(id==='ixian')return ['#051813','#9cffe0','#f4ffef','#356756','#29473b']
 if(id==='galactica'||id==='nuclear')return ['#140a06','#f9b250','#fff2c2','#75431d','#582710']
 if(id==='soyuz'||id==='apollo')return ['#021610','#70f6b2','#ceffda','#2a7556','#174331']
 if(id==='eagle')return ['#151301','#efe975','#fffcd8','#716b29','#48411b']
 if(id==='shuttle')return ['#070b1a','#a7d6ff','#deedff','#374c82','#23416a']
 if(id==='modular')return ['#04121a','#7fefda','#eff8ec','#347b72','#194a51']
 if(id==='aurora')return ['#05171c','#84ffeb','#f6fff1','#376871','#28554e']
 if(id==='asterion')return ['#03151b','#7ee9ff','#ebffff','#236269','#284c55']
 if(id==='enterprise')return ['#100d17','#ffd59d','#fff3e1','#805169','#594866']
 if(id==='lyra')return ['#170f1e','#fac3ff','#fff3dd','#795376','#5a456b']
 return ['#04111c','#59d9ff','#e7fcff','#326482','#173b55']
}
const magnitude=(n:number,suffix='')=>{
 const sign=n<0?'−':''
 const x=Math.abs(n)
 return sign+(x<10000?x.toFixed(x<10?2:x<100?1:0)+' m':x<1e10?(x/1e3).toFixed(x<1e6?1:0)+' km':x<1e15?(x/1e9).toFixed(1)+' Gm':(x/9.46073e15).toPrecision(3)+' ly')+suffix
}
const pressure=(p:number)=>p<.001?'VAC':p<1?p.toFixed(2)+' Pa':p<1000?p.toFixed(0)+' Pa':p<1e6?(p/1000).toFixed(1)+' kPa':(p/1e6).toPrecision(3)+' MPa'
const angle=(x:number)=>Math.round(x/RAD)+'°'
export function wingReadout(f:Flight){
 const {hz,amplitude,fold}=kiteMotion(f)
 if(fold>.98)return 'STOWED'
 if(fold>.15)return 'SWEEP'
 if(amplitude<.003)return 'LOCKED'
 if(amplitude<.14)return 'GLIDE'
 return hz.toFixed(1)+' Hz'
}
const compactFieldSpeed=new Intl.NumberFormat('en-US',{notation:'compact',maximumSignificantDigits:4})
const fullFieldSpeed=new Intl.NumberFormat('en-US',{maximumSignificantDigits:4})
export function fieldSpeedReadout(speed:number,compact=true):[string,string]{
 if(speed>1e6){
  const c=speed/LIGHT
  const reading=c<1?String(Number(c.toFixed(4))):(compact?compactFieldSpeed:fullFieldSpeed).format(c)
  return [reading,'c']
 }
 if(speed>=1000)return [(speed/1000).toFixed(speed>=100000?1:2),'km/s']
 return [speed.toFixed(speed<10?2:1),'m/s']
}
// The physical left screen tracks the chosen line of sight. At the gate
// show the centre of the passage lane instead of the occupied hub.
export function bridgeSight(f:Flight){
 const d=f.s.deep
 if(!d)return
 const g=findGalaxy(d.look),lane=d.id==='gate'
 const aim=g?g.center.clone().sub(deepView(f)!.eye):
  (lane?v(...contactWorldPoint([3800,0,0])):v()).sub(v(...d.local))
 const range=g?lyLabel(aim.length()):magnitude(aim.length())
 const name=g?.number??(lane?'PASSAGE':'CHOIR')
 const local=aim.normalize().applyQuaternion(f.s.q.clone().invert())
 const theta=Math.acos(clamp(-local.z,-1,1))
 const scale=Math.min(theta*2/Math.PI,1)/Math.max(1e-10,Math.hypot(local.x,local.y))
 return {name,range,x:-local.x*scale,y:local.y*scale,aft:local.z>0}
}

// The field dial shows actual translation once energized. Keep the preset
// and its unit visible on standby, separate from the inertial speed.
export function bridgeDrive(f:Flight){
 const s=f.s
 if(!hasDedicatedDrive(s.vehicle))return
 const level=f.ap&&!f.guidance?.cruise?0:s.fieldLevel
 const label=f.jump?'JUMP':f.ap&&!f.guidance?.cruise?'GUIDANCE':driveName(s.vehicle,level).toUpperCase()
 const value=f.jump?Math.round(clamp(f.jump.age/f.jump.duration)*100)+'%':level?
  s.fieldSpeed?fieldSpeedReadout(s.fieldSpeed).join(' '):driveMarks[level]:Math.round(s.burn*100)+'%'
 const status=f.jump?'TRANSIT':s.fieldSpeed?'FIELD':level?'SET':'POWER'
 return {label,value,status,readout:status==='SET'?'SET '+value:value,heat:Math.round(s.driveHeat*100)+'%'}
}

export function bridgeHeighliner(f:Flight){
 const pilot=f.liners.pilot
 if(!pilot)return
 const margin=clearRadius-linerClearance(f.s)-Math.hypot(pilot.p.x,pilot.p.y)
 return {
  route:B[pilot.from].name.toUpperCase()+' → '+B[pilot.to].name.toUpperCase(),
  status:pilot.auto?'GUIDED':'MANUAL',
  speed:fieldSpeedReadout(pilot.velocity.length()).join(' '),
  reversing:pilot.speed<-.5,
  range:magnitude(Math.max(0,approachZ+pilot.p.z)),
  clearance:magnitude(Math.max(0,margin)),
  progress:pilot.progress,
  edge:pilot.edge,
 }
}

export class CockpitDisplays{
 private paper=typeof document==='undefined'?undefined:document.createElement('canvas')
 private screen=new T.MeshBasicMaterial({toneMapped:false})
 overlay=false
 private state=''
 private last=-Infinity
 constructor(){
  if(!this.paper)return
  this.paper.width=896;this.paper.height=224
  const map=new T.CanvasTexture(this.paper)
  map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  this.screen.map=map
 }
 owns(material:T.Material){return this.screen===material}
 mount(p:Parts,w:number,h:number,x:number,y:number,z:number,rot?:P){
  for(const s of [-1,1]){
   const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv
   for(let j=0;j<uv.count;j++)uv.setX(j,(s===1?.5:0)+.002+uv.getX(j)*.496)
   p.record(g,this.screen,[s*x,y,z],rot)
  }
 }
 update(f:Flight,compact:boolean){
  if(!this.paper)return
  const {s,d,clock}=f,pilot=f.liners.pilot,id=s.vehicle,t=s.station
  const h=pilot?undefined:survival(f),drive=pilot?undefined:bridgeDrive(f)
  const survey=id==='aurora'||id==='lyra'||!!drive
  const hud=document.getElementById('hud')
  const overlay=this.overlay=!!hud&&!hud.hidden&&!document.body.classList.contains('clean')
  const passage=pilot?[pilot.from,pilot.to,pilot.auto,pilot.edge,f.paused,
   f.paused?pilot.p.toArray():undefined,f.paused?pilot.velocity.toArray():undefined].join('/'):''
  const key=[id,d.id,f.target,f.gateTarget,f.startCount,compact,overlay,globalThis.innerWidth,s.control,f.ap,t?.id,t?.docked,t?.assist,s.rescue?.status,
   s.burn>.01,id==='ornithopter'&&s.onGround,s.fieldLevel,!!s.fieldSpeed,!!f.jump,!!s.descent,h?.lastAlarm,h?.enabled,s.deep?.id,s.deep?.look,passage].join()
  if(key===this.state&&(f.paused||clock>=this.last&&clock-this.last<(t?.assist ? .084 : .165)))return
  this.state=key;this.last=clock
  const c=this.paper.getContext('2d')!,[paper,ink,white,line,earth]=colors(id)
  const hot=s.skin>900||s.load>6||s.driveHeat>.86,warning=hot||!!h?.lastAlarm
  const wings=id==='ornithopter'&&!warning?wingReadout(f):undefined
  const amber='#ffbb69',red='#ff684c'
  const color=warning?red:ink
  const box=(x:number,y:number,w:number,h:number,fill:string)=>{
   c.fillStyle=fill;c.fillRect(x,y,w,h)
  }
  const text=(x:number,y:number,size:number,str:string,col=white,max=400)=>{
   c.fillStyle=col
   c.font='600 '+size+'px "IBM Plex Mono",monospace'
   c.fillText(str,x,y,max)
  }
  const circle=(x:number,y:number,r:number,col:string,width=3,start=0,end=TAU)=>{
   c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.arc(x,y,r,start,end);c.stroke()
  }
  const bar=(x:number,y:number,w:number,value:number,col=ink)=>{
   for(let i=0;i<20;i++)box(x+i*w/20,y,w/20-3,13,i<20*value?col:line)
  }
  const pfd=(x:number,y:number,scale:number)=>{
   const n=d.n.clone().applyQuaternion(hullAttitude(s).invert())
   const pitch=Math.asin(clamp(-n.z,-1,1)),roll=Math.atan2(n.x,n.y)
   c.save();c.translate(x,y);c.scale(scale,scale)
   circle(0,0,94,line,3)
   c.save()
   c.rotate(roll)
   for(let i=0;i<36;i++){
    box(-1.6,98,3.2,i%3===0?13:7,i%3===0?white:line)
    c.rotate(TAU/36)
   }
   c.beginPath();c.arc(0,0,90,0,TAU);c.clip()
   box(-96,-96,192,192,'#123f61')
   c.translate(0,pitch*103)
   box(-96,0,192,276,id==='dragon'||id==='pl01'||id==='shuttle'?'#79442b':earth)
   box(-105,-2,210,4,white)
   for(let j=-9;j<=9;j++)if(j){
    const len=j%2?34:73
    box(-len*.5,j*18-1.6,len,3.2,white)
   }
   c.restore()
   for(const k of [-1,1]){
    box(k*46-22,-3,44,6,amber)
    box(k*24-3,-3,6,14,amber)
   }
   circle(0,0,6,amber,5)
   c.restore()
   return pitch
  }
  const scope=(x:number,y:number,offsetX:number,offsetY:number)=>{
   for(const r of [45,88,103])circle(x,y,r,line,3)
   box(x-110,y-1.5,220,3,ink);box(x-1.5,y-110,3,220,ink)
   const gain=91/Math.max(1,Math.hypot(offsetX,offsetY))
   circle(x-offsetX*gain,y+offsetY*gain,12,Math.hypot(offsetX,offsetY)<.32?'#83ffc5':amber,9)
   circle(x,y,22,white,3)
  }
  c.save()
  c.scale(.7,.7)
  box(0,0,1280,320,paper)
  const liner=bridgeHeighliner(f)
  if(liner){
   // The visible lanes between HUD elements are narrower than the two
   // physical panes. Keep the same readings in both layouts.
   const hudLanes=overlay&&!compact&&globalThis.innerWidth>=953
   const x=hudLanes?304:24,y=665,w=hudLanes?300:590
   const percent=Math.floor(liner.progress*100)
   box(x,69,w,3,line)
   box(y,69,w,3,line)
   text(x,52,38,'HEIGHLINER',ink,w)
   text(x,143,compact?67:56,liner.route,white,w)
   text(x,200,34,liner.reversing?'REL SPEED / REVERSE':'REL SPEED',liner.reversing?amber:ink,w)
   text(x,283,compact?91:76,liner.speed,white,w)
   text(y,52,38,liner.status,ink,w*.63)
   c.textAlign='right'
   text(y+w,52,38,percent+'%',white,w*.35)
   c.textAlign='left'
   text(y,118,36,'TO RELEASE',ink,w)
   text(y,204,compact?91:76,liner.range,white,w)
   bar(y,227,w,Math.floor(liner.progress*20)/20)
   text(y,291,34,'CLEARANCE '+liner.clearance,liner.edge?amber:ink,w)
   if(id==='apollo'||id==='soyuz'||id==='galactica'||id==='eagle')for(let y=1;y<320;y+=6)box(0,y,1280,1,'#00000034')
   c.restore()
   this.screen.map!.needsUpdate=true
   return
  }
  const sight=bridgeSight(f)
  if(sight&&(!survey||!overlay)){
   const tight=compact||overlay&&globalThis.innerWidth<953
   const x=tight?32:overlay?314:27
   const y=overlay?655:672
   const width=tight?533:overlay?280:303
   const label=sight.name.toUpperCase()
   const left=overlay?'RNG '+label:names[id]+' / '+label+(tight&&sight.aft?' / AFT':'')
   const right=drive?.label??(f.jump?'FOLD':f.ap?'AUTO':s.control.toUpperCase())
   const panel=tight?555:overlay?245:294
   if(!tight){
    const cx=overlay?151:482,cy=168
    scope(cx,cy,sight.x,-sight.y)
    // An amber perimeter marks a target behind the flight deck.
    if(sight.aft){
     circle(cx,cy,99,amber,5)
     text(cx-33,303,34,'AFT',amber,73)
    }
   }
   text(x,60,tight?49:37,left,tight&&sight.aft?amber:ink,overlay?width:563)
   text(x,164,tight?79:55,sight.range,white,width)
   text(x,249,tight?60:41,magnitude(d.speed,'/s'),ink,width)
   if(!overlay){
    box(x,77,577,2,line)
    box(y,77,574,2,line)
   }
   text(y,60,tight?47:37,right,ink,panel)
   text(y,159,tight?73:52,drive?.readout??(Math.round(100*s.prop/s.spec.propellant)+(survey?'% H₂':'% PROP')),white,tight?555:panel)
   text(y,251,tight?50:34,drive?'COILS '+drive.heat:id==='aurora'?'DRIVE '+Math.round(100*s.driveHeat)+'%':h?pressure(h.pressure*1000):'ΔV '+magnitude(s.deltaV,'/s'),hot?red:amber,tight?547:panel)
   if(!tight){
    const bx=overlay?933:985
    bar(bx,118,264,clamp(s.prop/s.spec.propellant),ink)
    bar(bx,158,264,clamp(s.burn),white)
    bar(bx,198,264,drive||id==='aurora'?s.driveHeat:clamp(s.skin/1200),hot?red:amber)
   }
   c.restore()
   this.screen.map!.needsUpdate=true
   return
  }
  // The HUD occupies both lower corners and the center. In this view
  // concentrate secondary readouts in the two free lanes. On compact
  // field-drive consoles, reserve the inner edge for the speed readout.
  if(overlay){
   const port=t?relativePort(s,t):undefined
   const gap=port?.gap??(s.rescue?rescueGap(s):0),near=d.height<1e4&&d.id!=='sun'
   const l=compact||globalThis.innerWidth<953
   const left=id==='pl01'?84:364,right=id==='pl01'?990:677
   const compassX=l?342:survey?176:id==='pl01'?465:158
   c.globalAlpha=l?.43:.37
   let pitch=0
   if(sight&&survey)scope(compassX,158,sight.x,-sight.y)
   else pitch=pfd(compassX,158,1.04)
   // Keep the compact wing readout inboard of the touch throttle.
   const meterX=l?(wings?677:780):survey?1032:id==='pl01'?680:975
   const meterWidth=l?375:survey?205:264
   const thermal=drive||id==='aurora'?s.driveHeat:clamp(s.skin/1200)
   if(l&&drive){
    bar(675,192,424,clamp(s.prop/s.spec.propellant))
    bar(675,233,424,thermal,hot?red:amber)
    bar(675,274,424,clamp(s.burn),white)
    c.globalAlpha=.95
    text(675,63,45,drive.status==='FIELD'?'FIELD SPEED':drive.label,ink,490)
    text(675,156,78,drive.readout,white,558)
   }else{
    bar(meterX,148,meterWidth,clamp(s.prop/s.spec.propellant))
    bar(meterX,186,meterWidth,thermal,hot?red:amber)
    bar(meterX,224,meterWidth,clamp(s.burn),white)
    if(wings){
     c.globalAlpha=.95
     const share=f.port?.wingShare
     text(meterX,61,37,share?'LIFT '+Math.round(share*100)+'%':'WINGS',ink,meterWidth)
     text(meterX,121,l?50:54,wings,white,meterWidth)
    }
   }
   if(!l&&survey){
    c.globalAlpha=.95
    const heat=id==='aurora'?Math.round(s.driveHeat*100)+'%':Math.round(s.skin)+' K'
    if(drive){
     text(303,83,36,drive.label,ink,275)
     text(303,175,54,drive.value,white,275)
     text(303,231,27,drive.status,ink,275)
    }else if(!sight){
     const docking=port||s.rescue
     const speed=port?.closing??(s.rescue?-s.rescue.u[1]:d.vr-d.surfaceRate)
     text(303,83,36,docking?'CLOSING':'VERT SPEED',ink,205)
     text(303,175,54,magnitude(speed,'/s'),white,205)
    }
    text(839,83,36,drive?'COIL HEAT':id==='aurora'?'DRIVE HEAT':'HULL TEMP',ink,181)
    text(839,175,54,drive?.heat??heat,hot?red:white,181)
   }else if(!l){
    c.globalAlpha=.95
    const line1=port||s.rescue?'RANGE':near?'RADAR':'PITCH'
    const line2=port||s.rescue?magnitude(gap):near?magnitude(d.height):angle(pitch)
    const closing=port?.closing??(s.rescue?-s.rescue.u[1]:0)
    const line3=port||s.rescue?closing.toFixed(2)+' m/s':magnitude(d.vr-d.surfaceRate,'/s')
    text(left,71,42,line1,ink,228)
    text(left,144,63,line2,white,230)
    text(left,228,48,line3,ink,229)
    text(right,71,42,h?'CABIN':'EXT',ink,230)
    text(right,144,59,h?pressure(h.pressure*1000):pressure(d.air.pressure),h&&h.pressure<52?red:white,228)
    text(right,228,48,Math.round(s.skin)+' K',hot?red:amber,226)
   }
   c.restore()
   this.screen.map!.needsUpdate=true
   return
  }
  if(compact){
   // A narrow display has space for two genuine readings at arm's length.
   // Keep numerical flight and life-support data larger than the legends.
   const port=t?relativePort(s,t):undefined
   const near=d.height<10000&&d.id!=='sun'
   const metric=port||s.rescue?'RANGE':near?'RADAR':'ALT'
   const first=port||s.rescue?magnitude(port?.gap??rescueGap(s)):magnitude(near?d.height:d.alt)
   const second=port||s.rescue?(port?.closing??-s.rescue!.u[1]).toFixed(2)+' m/s':magnitude(near?d.vr-d.surfaceRate:d.speed,'/s')
   text(25,65,58,metric,ink,307)
   text(328,65,50,t?stations[t.id].short.toUpperCase():s.rescue?'CREW':names[id],ink,284)
   text(25,177,98,first,white,590)
   text(25,278,83,second,ink,590)
   text(665,65,58,drive?.label??(h?'CABIN':'EXT'),ink,291)
   text(987,65,49,drive?'COILS '+drive.heat:id==='aurora'?'DRIVE '+Math.round(s.driveHeat*100)+'%':Math.round(s.skin)+' K',hot?red:amber,261)
   text(665,171,96,drive?.readout??(h?pressure(h.pressure*1000):pressure(d.air.pressure)),h&&h.pressure<52?red:white,585)
   bar(665,194,587,clamp(s.prop/s.spec.propellant),color)
   text(665,287,69,wings&&d.air.density>.001?'WINGS '+wings:'ΔV '+magnitude(s.deltaV,'/s'),ink,585)
   c.restore()
   this.screen.map!.needsUpdate=true
   return
  }
  const left=335
  const top=(label:string)=>{
   text(22,51,36,label,ink,584)
   box(21,67,595,3,line)
  }
  const metric=(label:string,value:string)=>{
   text(22,127,33,label,ink,left-10)
   text(22,195,62,value,white,left)
  }
  if(t||s.rescue){
   const port=t?relativePort(s,t):undefined
   const gap=port?.gap??rescueGap(s),closing=port?.closing??-s.rescue!.u[1]
   top((t?stations[t.id].short.toUpperCase():'RESCUE')+'  /  '+(t?.docked||s.rescue?.status==='latched'?'LATCHED':'DOCK'))
   scope(486,186,port?.error.x??0,port?.error.y??0)
   metric('RANGE',magnitude(gap))
   text(22,270,45,closing.toFixed(2)+' m/s',closing>.25&&gap<2?red:ink,left)
  }else{
   pfd(485,188,1)
   const close=d.height<10000&&d.id!=='sun'
   top(names[id]+'  /  '+d.b.name.toUpperCase())
   if(f.gateTarget||f.target!==d.id){
    // Project the selected destination into the pilot's local hemisphere.
    // Hollow indicates aft. The ring marks the edge of the forward half.
    const dest=f.targetVector().normalize().applyQuaternion(hullAttitude(s).invert())
    const dist=Math.hypot(dest.x,dest.y)
    const r=93*Math.acos(clamp(-dest.z,-1,1))/Math.PI*2
    const a=dist>1e-8?Math.min(r,92)/dist:0
    const x=485+dest.x*a,y=188-dest.y*a
    const col=dest.z>0?amber:ink
    circle(x,y,10,'#13282b',9)
    circle(x,y,10,col,5)
    if(dest.z<=0)box(x-4,y-4,8,8,white)
   }
   metric(close?'RADAR':'ALT',magnitude(close?d.height:d.alt))
   text(22,270,44,magnitude(close?d.vr-d.surfaceRate:d.speed,'/s'),ink,left)
  }
  c.translate(640,0)
  top(h?.lastAlarm?.toUpperCase()||(drive?drive.label:id==='nuclear'?'NTR  /  H₂':s.descent&&id==='eagle'?'ASCENT':f.ap?'GUIDANCE':s.control.toUpperCase())+'  /  '+(hot?'HOT':wings?'WINGS '+wings:'SYS'))
  text(22,128,39,drive?.status??(h?'CABIN':'EXT'),ink,184)
  text(231,130,49,drive?.value??(h?pressure(h.pressure*1000):pressure(d.air.pressure)),h&&h.pressure<52?red:white,371)
  text(22,191,35,'ΔV',ink,115)
  text(162,193,43,magnitude(s.deltaV,'/s'),white,245)
  text(423,193,38,drive?'COILS '+drive.heat:Math.round(s.skin)+' K',hot?red:amber,185)
  bar(23,220,586,s.prop/s.spec.propellant,color)
  const fuel=clamp(s.prop/s.spec.propellant)
  text(22,286,32,'PROP '+(fuel*100).toFixed(1)+'%',ink,278)
  text(344,286,32,(h?'PWR '+Math.round(100*h.battery/h.capacity)+'%':'THR '+Math.round(100*s.burn)+'%'),white,250)
  c.translate(-640,0)
  if(id==='apollo'||id==='soyuz'||id==='galactica'||id==='eagle')for(let y=1;y<320;y+=6)box(0,y,1280,1,'#00000034')
  c.restore()
  this.screen.map!.needsUpdate=true
 }
}
