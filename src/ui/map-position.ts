import {V,pole,RAD,clamp} from '../sim/math'
import {LIGHT_YEAR} from '../sim/world'
import {$,icon} from './icons'

export const positionControl=`
 <button id="map-edit" type="button" class="secondary" aria-expanded="false" aria-controls="map-editor" hidden>
  ${icon('Crosshair',16)} Coordinates
 </button>
 <form id="map-editor" aria-label="Interstellar coordinates" hidden>
  <div>
   <label>From Sol · ly<input id="map-ly" type="number" step="any" min="0" max="1e20" value="10" required aria-label="Distance from Sol in light-years"></label>
   <label>RA · °<input id="map-ra" type="number" step="any" min="0" max="360" value="0" required aria-label="Right ascension in degrees"></label>
   <label>Dec · °<input id="map-dec" type="number" step="any" min="-90" max="90" value="0" required aria-label="Declination in degrees"></label>
  </div>
  <button type="submit" class="primary">Plot</button>
 </form>`

export function coordinates(p:V){
 const ly=p.length()/LIGHT_YEAR
 const ra=(Math.atan2(-p.z,p.x)/RAD+360)%360
 const dec=ly&&p.y?Math.asin(clamp(p.y/p.length(),-1,1))/RAD:0
 return {ly,ra,dec}
}

export class PositionEditor{
 private button=$('#map-edit')
 private form=$('#map-editor')
 get active(){return !this.form.hidden}
 constructor(read:()=>V|undefined,plot:(position:V)=>void,draw:()=>void){
  const ly=$<HTMLInputElement>('#map-ly'),ra=$<HTMLInputElement>('#map-ra'),dec=$<HTMLInputElement>('#map-dec')
  let plotted:V|undefined,entered:string[]=[]
  const toggle=()=>{
   if(this.active)this.close()
   else{
    const p=read()
    if(plotted&&p?.equals(plotted)){
     // Keep the user's precision when revisiting an exact coordinate.
     ;[ly.value,ra.value,dec.value]=entered
    }else{
     const result=p?coordinates(p):{ly:10,ra:0,dec:0}
     ly.value=String(Number(result.ly.toPrecision(8)))
     ra.value=String(Number(result.ra.toFixed(3)))
     dec.value=String(Number(result.dec.toFixed(3)))
    }
    this.button.setAttribute('aria-expanded','true')
    this.form.hidden=false
    ly.select()
   }
   draw()
  }
  this.button.addEventListener('click',toggle)
  this.form.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();toggle();this.button.focus()}
  })
  this.form.addEventListener('submit',e=>{
   e.preventDefault()
   this.close()
   entered=[ly.value,ra.value,dec.value]
   plotted=pole(ra.valueAsNumber,dec.valueAsNumber).multiplyScalar(ly.valueAsNumber*LIGHT_YEAR)
   plot(plotted)
  })
 }
 close(){
  this.button.setAttribute('aria-expanded','false')
  this.form.hidden=true
 }
}
