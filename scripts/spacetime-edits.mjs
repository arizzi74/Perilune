// Phase, in and out points for the in-engine stereo capture.
export const shots = [
  { id: 'bridge',     begin: 0,    end: 3.5,  phaseIn: .31, phaseOut: .77 },
  { id: 'hypercube',  begin: 3.5,  end: 6.5,  phaseIn: .30, phaseOut: .82 },
  { id: 'branes',     begin: 6.5,  end: 9,    phaseIn: .27, phaseOut: .64 },
  { id: 'ergosphere', begin: 9,    end: 11.5, phaseIn: .24, phaseOut: .68 },
  { id: 'torus',      begin: 11.5, end: 14,   phaseIn: .23, phaseOut: .53 },
  { id: 'bubbles',    begin: 14,   end: 17,   phaseIn: .35, phaseOut: .72 },
  { id: 'bounce',     begin: 17,   end: 20,   phaseIn: .35, phaseOut: .79 },
]

// The same camera in the WebGPU capture and the take-controls links.
export function cameraAt(shot, fraction) {
  return {
    u: shot.phaseIn + (shot.phaseOut - shot.phaseIn) * fraction,
    yaw: .082 * Math.sin(Math.PI * fraction),
    pitch: .026 * Math.sin(Math.PI * (2 * fraction + .1)),
    zoom: 1 + .06 * Math.sin((fraction - .5) * Math.PI)
  }
}
