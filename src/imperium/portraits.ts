import {imperialHosts,isImperialStar} from './orbits'

// Map-only star icons share the simulator's temperature classes. The
// three-dimensional photospheres use the actual system's parameters.
export function imperialPortrait(id:string){
 if(!isImperialStar(id))return id
 const kelvin=imperialHosts[id].temperature
 return kelvin>7200?'siriusa':kelvin>6100?'alphaa':kelvin>5300?'alphab':'k16a'
}
