import * as T from 'three'
import type {Flight} from '../sim/flight'
import type {KiteStand} from '../sim/kite-flight'
import {regionOf} from '../sim/world'
import {isExpeditionCraft,isDuneVehicle,type DuneVehicle,type VehicleId} from '../sim/vehicles'
import {ImperialVessel} from './imperium/vessel'
import {ExpeditionCraft,abandonedStage,rescueAdapter} from '../expedition/fleet/craft'
import {rescueAttitude,companionOffset,seats,rescuePort} from '../expedition/fleet/rescue'
import {Craft} from '../sim/ship'
import {flip,leftOnSurface,parkedAt} from '../expedition/fleet/sortie'
import {Viper} from './viper'
import {SeleneLander} from './selene-lander'
import {Shuttle} from './shuttle'
import {Starship} from './starship'
import {Battlestar} from './battlestar'
import {Aurora} from './aurora'
import {Lyra} from './lyra'
import {Asterion} from './asterion'
import {Enterprise} from './enterprise'
import {StationModel} from '../expedition/fleet/stations'

// Keep one set of GPU resources per hull. The shipyard temporarily uses
// the same models as the flight renderer, with a separate preview state.
export class Fleet{
 readonly group=new T.Group()
 private fighter?:Viper
 private lunar?:SeleneLander
 private starship?:Starship
 private carrier?:Battlestar
 private flagship?:Aurora
 private choirVessel?:Lyra
 private warpVessel?:Asterion
 private explorer?:Enterprise
 private stations=new Map<string,StationModel>()
 private visiting=new Map<VehicleId,ExpeditionCraft>()
 private imperium=new Map<DuneVehicle,ImperialVessel>()
 private stage?:T.Group
 private capsules:ExpeditionCraft[]=[]
 private adapters:T.Group[]=[]
 private oldHull?:Craft
 constructor(private shuttle:Shuttle){
  this.group.add(shuttle.group)
 }
 model(id:VehicleId,lunar=false){
  if(id==='pl01'&&lunar||id==='viper'){
   const hull=id==='viper'?(this.fighter??=new Viper()):(this.lunar??=new SeleneLander())
   if(hull.group.parent!==this.group)this.group.add(hull.group)
   return hull
  }
  if(id==='pl01')return this.shuttle
  if(isDuneVehicle(id)){
   let vessel=this.imperium.get(id)
   if(!vessel){
    vessel=new ImperialVessel(id)
    this.imperium.set(id,vessel)
    this.group.add(vessel.group)
   }
   return vessel
  }
  if(isExpeditionCraft(id)){
   let model=this.visiting.get(id)
   if(!model){
    model=new ExpeditionCraft(id)
    this.visiting.set(id,model);this.group.add(model.group)
   }
   return model
  }
  const ship=id==='starship'?(this.starship??=new Starship()):id==='aurora'?(this.flagship??=new Aurora()):
   id==='lyra'?(this.choirVessel??=new Lyra()):id==='asterion'?(this.warpVessel??=new Asterion()):
   id==='enterprise'?(this.explorer??=new Enterprise()):(this.carrier??=new Battlestar())
  if(ship.group.parent!==this.group)this.group.add(ship.group)
  return ship
 }
 private place(f:Flight,first:boolean,target:boolean,filtering:number,coilTest=0,stand?:KiteStand){
  const s=f.s,active=this.model(s.vehicle,f.seleneLander)
  if(active instanceof Battlestar)active.filter(filtering)
  if(active instanceof Shuttle){active.group.position.setScalar(0);active.update(f,first,target)}
  else{
   active.group.position.setScalar(0)
   active.group.quaternion.copy(s.q)
   if(active instanceof ImperialVessel)active.update(f,coilTest,stand,first)
   else if(active instanceof Aurora||active instanceof Lyra||active instanceof Asterion||active instanceof Enterprise)active.update(f,coilTest)
   else active.update(f)
   active.group.visible=!target&&(!first||s.vehicle==='ornithopter')
  }
  return active.group
 }
 private passenger?:Flight
 show(f:Flight,first=false,target=false,filtering=1,coilTest=0,stand?:KiteStand){
  const s=f.s
  for(const g of this.group.children)g.visible=false
  this.place(f,first,target,filtering,coilTest,stand)
  const handover=f.handover
  if(handover&&!target&&!f.jump&&handover.other.vehicle!==s.vehicle){
   // Share the real, cached hangar model. A different local control
   // state keeps the second ship's jets and deployment controls quiet.
   if(!this.passenger||Object.getPrototypeOf(this.passenger)!==f)
    this.passenger=Object.assign(Object.create(f),{axes:new T.Vector3(),translation:new T.Vector3(),jetDemand:new T.Vector3()}) as Flight
   this.passenger.s=handover.other
   this.place(this.passenger,false,false,filtering).position.copy(handover.offset).applyQuaternion(s.q)
  }
  if(!f.jump&&!target&&(s.descent||s.sortie))this.lunarHardware(f)
  if(!f.jump&&!target&&(s.rescue||s.rescued?.abandoned))this.rescueHardware(f)
  if(s.station&&s.station.id!=='csm'&&!f.jump&&!target){
   const id=s.station.id
   let station=this.stations.get(id)
   if(!station){
    station=new StationModel(id)
    this.stations.set(id,station)
    this.group.add(station.group)
   }
   station.update(f)
  }
  // The carrier remains a physical object in its original orbit when
  // flying the lander. Keep all geometry relative to the pilot's ship.
  const parked=f.carrier
  if(parked&&(s.vehicle==='pl01'||s.vehicle==='viper')&&!f.jump&&regionOf(parked.primary)===regionOf(s.primary)){
   const offset=parked.primary===s.primary?parked.p.clone().sub(s.p):parked.absolute(f.e).sub(s.absolute(f.e))
   if(offset.lengthSq()>230000**2)return
   const model=this.model(parked.vehicle)
   if(!(model instanceof Aurora||model instanceof Battlestar))return
   if(model instanceof Battlestar)model.filter(filtering)
   if(model instanceof Battlestar&&s.vehicle==='viper')model.update(f)
   else model.update({s:parked,clock:f.clock,jump:undefined})
   model.group.position.copy(offset)
   model.group.quaternion.copy(parked.q)
   model.group.visible=true
  }
 }
 private capsule(i:number){
  if(!this.capsules[i]){
   this.capsules[i]=new ExpeditionCraft('dragon')
   this.group.add(this.capsules[i].group)
  }
  return this.capsules[i]
 }
 private rescueHardware(f:Flight){
  const {s}=f,t=s.rescue,m=s.rescued
  if(t){
   for(let i=0;i<(t.crew>seats?2:1);i++){
    const craft=this.capsule(i),g=craft.group
    craft.stowed(t.jets,f.clock)
    g.position.fromArray(t.p).addScaledVector(companionOffset,i).applyQuaternion(s.q)
    g.quaternion.copy(s.q).multiply(rescueAttitude)
    g.visible=true
    if(!this.adapters[i]){
     this.adapters[i]=rescueAdapter()
     this.group.add(this.adapters[i])
    }
    const mount=this.adapters[i]
    mount.visible=true
    mount.position.copy(rescuePort(s)).addScaledVector(companionOffset,i).applyQuaternion(s.q)
    mount.quaternion.copy(s.q).multiply(rescueAttitude.clone().invert())
   }
  }else if(m?.abandoned){
   const a=m.abandoned
   if(this.oldHull?.vehicle!==m.vehicle)this.oldHull=new Craft(m.vehicle)
   const old=this.oldHull
   old.p.fromArray(a.p);old.u.fromArray(a.u);old.q.fromArray(a.q);old.gear=a.gear
   const passive:Flight=Object.assign(Object.create(f),{s:old,axes:new T.Vector3(),translation:new T.Vector3(),jetDemand:new T.Vector3()})
   const craft=m.vehicle==='dragon'?this.capsule(0):this.model(m.vehicle)
   if(craft instanceof Shuttle)craft.update(passive,false)
   else{
    craft.group.quaternion.copy(old.q)
    craft.update(passive)
   }
   craft.group.position.copy(old.p).sub(s.p)
   craft.group.visible=true
   if(m.crew>seats){
    const elapsed=f.time-m.epoch
    const second=this.capsule(1)
    second.stowed()
    second.group.position.copy(companionOffset).add(new T.Vector3(-.72,.17,-.43).multiplyScalar(elapsed)).applyQuaternion(old.q)
    second.group.quaternion.copy(old.q).multiply(rescueAttitude)
    second.group.visible=true
   }
  }
 }
 private lunarHardware(f:Flight){
  const s=f.s,m=s.sortie
  if(s.descent&&s.primary===s.descent.world&&f.d.alt<80000){
   const site=leftOnSurface(s.descent,f.time)
   if(!this.stage){this.stage=abandonedStage();this.group.add(this.stage)}
   this.stage.position.copy(site.p).sub(s.p)
   this.stage.quaternion.copy(site.q)
   this.stage.visible=true
  }
  if(!m||m.phase==='complete'||s.primary!=='moon')return
  const stack=m.phase==='stack'
  const ship=this.model(stack?'eagle':'apollo')
  if(!(ship instanceof ExpeditionCraft))return
  if(stack){
   ship.group.position.copy(s.forward).multiplyScalar(9.015)
   ship.group.quaternion.copy(s.q).multiply(flip)
  }else if(s.station?.id==='csm'){
   ship.group.position.fromArray(s.station.p).sub(s.p)
   ship.group.quaternion.fromArray(s.station.q).multiply(flip)
  }else{
   const c=parkedAt(m,f.time)
   ship.group.position.copy(c.p).sub(s.p)
   ship.group.quaternion.copy(c.q).multiply(flip)
  }
  ship.group.visible=ship.group.position.lengthSq()<180000**2
  if(ship.group.visible)ship.stowed()
 }
}
