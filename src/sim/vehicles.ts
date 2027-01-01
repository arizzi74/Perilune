import {G0,RAD,v} from './math'

// Ordered from fastest to slowest manual angular response.
export const vehicleIds=['viper','pl01','ornithopter','eagle','dragon','soyuz','ixian','apollo','starship','shuttle','modular','lighter','nuclear','asterion','lyra','aurora','enterprise','galactica'] as const
export type VehicleId=typeof vehicleIds[number]
export const duneVehicles=['ornithopter','lighter','ixian'] as const
export type DuneVehicle=typeof duneVehicles[number]
export const isDuneVehicle=(id:VehicleId):id is DuneVehicle=>id==='ornithopter'||id==='lighter'||id==='ixian'
export type CarrierId='galactica'|'aurora'
export const isCarrier=(id:VehicleId):id is CarrierId=>id==='galactica'||id==='aurora'
export const carrierName=(id:VehicleId)=>id==='aurora'?'Aurora':'Galactica'
export type WarpShip='asterion'|'enterprise'
export const hasDedicatedDrive=(id:VehicleId):id is WarpShip=>id==='asterion'||id==='enterprise'
export const vacuumHull=(id:VehicleId):id is CarrierId|'lyra'|'viper'|WarpShip=>isCarrier(id)||id==='lyra'||id==='viper'||hasDedicatedDrive(id)
export const canLandVehicle=(vehicle:VehicleId,inAtmosphere=false)=>
 vehicle==='pl01'||vehicle==='starship'||isDuneVehicle(vehicle)||vehicle==='eagle'&&!inAtmosphere
export type ExpeditionId=Exclude<VehicleId,'pl01'|'starship'|'lyra'|'viper'|CarrierId|WarpShip|DuneVehicle>
export function isExpeditionCraft(id:VehicleId):id is ExpeditionId{
 return id!=='pl01'&&id!=='starship'&&!vacuumHull(id)&&!isDuneVehicle(id)
}

// SI units. Inertia is per kg in the craft's right, up and longitudinal
// axes. The two lever arms represent a pitch/yaw couple and a roll couple.
export const vehicles={
 // Single-seat orbital fighter. Each of the three main engines provides
 // 92 kN, and the forward and aft jet banks provide independent RCS couples.
 viper:{
  name:'Viper Mark VIIb',length:9.98,beam:5.8,height:2.83,crew:1,engines:3,
  dry:4300,propellant:2300,thrust:276000,isp:570,gearHeight:5,floatHeight:5,accelLimit:6.75*G0,
  inertia:v(5.75,7.8,2.4),arm:3.45,rollArm:2.15,rcs:21000,rcsIsp:340,
  slew:80*RAD,maxRate:108*RAD,angularAccel:3.3
 },
 // Original, space-rated Imperial variants. The local drive and suspensors
 // share a fictional effective impulse budget. A full tank permits a
 // Heighliner arrival and ascent even on the cloud station of Ven.
 ornithopter:{
  name:'Kite ornithopter',length:18,beam:32,dry:12400,propellant:8200,thrust:669500,isp:16600,
  gearHeight:3.2,floatHeight:1.15,accelLimit:4.65*G0,
  inertia:v(18,34,19),arm:6.1,rollArm:3.2,rcs:11700,rcsIsp:560,
  slew:24*RAD,maxRate:37*RAD,angularAccel:1.17
 },
 lighter:{
  name:'Spice lighter',length:112,beam:86,dry:15500000,propellant:8200000,thrust:746550000,isp:20700,
  gearHeight:18,floatHeight:9,accelLimit:3.78*G0,
  inertia:v(838,1284,545),arm:41,rollArm:29,rcs:5400000,rcsIsp:1480,
  slew:7.7*RAD,maxRate:10.1*RAD,angularAccel:.122
 },
 ixian:{
  name:'Ixian courier',length:48,beam:37,dry:215000,propellant:108000,thrust:10659000,isp:28600,
  gearHeight:7,floatHeight:3,accelLimit:4.2*G0,
  inertia:v(173,225,78),arm:18,rollArm:11,rcs:134000,rcsIsp:960,
  slew:15.5*RAD,maxRate:22*RAD,angularAccel:.467
 },
 pl01:{
  name:'PL-01',length:20,beam:12,dry:12100,propellant:54000,thrust:1580000,isp:451,
  gearHeight:9.8,floatHeight:7.1,accelLimit:4.35*G0,
  inertia:v(27.5,35,12.4),arm:7.6,rollArm:4.2,rcs:18600,rcsIsp:310,
  slew:19*RAD,maxRate:33*RAD,angularAccel:1.35
 },
 // SpaceX upper stage dimensions, propellant capacity and thrust:
 // https://www.spacex.com/vehicles/starship?embed=true
 // Inert mass, effective Isp, attitude control and landing legs are estimates.
 starship:{
  name:'SpaceX Starship',length:52,beam:9,dry:135000,propellant:1600000,thrust:1614*1000*G0,isp:370,
  gearHeight:29,floatHeight:25,accelLimit:4.35*G0,
  inertia:v(230.4,230.4,10.125),arm:21,rollArm:4.5,rcs:125000,rcsIsp:265,
  slew:14*RAD,maxRate:16*RAD,angularAccel:.36
 },
 // Representative flight configurations. Consumables, moments, angular
 // rates and effective jet authority are estimates. Propellant is pooled
 // across the main engine and jets, with no staging or launch boosters.
 // https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/a/Apollo_11.pdf#page=92
 apollo:{
  name:'Apollo CSM',length:11.03,beam:3.91,dry:11850,propellant:18400,thrust:91200,isp:314,
  gearHeight:5.52,floatHeight:5.52,accelLimit:4*G0,
  inertia:v(9.8,9.8,1.91),arm:3.6,rollArm:1.88,rcs:1780,rcsIsp:289,
  slew:11*RAD,maxRate:21*RAD,angularAccel:.42
 },
 // The descent stage transports the fully fueled ascent stage.
 // https://www.nasa.gov/wp-content/uploads/static/history/alsj/LM04_Lunar_Module_ppLV1-17.pdf
 // https://www.nasa.gov/wp-content/uploads/2023/06/eppler-slides-apollo-lunar-landing-experience-report-20070-r4.pdf#page=25
 eagle:{
  name:'Apollo LM · Eagle',length:7,beam:9.45,dry:6750,propellant:8430,thrust:45040,isp:311,
  gearHeight:3.5,floatHeight:3.5,accelLimit:3*G0,
  inertia:v(4.18,4.18,3.54),arm:2.33,rollArm:1.76,rcs:1780,rcsIsp:289,
  slew:18*RAD,maxRate:30*RAD,angularAccel:.92
 },
 // Orbiter on its two orbital maneuvering engines. SSMEs stay cold
 // after external tank separation. No runway phase in this flight model.
 // https://www.nasa.gov/wp-content/uploads/2022/06/508318main_iss_ref_guide_nov2010.pdf#page=76
 // https://ntrs.nasa.gov/api/citations/19750024086/downloads/19750024086.pdf#page=39
 shuttle:{
  name:'Space Shuttle',length:37.2,beam:23.8,dry:88900,propellant:10800,thrust:53376,isp:313,
  gearHeight:18.6,floatHeight:18.6,accelLimit:2*G0,
  inertia:v(105,126,29),arm:13.6,rollArm:3.65,rcs:7740,rcsIsp:289,
  slew:8*RAD,maxRate:14*RAD,angularAccel:.21
 },
 // Four Draco-equivalent jets for axial burns, never the abort engines.
 // https://www.spacex.com/vehicles/dragon
 dragon:{
  name:'Crew Dragon',length:8.1,beam:4,dry:10200,propellant:1370,thrust:1600,isp:300,
  gearHeight:4.05,floatHeight:4.05,accelLimit:2*G0,
  inertia:v(5.83,5.83,1.91),arm:2.9,rollArm:1.89,rcs:800,rcsIsp:300,
  slew:16*RAD,maxRate:24*RAD,angularAccel:.68
 },
 // https://wsn.spaceflight.esa.int/docs/Factsheets/35%20Soyuz%20LR.pdf#page=3
 // https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/MagISStra/Facts_about_the_Soyuz
 soyuz:{
  name:'Soyuz TMA',length:7.2,beam:10.6,dry:6320,propellant:780,thrust:400*G0,isp:302,
  gearHeight:3.6,floatHeight:3.6,accelLimit:2*G0,
  inertia:v(4.81,5.9,1.77),arm:2.4,rollArm:1.21,rcs:520,rcsIsp:274,
  slew:14*RAD,maxRate:22*RAD,angularAccel:.53
 },
 // Original concepts. NTP uses three conceptual 25,000 lbf engines.
 // https://ntrs.nasa.gov/citations/20120012928
 nuclear:{
  name:'Kestrel NTR',length:64,beam:34,dry:81300,propellant:151000,thrust:333617,isp:900,
  gearHeight:32,floatHeight:32,accelLimit:1.8*G0,
  inertia:v(391,412,27),arm:24,rollArm:4.8,rcs:19200,rcsIsp:319,
  slew:6*RAD,maxRate:9*RAD,angularAccel:.087
 },
 modular:{
  name:'Meridian',length:48,beam:39,dry:76500,propellant:138000,thrust:847000,isp:448,
  gearHeight:24,floatHeight:24,accelLimit:2.4*G0,
  inertia:v(206,252,31),arm:17,rollArm:5.3,rcs:17800,rcsIsp:305,
  slew:8*RAD,maxRate:13*RAD,angularAccel:.151
 },
 // The maneuvering budget and effective exhaust are game parameters for
 // local velocity changes. The two field drives transport the ship separately.
 asterion:{
  name:'Asterion',length:168,beam:122,dry:920000,propellant:390000,thrust:8400000,isp:5200,
  gearHeight:86,floatHeight:86,accelLimit:1.04*G0,
  inertia:v(3280,3440,1250),arm:64,rollArm:45,rcs:228000,rcsIsp:520,
  slew:6.4*RAD,maxRate:8.1*RAD,angularAccel:.081
 },
 enterprise:{
  name:'USS Enterprise-D',length:642,beam:464,dry:4130000000,propellant:370000000,thrust:54000000000,isp:44000,
  gearHeight:325,floatHeight:325,accelLimit:1.75*G0,
  inertia:v(37950,51500,14720),arm:246,rollArm:174,rcs:145000000,rcsIsp:1300,
  slew:3.85*RAD,maxRate:4.65*RAD,angularAccel:.069
 },
 // Fusion-heated hydrogen drives and a separate fold system. Inert mass
 // includes the PL-01, full consumables and the stowed field hardware.
 aurora:{
  name:'Aurora',length:420,beam:242,dry:4800000,propellant:2000000,thrust:21000000,isp:4100,
  gearHeight:86,floatHeight:86,accelLimit:1.04*G0,
  inertia:v(13600,16000,3820),arm:168,rollArm:74,rcs:490000,rcsIsp:455,
  slew:4.7*RAD,maxRate:5.8*RAD,angularAccel:.072
 },
 // The Choir's expedition vessel. The magnetic nozzle accelerates
 // ionized hydrogen supplied by a distributed superconducting loop.
 lyra:{
  name:'Lyra',length:228,beam:188,dry:645000,propellant:430000,thrust:2400000,isp:6800,
  gearHeight:66,floatHeight:66,accelLimit:.71*G0,
  inertia:v(3680,5800,2440),arm:86,rollArm:60,rcs:84000,rcsIsp:560,
  slew:5.2*RAD,maxRate:7.8*RAD,angularAccel:.078
 },
 // Fictional carrier. Dry mass includes a fueled PL-01 and Viper.
 galactica:{
  name:'Battlestar Galactica',length:1440,beam:540,dry:1600000000,propellant:3200000000,thrust:28800000000,isp:1120,
  gearHeight:780,floatHeight:780,accelLimit:1.5*G0,
  inertia:v(178000,200000,29000),arm:600,rollArm:225,rcs:80000000,rcsIsp:650,
  slew:2.5*RAD,maxRate:3*RAD,angularAccel:.065
 }
} as const

// Separate ascent motor, tank and inertia after a lunar liftoff.
// Rounded mass model with consumables and reserves included in dry mass.
// https://www.nasa.gov/wp-content/uploads/static/history/SP-4012/vol3/ch2.htm
export const ascentStage={...vehicles.eagle,name:'Eagle ascent stage',length:3.76,beam:4.26,dry:2234,
 propellant:2352,thrust:15568,gearHeight:1.88,floatHeight:1.88,
 inertia:v(1.81,1.81,1.54),arm:1.34,rollArm:1.62,rcs:890} as const

// Radial geodesic deviation over the hull's full longitudinal span.
export const hullTide=(mu:number,r:number,length:number)=>2*mu*length/r**3
