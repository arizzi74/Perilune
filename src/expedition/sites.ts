import {SELENE} from '../selene/site'
import {LUNAR_SITE} from '../odyssey/lunar-site'
import {ensureGalaxyBody} from './galaxy/install'
import {B,radius,Id,canLand,availableDestination,Ephemeris} from '../sim/world'
import {isGalaxyPlanet} from './galaxy/ids'
import {systemAt} from './galaxy/model'
import {SYSTEM_COUNT} from './galaxy/spatial'
import {Q,RAD,TAU,orient,cross,tangent} from '../sim/math'
import {instruments} from '../sim/telemetry'
import type {Flight} from '../sim/flight'
import {canLandVehicle,type VehicleId} from '../sim/vehicles'

// Simulation sites referenced to each body's rotating meridian at mission
// epoch. Surface detail within the immediate landing area is procedural.
export const sites=[
 {id:'europa',world:'europa',label:'Jupiter rise',lat:.683,lon:-89.146,detail:'Fractured ice at the edge of Jupiter’s sky'},
 {id:'enceladus',world:'enceladus',label:'South polar vents',lat:-78.498,lon:45.486,detail:'A field of icy jets under Saturn'},
 {id:'io',world:'io',label:'Volcanic twilight',lat:-13.541,lon:-79.459,detail:'Volcanic terrain beneath Jupiter'},
 {id:'mars',world:'mars',label:'The red mesas',lat:29.561,lon:145.407,detail:'Ochre plains and windblown dust'},
 {id:'titan',world:'titan',label:'Methane coast',lat:-76.412,lon:-57.954,detail:'Land within walking distance of a polar sea'},
 {id:'mare',world:'titan',label:'Titan at sea',lat:-70.893,lon:-60.815,detail:'A floating base on liquid hydrocarbons'},
 {id:'earth',world:'earth',label:'Tuscan foothills',lat:44,lon:11,detail:'Return to a green Earth'},
 {id:'ocean',world:'earth',label:'Open ocean',lat:12,lon:64,detail:'Splashdown in the Arabian Sea'},
 {id:'moonbase',world:'moon',label:'Selene Terminal',lat:SELENE.lat,lon:SELENE.lon,detail:'Walk from Pad 10B to the crater terminal'},
 {id:'monolith',world:'moon',label:'Lunar monolith',lat:LUNAR_SITE.lat,lon:LUNAR_SITE.lon,detail:'A black monument in the polar highlands'},
 {id:'moon',world:'moon',label:'Eastern limb',lat:-41.111,lon:78.969,detail:'Earth above the lunar horizon'},
 {id:'venus',world:'venus',label:'The furnace',lat:18.333,lon:35.55,detail:'An instrumented landing under the clouds'},
 {id:'alps',world:'earth',label:'Mont Blanc massif',lat:45.865,lon:6.883,detail:'A modeled Alpine cirque of granite and snow'},
 {id:'city',world:'earth',label:'City at dusk',lat:31.23,lon:121.47,detail:'An imagined riverfront skyline inspired by Shanghai'},
 {id:'volcano',world:'earth',label:'Mount Etna',lat:37.754,lon:15.009,detail:'A simulated eruption on the flank of Sicily’s volcano'},
 {id:'olympus',world:'mars',label:'Olympus Mons',lat:18.692,lon:-133.834,detail:'A model of the shield volcano’s nested caldera walls'},
 {id:'canyon',world:'mars',label:'Valles Marineris',lat:-7.277,lon:-79.332,detail:'A modeled canyon of layered cliffs and landslide fans'},
 {id:'finisio',world:'mw51705241857w3',label:'Twin sunrise',lat:-81.1,lon:-72.41451613465694,epoch:26000,detail:'Two stars low over a ridge on Finisio d'}
] as const
export type SiteId=typeof sites[number]['id']
// All of these resolve through the same coordinate parser as a shared link.
export const otherSites=[
 {id:'riuniel-d',world:'mw4w3',name:'Riuniel d',lat:-76,lon:-82,label:'A low-gravity ocean',detail:'Deploy the boat and follow the star’s reflection'},
 {id:'axaven-c',world:'mw226w2',name:'Axaven c',lat:52,lon:142,label:'Dust devils',detail:'Take the rover between towers of wind-cut rock'},
 {id:'enomtar-d',world:'mw24w3',name:'Enomtar d',lat:-76,lon:-168,label:'Blue ice',detail:'Explore a frozen basin under the low sun'},
 {id:'myivnis-f',world:'mw3r5',name:'Myivnis f',lat:-74,lon:-106,label:'Airless peaks',detail:'Walk among ice pinnacles in a vacuum'},
 {id:'riuniel-e',world:'mw4r4',name:'Riuniel e',lat:-80,lon:180,label:'Starlit ridges',detail:'Leave wheel tracks on a rocky plain'}
] as const
export function chooseField(random=Math.random){
 for(let i=0;i<16;i++){
  const system=systemAt(1+Math.floor(random()*SYSTEM_COUNT))
  const options=system.planets.filter(p=>p.landable)
  if(!options.length)continue
  const id=options[Math.floor(random()*options.length)].id
  if(!ensureGalaxyBody(id)||!canLand(id))continue
  // Select a visible day side at epoch zero. A uniform solar azimuth
  // and a low to medium stellar altitude give the relief side lighting.
  const sky=new Ephemeris(),sun=sky.sunDir(id)
  const {x,y,z}=sky.axes(id)
  const n=sun.clone().applyAxisAngle(tangent(y,sun),(36+random()*44)*RAD).applyAxisAngle(sun,random()*TAU)
  const lat=Math.atan2(n.dot(y),Math.hypot(n.dot(x),n.dot(z)))/RAD
  const lon=Math.atan2(n.dot(z),n.dot(x))/RAD
  return id+','+lat.toFixed(8)+','+lon.toFixed(8)
 }
 return 'mw24w3,-76,-168'
}
// A world may have several very different field trips. Match the rotating
// position, including after a checkpoint or a launch and a second landing.
export function siteAt(f:Flight){
 const {id,n,b}=f.d
 if(!f.s.onGround)return
 const {x,y,z}=f.e.axes(id)
 const X=n.dot(x),Y=n.dot(y),Z=n.dot(z)
 return [...sites,...otherSites].find(s=>{
  if(s.world!==id)return false
  const lat=s.lat*RAD,lon=s.lon*RAD
  const chord=Math.hypot(X-Math.cos(lat)*Math.cos(lon),Y-Math.sin(lat),Z-Math.cos(lat)*Math.sin(lon))
  return chord*b.r<1000
 })
}
export function placeSurface(f:Flight,id:Id,lat:number,lon:number,vehicle:VehicleId='pl01',epoch=0){
 if(id.startsWith('mw')&&!ensureGalaxyBody(id))return false
 if(!canLand(id)&&id!=='earth'||![lat,lon].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lon)>180)return false
 if(!canLandVehicle(vehicle,!!B[id].atmos))vehicle='pl01'
 f.reset(id,vehicle,epoch)
 f.seleneLander=id==='moon'&&lat===SELENE.lat&&lon===SELENE.lon&&vehicle==='pl01'
 f.surfaceStart=true;f.surfacePoint={id,lat,lon,epoch}
 const {s,e}=f,{x,y,z}=e.axes(id),b=B[id]
 const n=x.multiplyScalar(Math.cos(lat*RAD)*Math.cos(lon*RAD)).addScaledVector(y,Math.sin(lat*RAD)).addScaledVector(z,Math.sin(lon*RAD)*Math.cos(lat*RAD)).normalize()
 const base=radius(b,n)
 s.p.copy(n).multiplyScalar(base)
 const d=instruments(s,e)
 s.p.setLength(base+d.ground+d.contact)
 s.u.copy(cross(b.pole,s.p)).multiplyScalar(b.spin).addScaledVector(n,d.surfaceRate)
 s.q.copy(orient(n,d.east.clone().negate()))
 if(id==='moon'&&lat===LUNAR_SITE.lat&&lon===LUNAR_SITE.lon&&vehicle==='pl01')
  s.q.premultiply(new Q().setFromAxisAngle(n,2.38))
 s.gearDown=!d.water;s.gear=+s.gearDown
 s.omega.setScalar(0);s.onGround=true;s.control='hold'
 s.shieldOpen=false;s.shield=0;s.throttle=0;s.burn=0
 f.d=instruments(s,e)
 f.note((d.water?'Afloat on ':'Landed on ')+b.name,'good')
 return true
}
export function placeSite(f:Flight,key:string,vehicle:VehicleId='pl01'){
 if(key==='random')key=chooseField()
 const a=sites.find(s=>s.id===key)
 if(a)return placeSurface(f,a.world,a.lat,a.lon,vehicle,'epoch' in a?a.epoch:0)
 // Field links are a place, never a saved ship state or an instruction to
 // initiate a maneuver. Decode only a known body and two decimal angles.
 if(key.length>80)return false
 const m=/^([a-z0-9-]+),(-?\d{1,3}(?:\.\d{1,12})?),(-?\d{1,3}(?:\.\d{1,12})?)$/.exec(key)
 if(!m)return false
 const [,id,lat,lon]=m
 if(Math.abs(+lat)>90||Math.abs(+lon)>180||(!isGalaxyPlanet(id)&&!availableDestination(id)))return false
 return placeSurface(f,id,+lat,+lon,vehicle)
}
export function fieldKey(f:Flight){
 if(!f.s.onGround||f.s.destroyed||!canLand(f.d.id))return
 const {n,id}=f.d,{x,y,z}=f.e.axes(id)
 const a=n.dot(x),b=n.dot(y),c=n.dot(z)
 const lat=Math.atan2(b,Math.hypot(a,c))/RAD,lon=Math.atan2(c,a)/RAD
 const site=siteAt(f)
 if(site&&!('name' in site)&&Math.abs(lat-site.lat)<1e-8&&Math.abs(lon-site.lon)<1e-8)return site.id
 return id+','+lat.toFixed(8)+','+lon.toFixed(8)
}
