import {shots,cameraAt} from '../../scripts/spacetime-edits.mjs'
import {chapter, type ChapterId} from '../expedition/spacetime/catalog'

export {stamp} from './program.ts'
export const fps = 24
export const total = shots.at(-1)!.end * fps
export const endCard = total

// For cuts without a ship on screen, use the capture's carried-over vehicle.
const vehicles: Partial<Record<ChapterId, 'lyra' | 'asterion'>> = {
  bridge: 'lyra', hypercube: 'lyra', branes: 'lyra', ergosphere: 'lyra',
  torus: 'asterion', bubbles: 'asterion', bounce: 'asterion',
}

export const chapters = shots.map(({id, begin, end, phaseIn, phaseOut}, i) => {
  const scene = chapter(id)
  const vehicle = scene && vehicles[scene.id]
  if (!scene || !vehicle) throw new Error(`Unknown Spacetime film scene ${id}`)

  const frame = begin * fps
  const next = end * fps
  const length = next - frame
  const span = phaseOut - phaseIn
  const heroFrame = Math.max(0, Math.min(length - 1, Math.round((scene.hero - phaseIn) / span * length)))
  const route=pilotLink(i,heroFrame/length)
  return {
    i, frame, at: begin, next, length, clip: id, offset: 0, poster: frame+heroFrame,
    title: scene.name, where: scene.concept, description: scene.clue,
    route, action: vehicle === 'lyra' ? 'Pilot Lyra' : 'Pilot Asterion',
  }
})

export const atTime = (sec: number) => chapters.reduce((current, next) => sec >= next.at ? next : current, chapters[0])

function pilotLink(index:number,fraction:number){
  const shot=shots[index]
  const {u,yaw,pitch,zoom}=cameraAt(shot,fraction)
  const look=[yaw,pitch,zoom].map(n=>n.toFixed(6)).join(',')
  const query=new URLSearchParams({spacetime:shot.id,vehicle:vehicles[shot.id as ChapterId]!,
    pilot:'1',at:u.toFixed(6),ship:'1',look})
  return './?'+query
}

// Keep the actual film frame when a pilot takes over between chapter
// markers. The ship is stationary until the first thrust input.
export function takeControls(seconds:number){
  const frame=Math.min(total-1,Math.max(0,Math.floor(seconds*fps+1e-6)))
  const c=atTime(frame/fps)
  return pilotLink(c.i,(frame-c.frame)/c.length)
}
