import {clamp,mix,seeded,smooth} from '../sim/math'
import {ENCLOSURE,swarmAge} from './state'

// Use the simulation clock, including saved encounters and free flight.
// The still chart needs only a few updates per second during ignition.
export function jovianPortrait(f:Parameters<typeof swarmAge>[0]){
 const age=swarmAge(f)
 if(age<9)return
 const frame=age<ENCLOSURE?Math.floor(age):Math.min(ENCLOSURE+9,Math.floor(age*4)/4)
 if(frame<49)return {frame,phase:'swarm',glow:'#90afcb'}
 if(frame<ENCLOSURE)return {frame,phase:'eclipse',glow:'#d88b53'}
 if(frame<ENCLOSURE+9)return {frame,phase:'ignition',glow:'#ffedbb'}
 return {frame,phase:'star',glow:'#ff992b'}
}

// A transparent layer over the existing Jupiter thumbnail follows the
// closing front. The map can scale it directly, even while offline.
export const jovianDiameter=192
const size=jovianDiameter
function surface(){
 const random=seeded(20012010),noise=Float32Array.from({length:4096},random)
 const sample=(x:number,y:number)=>{
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
  const a=i&63,b=(i+1)&63,c=(j&63)<<6,d=((j+1)&63)<<6
  return mix(mix(noise[c+a],noise[c+b],u),mix(noise[d+a],noise[d+b],u),v)
 }
 // Precompute arrival, metal, fissures, convection and the projected
 // limb once. Fixed seeds prevent shimmering at small chart scales.
 const field=new Float32Array(size*size*5)
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const x=(i+.5)*2/size-1,y=(j+.5)*2/size-1,d=1-x*x-y*y
  if(d<=0)continue
  const k=5*(i+j*size),z=Math.sqrt(d),u=x+.18*z,v=y+.04*Math.sin(x*5)
  const eddy=sample(u*4,v*6),cell=sample(13*x+eddy*2,16*y+z*2)
  const grain=sample(51*u+cell*3,56*v+eddy*3),fine=random()
  const front=Math.min(.17+.49*Math.hypot(x+.42,y+.26),.32+.46*Math.hypot(x-.7,y-.43),
   .41+.45*Math.hypot(x-.79,y+.61),.56+.47*Math.hypot(x+.39,y-1.1))
  const plate=noise[(Math.floor((i+z*4)/2)&63)+64*(Math.floor((j+x*x*6)/4)&63)]
  field[k]=clamp(front+.16*(eddy-.5)+.12*(cell-.5)+.085*(plate-.5),.15,.84)
  field[k+1]=6+plate*16*(1-.63*x)+49*(1-z)**4
  field[k+2]=(1-smooth(Math.abs(cell+.32*(eddy-.5)-.53),0,.19))*(.36+.64*plate)
  field[k+3]=clamp(.17+.52*Math.sqrt(z)+.18*(eddy-.5)+.39*(cell-.5)+.53*(grain-.5)+.43*(fine-.5))
  field[k+4]=clamp(d*size*.4)
 }
 return field
}

let field:Float32Array|undefined
export function paintJovianDisc(frame:number,pixels:Uint8ClampedArray){
 const grid=field??=surface()
 const age=frame-ENCLOSURE,progress=frame/ENCLOSURE
 const bronze=smooth(progress,.68,.966),opening=smooth(age,0,2.8)
 const flare=smooth(age,1.9,3.95)*(1-smooth(age,4,9))
 for(let p=0,k=0;p<pixels.length;p+=4,k+=5){
  if(!grid[k+4])continue
  const mask=smooth(progress-grid[k],-.042,.031),plate=grid[k+1],stress=grid[k+2],heat=grid[k+3]
  const fire=smooth(age+.72*(heat-.5),2.07,3.54)
  const copper=bronze*(stress*(78+226*opening)+57*opening)
  pixels[p]=mix(plate+copper,210+104*heat+45*flare,fire)
  pixels[p+1]=mix(plate+clamp(copper/255)*copper*.61,47+213*heat+89*flare,fire)
  pixels[p+2]=mix(plate*1.35+copper*.09,9+151*heat*heat+161*flare,fire)
  pixels[p+3]=255*mask*grid[k+4]
 }
}

let tile:{canvas:HTMLCanvasElement,ctx:CanvasRenderingContext2D,image:ImageData,frame:number,url?:string}|undefined
export function jovianDisc(frame:number){
 if(!tile){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!
  tile={canvas,ctx,image:ctx.createImageData(size,size),frame:-1}
 }
 if(tile.frame!==frame){
  paintJovianDisc(frame,tile.image.data)
  tile.ctx.putImageData(tile.image,0,0)
  tile.frame=frame
  tile.url=undefined
 }
 return tile
}

export function jovianIcon(frame:number){
 const disc=jovianDisc(frame)
 return disc.url??=disc.canvas.toDataURL()
}
