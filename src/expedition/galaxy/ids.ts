export type GalaxyRegion=`mw${number}`
export type GalaxyStar=`${GalaxyRegion}a`|`${GalaxyRegion}b`
export type GalaxyGiant=`${GalaxyRegion}g${number}`
export type GalaxyAir=`${GalaxyRegion}w${number}`
export type GalaxyRock=`${GalaxyRegion}r${number}`
export type GalaxyPlanet=GalaxyGiant|GalaxyAir|GalaxyRock
export type GalaxyId=GalaxyStar|GalaxyPlanet
export const isGalaxyStar=(id:string):id is GalaxyStar=>typeof id==='string'&&id.startsWith('mw')&&/^mw[1-9]\d{0,11}[ab]$/.test(id)
export const isGalaxyPlanet=(id:string):id is GalaxyPlanet=>typeof id==='string'&&id.startsWith('mw')&&/^mw[1-9]\d{0,11}[grw][1-8]$/.test(id)
export const isGalaxyBody=(id:string):id is GalaxyId=>isGalaxyStar(id)||isGalaxyPlanet(id)
export const galaxyRegion=(id:GalaxyId)=>id.slice(0,isGalaxyStar(id)?-1:-2) as GalaxyRegion
export const galaxyAddress=(id:string)=>isGalaxyBody(id)?Number(galaxyRegion(id).slice(2)):undefined
