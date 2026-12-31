import type {ImperiumWorld} from '../../imperium/worlds'
import {Site,type SunDirection} from './site'
import type {City} from './scenery'
import {portWeather} from './weather'
import {landingCircle} from './landscape'
import {type DistrictId} from '../../imperium/districts'
import {palace,ruins} from './basin'
import {enfeil,shorePad} from './enfeil'
import {arrakis} from './arrakis'
import {desertLife} from './worms'
import {wormCountry} from '../../imperium/hunt'
import {thumperWake} from './sand-wake'
import {ix} from './ix'
import {province} from './provinces'
import {richese,tleilax,wallach} from './enclaves'
import {caladan,kaitain} from './palaces'
import {courtClearance} from './procession'
import {liftClearance} from './sky-haul'
import {giedi,salusa} from './fortresses'
import {junction,corrin} from './foundries'
import {chapterhouse,rossak,poritrin} from './orchards'
import {ginaz,buzzell} from './pelagic'
import {lankiveil} from './polar-harbor'
import {ecaz,hagal,tupile} from './quarries'
import {ven,kiteClearance} from './ven'
import {arvon,krelln,caravanClearance} from './moons'

const sites:Record<string,(s:Site)=>void>={arrakis,arvon,krelln,enfeil,ven,ix,giedi,salusa,caladan,kaitain,richese,tleilax,wallach,junction,corrin,chapterhouse,rossak,poritrin,ginaz,buzzell,lankiveil,ecaz,hagal,tupile}

export class ImperiumSite extends Site {
 constructor(world:ImperiumWorld,toSun?:SunDirection,district:DistrictId='shield',prepared?:City){
  super(world,toSun,district,prepared)
  if(world.id==='enfeil')shorePad(this)
  else landingCircle(this)
  const build=world.id==='arrakis'&&district==='palace'?palace:world.id==='arrakis'&&district==='ruins'?ruins:sites[world.id]??province
  build(this)
  this.bake()
  portWeather(this)
  if(world.id==='arrakis')thumperWake(this)
  if(wormCountry(world.id))desertLife(this)
  if(world.id==='arrakis'&&district==='shield'){
   const ground=this.heightAt
   this.heightAt=(x,z)=>Math.max(ground(x,z),liftClearance(x,z))
  }
  if(world.id==='kaitain'){
   const ground=this.heightAt
   this.heightAt=(x,z)=>Math.max(ground(x,z),courtClearance(x,z))
  }
  if(world.id==='arvon'){
   const ground=this.heightAt
   this.heightAt=(x,z)=>Math.max(ground(x,z),caravanClearance(x,z))
  }
  if(world.id==='ven'){
   const ground=this.heightAt
   this.heightAt=(x,z)=>Math.max(ground(x,z),kiteClearance(x,z))
  }
  if(world.id==='buzzell'){
   const ground=this.heightAt
   this.heightAt=(x,z)=>{
    const d2=(x-47)**2+(z+687)**2
    return d2<94**2?Math.max(ground(x,z),286+Math.sqrt(94**2-d2)):ground(x,z)
   }
  }
  if(world.id==='richese'){
   // The precessing gimbals sweep a sphere above the static foundation.
   const ground=this.heightAt,centre=this.landmark
   this.heightAt=(x,z)=>{
    const d2=(x-centre.x)**2+(z-centre.z)**2
    return d2<194**2?Math.max(ground(x,z),centre.y+Math.sqrt(194**2-d2)):ground(x,z)
   }
  }
 }
}
