import type {Flight} from '../../sim/flight'
import {elements} from '../../sim/orbit'
import {startStation} from '../fleet/orbit'
import {startSortie} from '../fleet/sortie'
import {placeSite} from '../sites'
import {configure,emergency,survival} from '../survival'
import {binaryId} from '../briefing'
import {magneticLatitude} from '../optics/routes'
import {stagePort} from '../../imperium/approach'
import type {ImperiumId} from '../../imperium/worlds'

export type Observation={
 deck?:boolean,outside?:boolean,feet?:boolean,cabin?:boolean,
 rift?:number,probe?:boolean,signalLost?:boolean,viewedWorks?:boolean
}
export type Step={
 title:string,help:string,test:(f:Flight,o:Observation)=>unknown,
 action?:string,label?:string
}
export type Plan={
 id:string,number:string,title:string,vehicle:string,level:string,photo:string,
 tint:string,brief:string,begin:(f:Flight)=>void,steps:Step[],coast?:boolean,port?:'ix'|'arrakis'
 passage?:{from:ImperiumId,to:ImperiumId}
}

function orbit(f:Flight,id:string){
 const {d,s}=f
 if(d.id!==id||s.onGround||f.jump||s.destroyed||f.ap||s.burn>.005)return false
 const el=elements(d.b,s.p,s.u)
 return el.e<1&&el.pe>Math.max(300,d.b.atmos)&&el.ap<d.b.soi
}
const at=(bar:number)=>(f:Flight)=>f.d.id==='jupiter'&&f.d.air.pressure>=bar*1e5
const on=(id:string)=>(f:Flight)=>f.d.id===id&&f.s.onGround
const cabin:Step={title:'Back aboard',help:'Recall the vehicle if needed, follow the return marker and cycle the airlock. Resume flight from the cabin.',test:(_,o)=>o.cabin}
const station='stations'
const lunar='lunar-sortie'
const meet='Open Lunar sortie'
const open='Station controls'
const watch='Watch descent'
const airlock='Open airlock'
const outside='spacewalk'
const belowIx=(f:Flight)=>f.port?.id==='ix'&&f.port.lift?.bottom
const onArrakis=(f:Flight)=>f.port?.id==='arrakis'&&f.port.landed&&!f.port.offPad
// A pilot may release the field on either side of the junction. Reacquire
// in the correct direction without staging a new ship or changing its pose.
export function continuePassage(f:Flight){
 if(f.liners.links.caladan!=='arrakis'||!['caladan','arrakis'].includes(f.s.primary))return false
 if(!f.liners.pilot&&!f.guideLiner(false))return false
 if(f.liners.pilot?.to!=='arrakis')return f.reverseLiner()
 return f.liners.pilot.auto||f.guideLiner()
}
export const plans:Plan[]=[
 {id:'moonshot',number:'01',title:'Earthrise',level:'Guided',photo:'sunrise',vehicle:'PL-01',tint:'#a4efff',coast:true,
  brief:'From a 420 km parking orbit, take the long way to the Moon. Use only engines and gravity, then ride your heat shield home.',
  begin:f=>f.reset('earth','pl01'),steps:[
   {title:'Leave Earth',help:'Engage the lunar transfer. Watch your apoapsis climb as you burn prograde. Keep automatic time on. A jump ends this challenge.',action:'transfer',label:'Engage lunar transfer',test:f=>f.d.id==='moon'||f.d.id==='earth'&&f.d.alt>2e6},
   {title:'Capture at the Moon',help:'Allow the computer to brake and circularize, or establish a bound lunar orbit by hand. Wait for the engines to cut out.',test:f=>orbit(f,'moon')},
   {title:'Return through the atmosphere',help:'Engage the Earth return. The computer aims for the entry corridor, deploys the shield and orients it into the airflow.',action:'return',label:'Engage Earth return',test:f=>f.d.id==='earth'&&f.d.alt<=121920},
   {title:'Reach the surface',help:'Let the computer lower the drogue and main canopies. Keep the vehicle intact until touchdown or splashdown.',test:on('earth')}
  ]},
 {id:'dock',number:'02',title:'Supply run',level:'Guided',photo:'station',vehicle:'Crew Dragon',tint:'#f5d399',
  brief:'Bring a cargo of replacement parts to the International Space Station. Restore a system, install a new module and depart under your own power.',
  begin:f=>startStation(f,'iss','dragon'),steps:[
   {title:'Make contact',help:'Use Approach assist, or center the port manually. Keep closing speed below 0.25 m/s, offset below 32 cm and attitude error below 6°.',action:station,label:open,test:f=>f.s.station?.id==='iss'&&f.s.station.docked},
   {title:'Unload cargo',help:'Open the station console while docked and unload the replacement hardware.',action:station,label:open,test:f=>f.s.station?.cargo===0},
   {title:'Restore power',help:'Choose Repair station. The delivered parts bring power back to the assembly point.',action:station,label:open,test:f=>f.s.station?.repaired},
   {title:'Extend the station',help:'Install the module, inspect the exterior and take on propellant if you need it.',action:station,label:open,test:f=>f.s.station?.assembled},
   {title:'Undock',help:'Undock from the station. Let the separation springs carry you clear.',action:station,label:open,test:f=>f.s.station?.assembled&&!f.s.station.docked}
  ]},
 {id:'storm',number:'03',title:'Crush depth',level:'Guided',photo:'storm',vehicle:'PL-01',tint:'#ffc588',
  brief:'Descend below Jupiter’s visible clouds in an experimental pressure capsule. Record the pressure at four depths. This sounding has no return leg.',
  begin:f=>f.reset('jupiter-storm','pl01'),steps:[
   {title:'Through the cloud tops',help:'Keep guidance active and the drogue deployed. Watch the pressure climb from one bar to five.',label:watch,test:at(5)},
   {title:'Pass 25 bar',help:'Open Flight data to compare ambient pressure with the ram pressure caused by your speed.',action:'telemetry',label:'View flight data',test:at(25)},
   {title:'Pass 100 bar',help:'Follow the cloud structure and electrical discharges from the cockpit or chase view as you cross 100 bar.',label:watch,test:at(100)},
   {title:'Return the 500 bar reading',help:'Keep the descent stable to 500 bar. This depth assumes a fictional high pressure hull. Pause and export entry data before the hull fails.',label:watch,test:at(500)}
  ]},
 {id:'rift',number:'04',title:'Beneath Europa',level:'Fieldwork',photo:'fissure',vehicle:'PL-01',tint:'#86e5e8',
  brief:'Walk on the fractured plains of Europa and send a remote probe beneath the ice. Sample three stations in a hypothetical ocean, then bring the crew inside.',
  begin:f=>{placeSite(f,'europa')},steps:[
   {title:'Step onto Europa',help:'Cycle the airlock. Once outside, find the surface vehicle control.',action:outside,label:airlock,test:(_,o)=>o.feet},
   {title:'Deploy an ice probe',help:'Select Deploy or press B and choose Ice fissure survey. Leave the controls neutral to follow the guided dive.',action:outside,label:airlock,test:(_,o)=>o.rift!==undefined},
   {title:'Scan all three stations',help:'Follow the fissure until you have three scans. To repeat the guided route, recall and redeploy the probe.',action:outside,label:airlock,test:(_,o)=>o.rift===3},
   cabin
  ]},
 {id:'repair',number:'05',title:'Pressure loss',level:'Emergency',photo:'repair',vehicle:'PL-01',tint:'#ff957f',
  brief:'A compartment seal has failed in Earth orbit. Save cabin air and make a tethered repair with the crew survival simulation enabled.',
  begin:f=>{f.reset('earth','pl01');configure(f.s,true);emergency(f,'hull')},steps:[
   {title:'Contain the leak',help:'Select Isolate leak in Crew. This reduces the flow while you prepare for EVA.',action:'expedition/crew',label:'Crew systems',test:f=>survival(f)?.isolated},
   {title:'Go outside',help:'Cycle the airlock and stay on the safety line. Select the damaged pressure hull on the starboard side.',action:outside,label:airlock,test:(_,o)=>o.outside},
   {title:'Patch the pressure hull',help:'Approach the marked service panel, brake and start the repair. Stay within reach until the seal is restored.',action:outside,label:airlock,test:f=>survival(f)?.health[2]===1},
   {...cabin,title:'Recover the crew',test:(f,o)=>o.cabin&&survival(f)?.health[2]===1}
  ]},
 {id:'eagle',number:'06',title:'Tranquility',level:'Advanced',photo:'eagle',vehicle:'Apollo CSM / LM',tint:'#e6e6f4',coast:true,
  brief:'Separate Eagle over the Moon, land, leave the descent stage behind and fly back to Apollo. Use the phasing burn to complete the mission without a jump.',
  begin:startSortie,steps:[
   {title:'Separate Eagle',help:'Take command of the lunar module. Apollo continues on its own orbit.',action:lunar,label:meet,test:f=>f.s.sortie?.phase==='released'&&f.s.vehicle==='eagle'},
   {title:'Land Eagle',help:'Begin powered descent. Wait for a safe landing, then explore on foot if you like.',action:lunar,label:meet,test:f=>on('moon')(f)&&f.s.vehicle==='eagle'},
   {title:'Launch the ascent stage',help:'Select launch in Lunar sortie. Watch the descent stage stay on the Moon. Wait for a stable orbit.',action:lunar,label:meet,test:f=>!!f.s.descent&&orbit(f,'moon')},
   {title:'Rendezvous and dock',help:'Use the phasing burn in Lunar sortie, then Approach assist or the manual port camera. A rendezvous jump ends this challenge.',action:lunar,label:meet,test:f=>f.s.station?.id==='csm'&&f.s.station.docked},
   {title:'Transfer the crew',help:'Choose Board Apollo after docking. Check that the crew is aboard the command module.',action:lunar,label:meet,test:f=>f.s.vehicle==='apollo'&&f.s.sortie?.phase==='complete'}
  ]},
 {id:'carrier',number:'07',title:'Firewatch',level:'Advanced',photo:'io',vehicle:'Galactica / PL-01',tint:'#ffae68',
  brief:'Start on Galactica above Io. Deploy a lander, make a surface excursion and return to the carrier’s moving starboard flight pod.',
  begin:f=>f.reset('io','galactica'),steps:[
   {title:'Report to the bridge',help:'Visit the observation deck. Follow the corridor toward the hangar, or return to flight controls.',action:'eva',label:'Visit bridge',test:(_,o)=>o.deck},
   {title:'Deploy the PL-01',help:'Release the lander from the hangar or the Flight pod controls. The carrier keeps moving.',action:'craft',label:'Flight pod',test:f=>!!f.carrier&&f.s.vehicle==='pl01'},
   {title:'Touch down on Io',help:'Engage the landing program. There is no substantial atmosphere to slow you down.',action:'land',label:'Engage Io landing',test:on('io')},
   {title:'Walk on Io',help:'Cycle the airlock and step onto the volcanic surface, then return to the ship.',action:outside,label:airlock,test:(_,o)=>o.feet},
   {title:'Return to orbit',help:'Launch from Io. Wait for a stable orbit before beginning rendezvous.',action:'launch',label:'Launch from Io',test:f=>orbit(f,'io')},
   {title:'Board Galactica',help:'Use Rendezvous jump or fly to the starboard approach point manually. Board within 100 m at no more than 1 m/s.',action:'craft',label:'Carrier rendezvous',test:f=>f.s.vehicle==='galactica'&&!f.carrier}
  ]},
 {id:'twins',number:'08',title:'Under two suns',level:'Discovery',photo:'binary',vehicle:'PL-01',tint:'#c6b3ff',
  brief:'Survey Finisio d, a simulated temperate world in a binary system. Land, explore, then return to orbit. Its climate is a hypothesis.',
  begin:f=>f.reset('earth','pl01'),steps:[
   {title:'Find Finisio d',help:'Open the system, select the third planet and jump into orbit. Its address is MW 51705241857 d.',action:'galaxy/'+binaryId,label:'Review binary system',test:f=>orbit(f,binaryId)},
   {title:'Descend to the surface',help:'Engage entry and landing on Finisio d. Watch the airflow and heating.',action:'land',label:'Engage landing',test:on(binaryId)},
   {title:'Explore on foot',help:'Leave the ship. Look up to trace the two stars from the surface, then return through the airlock.',action:outside,label:airlock,test:(f,o)=>o.feet&&f.d.id===binaryId},
   {title:'Regain orbit',help:'Engage launch to return to a stable orbit above Finisio d.',action:'launch',label:'Launch to orbit',test:f=>orbit(f,binaryId)}
  ]},
 {id:'polar',number:'09',title:'Long daylight',level:'Discovery',photo:'aurora',vehicle:'SpaceX Starship',tint:'#9aeac4',
  brief:'Use three Earth passes to compare an orbital sunrise, the auroral oval and the daylight side of a magnetic pole.',
  begin:f=>f.reset('earth','starship'),steps:[
   {title:'Catch first light',help:'Review the orbital sunrise, confirm the jump and coast as the Sun clears the horizon.',action:'earth-pass/sunrise',label:'Review sunrise',test:f=>orbit(f,'earth')&&f.d.n.dot(f.e.sunDir('earth'))>-.35&&f.d.n.dot(f.e.sunDir('earth'))<-.22&&f.d.pro.dot(f.e.sunDir('earth'))>.88},
   {title:'Follow the auroral oval',help:'Confirm the night pass. Cross 61° magnetic latitude on the dark side of Earth.',action:'earth-pass/aurora',label:'Review aurora',test:f=>orbit(f,'earth')&&Math.abs(magneticLatitude(f.e,f.d.n))>=61&&f.d.n.dot(f.e.sunDir('earth'))<-.38},
   {title:'Daylight over the ice',help:'Jump to the sunlit polar orbit. Reach 70° magnetic latitude on the day side.',action:'earth-pass/polar',label:'Review polar pass',test:f=>orbit(f,'earth')&&Math.abs(magneticLatitude(f.e,f.d.n))>=70&&f.d.n.dot(f.e.sunDir('earth'))>0}
  ]},
 {id:'signal',number:'10',title:'Last signal',level:'One way',photo:'cygnus',vehicle:'PL-01',tint:'#f1ba8c',
  brief:'Watch a probe fall toward Cygnus X-1, then follow it. The detector loses contact while the probe is still outside. Crossing the horizon ends your return options.',
  begin:f=>f.reset('cygnus','pl01'),steps:[
   {title:'Send a probe',help:'Monitor the 1.42 GHz carrier in the downlink. The lab uses a second flight, leaving your ship in orbit.',action:'downlink/cygnus',label:'Send probe',test:(_,o)=>o.probe},
   {title:'Follow the fading signal',help:'Let the receiver run or scrub to the end of the transmission. Close the instrument when the signal is lost.',action:'downlink/cygnus',label:'Open downlink',test:(_,o)=>o.signalLost},
   {title:'Enter free fall',help:'Open the one-way flight preview. Review the risk of losing the ship and choose Begin one-way descent.',action:'horizon',label:'Review one-way flight',test:f=>f.falling?.id==='cygnus'},
   {title:'Cross the horizon',help:'Watch the tidal load and the final radius reading. A virtual observer continues after the hull breaks up.',test:f=>f.falling?.id==='cygnus'&&f.falling.crossed}
  ]},
 {id:'vernii',number:'11',title:'Vernii freight run',level:'Dune · Guided',photo:'vernii',port:'ix',vehicle:'Ixian courier',tint:'#a4dfed',
  brief:'Land at the vents on Ix. Take the freight deck down to Vernii, survey its machine works on foot and bring the courier back to daylight.',
  begin:f=>stagePort(f,'ix','ixian'),steps:[
   {title:'Land at the vent field',help:'Follow the lights through the vents to the circular pad, or use Auto land to guide the courier down.',action:'port/land',label:'Auto land',test:f=>f.port?.id==='ix'&&f.port.landed&&!f.port.offPad},
   {title:'Descend to Vernii',help:'Lower the secured ship through the shaft. Wait for the deck to lock 960 m below the vents.',action:'port/vernii',label:'Descend to Vernii',test:belowIx},
   {title:'Walk the freight deck',help:'Cycle the airlock and step outside. Open Destinations, choose Vernii viewfinder and walk to the site.',action:outside,label:airlock,test:(f,o)=>belowIx(f)&&o.feet},
   {title:'Sight the machine works',help:'Choose Vernii viewfinder in Destinations. When you reach the instrument, select View machine works, then return to the lift.',action:outside,label:airlock,test:(f,o)=>belowIx(f)&&o.feet&&o.viewedWorks},
   {title:'Board the courier',help:'Follow the return marker, board at the lift and resume flight from the cabin.',test:(f,o)=>belowIx(f)&&o.cabin},
   {title:'Return to daylight',help:'Raise the freight deck and wait for the top lock to release.',action:'port/vernii',label:'Return to surface',test:f=>f.port?.id==='ix'&&f.port.landed&&!f.port.offPad&&!f.port.lift}
  ]},
 {id:'thumper',number:'12',title:'Rhythm in the sand',level:'Dune · Guided',photo:'ruins',port:'arrakis',vehicle:'Kite ornithopter',tint:'#edbd81',
  brief:'Fly to the Fremen ruins on Arrakis. Test a recovered thumper on foot, watch the open sand and return to your ornithopter.',
  begin:f=>stagePort(f,'arrakis','ornithopter','day','ruins'),steps:[
   {title:'Land at the Fremen ruins',help:'Bring the Kite down between the beacons. Auto land can fly the final approach.',action:'port/land',label:'Auto land',test:f=>onArrakis(f)&&f.port?.district.id==='ruins'},
   {title:'Step onto Arrakis',help:'Cycle the airlock and step outside. Choose Fremen thumper in Destinations, walk to it and select Start thumper.',action:outside,label:airlock,test:(f,o)=>onArrakis(f)&&o.feet},
   {title:'Start the thumper',help:'Choose Fremen thumper in Destinations and walk to the exhibit. Use Start thumper at the device and look out across the sand.',action:outside,label:airlock,test:(f,o)=>onArrakis(f)&&o.feet&&f.port!.thumperAge>=0},
   {title:'Return to the Kite',help:'Follow the marker to the boarding lift. Cycle the airlock and resume flight from the cabin.',test:(f,o)=>onArrakis(f)&&o.cabin}
  ]},
 {id:'passage',number:'13',title:'High passage',level:'Dune · Advanced',photo:'passage',vehicle:'Kite ornithopter',tint:'#ffd197',
  coast:true,passage:{from:'caladan',to:'arrakis'},
  brief:'Take one Kite from Caladan orbit to the Shield Wall on Arrakis. Meet the Heighliner on engine power, fly with the convoys and save fuel for landing.',
  begin:f=>{
   const links=f.liners.links
   // Depart in the next daylight window for both the gate and the pad.
   // The orbits and the surface clock continue through the entire flight.
   f.reset('caladan','ornithopter',36*3600)
   f.liners.links=links
   f.liners.connect('caladan','arrakis')
   f.selectGate('caladan')
  },steps:[
   {title:'Meet the Caladan Heighliner',help:'Choose From orbit and Approach Heighliner. Watch the transfer burns and the final approach to the entrance. A jump ends this mission.',action:'gate-target/caladan/arrakis',label:'Plan approach',test:f=>f.liners.pilot?.from==='caladan'&&f.liners.pilot.to==='arrakis'||f.s.primary==='arrakis'&&f.liners.arrived==='arrakis'},
   {title:'Cross to Arrakis',help:'Stay in the clear central lane between the convoys. Hold thrust to fly through or engage passage guidance. Continue until the field releases you in orbit.',action:'liner/guide',label:'Fly through',test:f=>!f.liners.pilot&&f.s.primary==='arrakis'&&!f.inLiner},
   {title:'Descend to the Shield Wall',help:'Follow the arrivals toward Arrakis. Land on Arrakis begins a powered descent to the beacons at the Shield Wall.',action:'imperium-land',label:'Land on Arrakis',test:f=>f.port?.id==='arrakis'&&f.port.district.id==='shield'},
   {title:'Set the Kite down',help:'Guide the Kite onto the marked pad or let Auto land finish. Watch the wings fold as the landing gear takes the weight.',action:'port/land',label:'Auto land',test:f=>onArrakis(f)&&f.port?.district.id==='shield'}
  ]}
]
export const planFor=(id?:string)=>plans.find(item=>item.id===id)
