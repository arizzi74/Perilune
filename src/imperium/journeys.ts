import type {DuneVehicle} from '../sim/vehicles'
import type {DistrictId} from './districts'
import type {LocalLight} from './sun'
import type {ImperiumId} from './worlds'

// Shared by the flight picker, Expedition and Voyages. Keep this table
// independent of the simulator so the menus can show it before startup.
export interface Journey {
 id:string
 title:string
 description:string
 world:ImperiumId
 portrait:string
 vehicle:DuneVehicle
 mode:'pilot'|'flyby'|'lift'|'heighliner'|'hunt'
 from?:ImperiumId
 light?:LocalLight
 district?:DistrictId
}

export const journeys:readonly Journey[]=[
 {id:'crossing',title:'Through the Heighliner',description:'Ride a spice lighter from Caladan to Arrakis on a guided crossing.',
  world:'arrakis',from:'caladan',portrait:'convoys',vehicle:'lighter',mode:'heighliner'},
 {id:'vernii',title:'Beneath Ix',description:'Take the freight lift 960 m down to Vernii, then step out above the machine works.',
  world:'ix',portrait:'vernii',vehicle:'ixian',mode:'lift'},
 {id:'wormsign',title:'Wormsign',description:'The sound of your Kite draws a giant sandworm across the dunes. Lift off in time or watch the sand give way.',
  world:'arrakis',portrait:'wormsign',vehicle:'ornithopter',mode:'hunt'},
 {id:'sandstorm',title:'Into the sandstorm',description:'Pilot a Kite ornithopter through blowing sand to the Shield Wall.',
  world:'arrakis',portrait:'storm-flight',vehicle:'ornithopter',mode:'pilot',light:'storm'},
 {id:'palace',title:'New Arrakeen at sunset',description:'Watch the Kite sweep past the palace on a guided landing.',
  world:'arrakis',portrait:'palace',vehicle:'ornithopter',mode:'flyby',light:'sunset',district:'palace'},
 {id:'harko',title:'Black skybursts',description:'Take the controls above the arena at Harko under the pale sun of Giedi Prime.',
  world:'giedi',portrait:'giedi',vehicle:'lighter',mode:'pilot'},
 {id:'coast',title:'The coast of Caladan',description:'Follow a spice lighter over breaking waves to the castle on the headland.',
  world:'caladan',portrait:'caladan',vehicle:'lighter',mode:'flyby'},
]

export function journeyPicture(j:Journey){
 return 'imperium/'+j.portrait+'.webp'
}
