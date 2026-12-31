// Regenerate offline trajectories with node scripts/solar-vectors.mjs.
// JPL Horizons geometric ICRF states at 2026-12-22 09:00 TDB through
// 2027-01-27 09:00. One request at a time per JPL's API fair-use policy.
import {execFileSync} from 'node:child_process'
import {writeFileSync,readFileSync,existsSync,mkdirSync} from 'node:fs'
import {Vector3} from 'three'
const cache=process.env.SOLAR_CACHE||'research/solar'
mkdirSync(cache,{recursive:true})
const data={}
function vectors(id,target,center,step){
 const file=cache+'/'+id+'.txt'
 if(!existsSync(file)){
  const fields={COMMAND:target,EPHEM_TYPE:'VECTORS',CENTER:'500@'+center,START_TIME:'2026-12-22 09:00',STOP_TIME:'2027-01-27 09:00',
    STEP_SIZE:step+'m',CSV_FORMAT:'YES',VEC_TABLE:'2',REF_PLANE:'FRAME',OUT_UNITS:'KM-S'}
  const params=Object.entries(fields).flatMap(([k,val])=>['--data-urlencode',k+"='"+val+"'"])
  execFileSync('curl',['-fsSG','--retry','3','https://ssd.jpl.nasa.gov/api/horizons.api','--data-urlencode','format=text',...params,'-o',file])
 }
 const text=readFileSync(file,'utf8')
 if(!text.includes('$$SOE')||!text.includes('Reference frame : ICRF'))throw Error('Missing JPL data for '+id)
 const input=text.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n')
 const stride=(input.length-1)*step/(36*1440)
 if(!Number.isInteger(stride)||!stride||+input[0].split(',')[0]!==2461396.875)throw Error('Wrong grid '+id)
 const table=[]
 for(let i=0;i<input.length;i+=stride){
  const [x,y,z,vx,vy,vz]=input[i].split(',').slice(2,8).map(Number)
  append(table,[x,z,-y,vx,vz,-vy])
 }
 data[id]=table
}
// Store metres and metres per second. Preserve millimetres for tiny binary
// systems and round slow heliocentric trajectories only to centimetres.
function append(table,row){
 for(let j=0;j<6;j++){
  const n=row[j]*1000
  if(!Number.isFinite(n))throw Error('Bad vector')
  table.push(+n.toFixed(j<3?(Math.abs(n)<1e11?3:2):7))
 }
}
for(const [id,target] of Object.entries({mercury:199,venus:299,mars:499,saturn:699,uranus:799,neptune:899,pluto:9,
 eris:920136199,quaoar:920050000,orcus:920090482,salacia:920120347,patroclus:920000617,didymos:920065803})){
 vectors(id,target,10,({saturn:180,uranus:180,neptune:360,patroclus:360,didymos:120,orcus:720,mercury:1440})[id]??4320)
}
vectors('plutooffset',999,9,720)
for(const [id,[target,step]] of Object.entries({
 phobos:[401,30],deimos:[402,120],amalthea:[505,45],himalia:[506,180],
 mimas:[601,60],enceladus:[602,120],tethys:[603,180],dione:[604,240],rhea:[605,360],titan:[606,360],
 hyperion:[607,360],iapetus:[608,360],phoebe:[609,360],
 miranda:[705,120],ariel:[701,240],umbriel:[702,360],titania:[703,360],oberon:[704,360],
 proteus:[808,90],triton:[801,360],nereid:[802,360],charon:[901,720],styx:[905,720],nix:[902,720],kerberos:[904,720],hydra:[903,720],
 dysnomia:[120136199,1440],weywot:[120050000,720],vanth:[120090482,720],actaea:[120120347,360],dimorphos:[120065803,60],menoetius:[120000617,360]
})){
 const center=target>1e8?target+800000000:target>900?9:Math.floor(target/100)*100+99
 vectors(id,target,center,step)
}
for(const [id,target] of Object.entries({
 ceres:1,haumea:136108,makemake:136472,gonggong:225088,sedna:90377,varuna:20000,
 vesta:4,pallas:2,hygiea:10,interamnia:704,davida:511,europa52:52,sylvia:87,cybele:65,eunomia:15,juno:3,
 psyche:16,fortuna:19,bamberga:324,iris:7,hebe:6,massalia:20,lutetia:21,mathilde:253,ida:243,gaspra:951,eros:433,
 itokawa:25143,bennu:101955,ryugu:162173,apophis:99942,hektor:624,eurybates:3548,euphrosyne:31,thisbe:88,camilla:107
}))vectors(id,target+';',10,4320)
// Haumea's moons are missing from the live Horizons service. Reconstruct
// approximate positions from the HST-only fit, Proudfoot et al. (2024),
// table 2, https://doi.org/10.3847/PSJ/ad26e9 . Epoch JD 2454615.0 TDB,
// J2000 ecliptic elements. Actual orbital phase at this date is uncertain.
function haumeaMoon(id,a,e,i,w,node,anomaly,mass){
 const rad=Math.PI/180,u=new Vector3(1),axis=new Vector3(0,0,1)
 const rotate=p=>p.applyAxisAngle(axis,w*rad).applyAxisAngle(u,i*rad).applyAxisAngle(axis,node*rad).applyAxisAngle(u,23.4392911*rad)
 const n=Math.sqrt(6.6743e-20*(3952.44+mass)*1e18/a**3),z=Math.sqrt(1-e*e)
 const table=[]
 for(let day=0;day<=36;day++){
  const m=anomaly*rad+(2461396.875-2454615+day)*86400*n
  let E=m
  for(let k=0;k<8;k++)E-=(E-e*Math.sin(E)-m)/(1-e*Math.cos(E))
  const c=Math.cos(E),s=Math.sin(E),d=n*a/(1-e*c)
  const p=rotate(new Vector3(a*(c-e),a*z*s)),v=rotate(new Vector3(-s*d,c*z*d))
  append(table,[p.x,p.z,-p.y,v.x,v.z,-v.y])
 }
 data[id]=table
}
haumeaMoon('namaka',25506,.2179,69.005,118.35,23.725,185.19,1.18)
haumeaMoon('hiiaka',49371,.0542,77.394,98.34,13.11,154.53,12.13)
writeFileSync('src/sim/solar-vectors.json',JSON.stringify(data)+'\n')
