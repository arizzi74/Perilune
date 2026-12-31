import type {LaunchRecorder} from './recorder'

const columns = [
 'mission_time_s',
 'stage',
 'mode',
 'altitude_m_asl',
 'inertial_speed_m_s',
 'airspeed_m_s',
 'mach',
 'dynamic_pressure_pa',
 'load_g',
 'starship_propellant_kg',
 'booster_propellant_kg',
 'pitch_deg',
 'throttle_pct',
]

const fixed = (value:number,places:number)=>value.toFixed(places)

export function flightCsv(recorder:Pick<LaunchRecorder,'length'|'sample'>):string{
 const rows=[columns.join(',')]
 for(let i=0;i<recorder.length;i++){
  const s=recorder.sample(i)
  rows.push([
   fixed(s.time,3),
   s.stage,
   s.auto?'AUTO':'MANUAL',
   fixed(s.alt,1),
   fixed(s.speed,1),
   fixed(s.airspeed,1),
   fixed(s.mach,3),
   fixed(s.dynamicPressure,1),
   fixed(s.load,2),
   fixed(s.prop,1),
   fixed(s.boosterProp,1),
   fixed(s.pitch*180/Math.PI,2),
   fixed(s.throttle*100,1),
  ].join(','))
 }
 return rows.join('\r\n')+'\r\n'
}
