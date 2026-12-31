import type {IUniform,MeshStandardMaterial} from 'three'

export type TerrainKind='ground'|'ocean'|'glacier'|'slab'|'rock'|'landscape'|'apron'|'padSteel'
export type TerrainBinding={kind:TerrainKind,uniforms:Record<string,IUniform>}
export const terrainBindings=new WeakMap<MeshStandardMaterial,TerrainBinding>()

export function registerTerrain(material:MeshStandardMaterial,kind:TerrainKind,uniforms:Record<string,IUniform>){
 terrainBindings.set(material,{kind,uniforms})
}
