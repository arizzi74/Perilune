import test from 'node:test'
import assert from 'node:assert/strict'
import {flightCsv} from '../src/expedition/ascent/telemetry-csv'

test('flight CSV exports unit-labeled samples with converted controls and CRLF rows',()=>{
 const samples=[
  {time:-2.5,stage:'countdown' as const,alt:123.45,speed:6.789,airspeed:5.432,mach:.01678,dynamicPressure:17.89,load:1.234,prop:120000.04,boosterProp:3000000.05,pitch:Math.PI/4,throttle:.625,auto:true},
  {time:10,stage:'upper' as const,alt:4567.89,speed:789.12,airspeed:700.34,mach:2.34567,dynamicPressure:12345.67,load:3.456,prop:98765.43,boosterProp:2500000.06,pitch:Math.PI/3,throttle:.8,auto:false},
 ]
 const csv=flightCsv({length:samples.length,sample:index=>samples[index]})
 assert.equal(csv,
  'mission_time_s,stage,mode,altitude_m_asl,inertial_speed_m_s,airspeed_m_s,mach,dynamic_pressure_pa,load_g,starship_propellant_kg,booster_propellant_kg,pitch_deg,throttle_pct\r\n'+
  '-2.500,countdown,AUTO,123.5,6.8,5.4,0.017,17.9,1.23,120000.0,3000000.0,45.00,62.5\r\n'+
  '10.000,upper,MANUAL,4567.9,789.1,700.3,2.346,12345.7,3.46,98765.4,2500000.1,60.00,80.0\r\n')
 assert.ok(!csv.replace(/\r\n/g,'').includes('\n'))
})
