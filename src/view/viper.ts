import * as T from 'three'
import type {Flight} from '../sim/flight'
import {buildViperAirframe} from './viper-airframe'
import {ViperDrive,ViperUndercarriage} from './viper-drive'

export class Viper{
 readonly group=new T.Group()
 private readonly gear:ViperUndercarriage
 private readonly drive:ViperDrive
 constructor(){
  this.group.name='Viper Mark VIIb'
  buildViperAirframe(this.group)
  this.gear=new ViperUndercarriage(this.group)
  this.drive=new ViperDrive(this.group)
 }
 update(f:Flight){
  this.gear.update(f.s.gear)
  this.drive.update(f)
 }
}
