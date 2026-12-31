import {GalaxyStar,GalaxyPlanet,GalaxyAir,GalaxyGiant} from './ids'
import type {World,Star} from './model'

// Only actually charted systems are shared with the flight engine.
// Separate identity guards prevent unvalidated IDs from binding a body.
export const galaxyStars=new Map<GalaxyStar,Star>()
export const galaxyPlanets=new Map<GalaxyPlanet,World>()
export const knownStar=(id:string):id is GalaxyStar=>typeof id==='string'&&id.startsWith('mw')&&galaxyStars.has(id as GalaxyStar)
export const knownPlanet=(id:string):id is GalaxyPlanet=>typeof id==='string'&&id.startsWith('mw')&&galaxyPlanets.has(id as GalaxyPlanet)
export const knownGiant=(id:string):id is GalaxyGiant=>knownPlanet(id)&&galaxyPlanets.get(id)!.giant
export const knownAir=(id:string):id is GalaxyAir=>knownPlanet(id)&&galaxyPlanets.get(id)!.air
