import * as T from 'three'
import type {Flight} from '../../sim/flight'
import {hullAttitude} from '../../sim/ship'
import {kiteBench,kiteMotion,KiteCrank,type KiteStand} from '../../sim/kite-flight'
import type {DuneVehicle} from '../../sim/vehicles'
import {Kite} from './kite'
import {lighter} from './lighter'
import {Courier} from './courier'
import {Drive,LandingGear} from './hardware'
import {Yard,finishes} from './metal'

export class ImperialVessel{
 readonly group=new T.Group()
 private kite?:Kite
 private crank?:KiteCrank
 private body?:T.Group
 private courier?:Courier
 private legs:LandingGear
 private drive:Drive
 constructor(readonly id:DuneVehicle){
  const root=this.group
  root.name=id
  const p=new Yard(id==='lighter'?27.4:id==='ixian'?13.6:6.8),m=finishes(id)
  if(id==='ornithopter'){
   this.kite=new Kite(root,p,m)
   this.crank=new KiteCrank()
   // The pressure shell is replaced by the cockpit in first person.
   // The same eight wings remain visible outside the side glazing.
   this.body=new T.Group()
   root.add(this.body)
  }
  else if(id==='lighter')lighter(p,m)
  else this.courier=new Courier(root,p,m)
  const body=this.body??root
  this.legs=new LandingGear(id,body,p,m)
  this.drive=new Drive(id,body,p,m)
  p.finish(body)
 }
 update(f:Flight,test=0,stand?:KiteStand,first=false){
  const {s,clock}=f
  this.group.quaternion.copy(hullAttitude(s))
  this.legs.update(s.gear)
  this.drive.update(s.burn,s.onGround?1:s.gear,clock)
  if(this.body)this.body.visible=!first
  const jump=f.jump?.intensity??0
  if(this.kite&&this.crank){
   const motion=stand?kiteBench(s.burn,test,stand==='idle'):kiteMotion(f,test)
   const {phase,exposure}=this.crank.advance(s,clock,motion.hz)
   this.kite.update(motion,phase,exposure)
  }
  this.courier?.update(clock,Math.max(test,s.burn,jump))
 }
}
