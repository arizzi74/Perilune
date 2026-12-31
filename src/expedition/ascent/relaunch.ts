import type {Flight} from '../../sim/flight'
import type {Craft} from '../../sim/ship'
import type {Ephemeris} from '../../sim/world'

// Keep references to the recovered vehicle and its flight, so an old
// launch cannot be committed after a restart or a change of craft.
export type Relaunch={
 hull:Craft,vehicle:'starship'|'pl01',serial:number,seed:ReturnType<Ephemeris['snapshot']>
}
export function canRelaunch(f:Flight){
 const {s}=f
 return s.primary==='earth'&&s.onGround&&!s.destroyed&&(s.vehicle==='starship'||s.vehicle==='pl01')&&
  !s.deep&&!s.station&&!s.rescue&&!s.sortie&&!s.rescued?.abandoned&&!s.payloadDelta&&
  !f.carrier&&!f.jump&&!f.plunge&&!f.port&&!f.liners.pilot&&!f.ap&&!f.pending
}
export function recovery(f:Flight):Relaunch|undefined{
 const {s}=f
 if(!canRelaunch(f)||s.vehicle!=='starship'&&s.vehicle!=='pl01')return
 return {hull:s,vehicle:s.vehicle,serial:f.startCount,seed:f.e.snapshot()}
}
