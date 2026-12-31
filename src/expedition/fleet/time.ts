import type {Flight} from '../../sim/flight'

// Docking and the final lunar burns advance several physical steps per
// frame. Respect the same life-support limit as Flight's coast controller.
export function crewAtRisk(f:Flight){
 const cabin=f.s.services
 return !!(cabin?.enabled&&cabin.danger>0)
}

// Flight.setRate is also the pilot's explicit time-control command. Crew
// operations use the same timing rules while keeping the pilot's pause.
export function setRatePreservingPause(f:Flight,rate:number){
 const paused=f.paused
 f.setRate(rate)
 f.paused=paused
}
