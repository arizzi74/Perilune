import type {Material,MeshStandardMaterial,Texture} from 'three'

type Frost={texture:Texture,amount:{value:number},upperStage:boolean}
const frost=new WeakMap<Material,Frost>()

export function registerTankFrost(material:MeshStandardMaterial,texture:Texture,amount:{value:number},upperStage:boolean){
 frost.set(material,{texture,amount,upperStage})
}

export function tankFrost(material:Material){return frost.get(material)}
