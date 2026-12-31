import {AU,LIGHT_YEAR} from '../sim/catalog'
import {driveName,driveMarks,driveLimits,fieldLock} from '../sim/drive'
import {LIGHT} from '../sim/math'
import type {Flight} from '../sim/flight'
import {hasDedicatedDrive} from '../sim/vehicles'
import {icon as i,fmt} from './icons'

function travelTime(speed:number){
 const interstellar=speed>=100*LIGHT
 const seconds=(interstellar?LIGHT_YEAR:AU)/speed
 const [scale,unit]=seconds>=86400?[86400,'d']:seconds>=3600?[3600,'h']:seconds>=60?[60,'min']:[1,'s']
 return `${interstellar?'1 ly':'1 AU'} in ${Number((seconds/scale).toFixed(1))} ${unit}`
}

// Picking any range cuts the previous command. Power is only applied by the
// existing flight controls, so changing a preset cannot launch the ship.
export function driveControls(f:Flight){
 const s=f.s,id=s.vehicle
 if(!hasDedicatedDrive(id))return ''
 const level=s.fieldLevel,name=driveName(id,0),field=driveName(id,1)
 const lock=fieldLock(s)
 const blocked=f.ap||!!f.jump||!!f.falling||!!s.destroyed
 const active=!!level&&!f.ap
 const mode=(n:number,label:string,hint:string,pressed:boolean,disabled:boolean)=>
  `<button type="button" id="drive-${n?'field':'local'}" data-action="drive/${n}" aria-pressed="${pressed}" ${disabled?'disabled':''}>
    <span>${label}</span><small>${hint}</small>
   </button>`
 const presets=driveMarks.slice(1).map((mark,index)=>{
  const n=index+1,max=n===driveMarks.length-1
  const [speed,unit]=mark.split(' ')
  const label=max&&unit==='c'?'Maximum, '+speed+' times the speed of light':mark
  return `<button type="button" id="field-preset-${n}" data-action="drive/${n}" ${max?'class="drive-max"':''} aria-label="${label}"
    aria-pressed="${level===n}" ${blocked||lock?'disabled':''}>
    <span>${speed}</span> <small>${unit}${max?' · Max':''}</small>
   </button>`
 }).join('')
 const title=id==='enterprise'?'NCC-1701-D':'Metric drive'
 const guide=f.ap?'Disengage autopilot to change propulsion.':blocked?'Propulsion changes require manual flight.':
  lock?lock+' · Local thrust only.':`Selecting a preset cuts power. Hold Space or ${id==='asterion'?'Bubble':'Warp'} to engage. The field slows near worlds.`
 return `<section class="drive-console ${id}" aria-label="Propulsion">
  <div class="drive-mode">
   <header><div><small>${title}</small><strong>${active?field+' drive':name+' engines'}</strong>
    <span>Field heat <b id="coil-heat">${fmt(s.driveHeat*100)}%</b></span></div>
    <img alt="" src="${import.meta.env.BASE_URL}vehicles/${id}.webp"></header>
   <div class="drive-select" role="group" aria-label="Propulsion mode">
    ${mode(0,name,'Local thrust',!active,blocked)}
    ${mode(level||1,field,'Field travel',active,blocked||!!lock)}
   </div>
  </div>
  <div class="drive-speeds">
   <small id="drive-range-label">${field} speed preset</small>
   <div class="drive-range" role="group" aria-labelledby="drive-range-label">${presets}</div>
   ${active&&!lock&&!blocked?`<div class="drive-trip"><strong>${travelTime(driveLimits[level])}</strong><span>Full power in open space</span></div>`:''}
  </div>
  <p class="drive-guide">${guide}</p>
  <footer class="drive-actions">
   <button data-action="close" class="secondary">${i('Crosshair',16)}Return to flight</button>
   <button data-action="beyond" class="drive-jump">${i('Waypoints',16)}Dimensional jump</button>
  </footer>
 </section>`
}
