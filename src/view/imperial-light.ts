import {Color,Vector3,Vector4} from 'three'
import {signature} from '../imperium/orbits'
import type {ImperiumBiome,ImperiumWorld} from '../imperium/worlds'

// Artwork is specified as display swatches. The orbital pass composites
// in display RGB and terrain/architecture shade in linear radiance.
type Palette=[haze:number,zenith:number,bed:number,rock:number,lamp:number,shadow:number,density:number,cover:number,light:number]
const colors:Record<ImperiumBiome,Palette>={
 desert:[0xffdfb0,0x8997a4,0xe6b171,0x8e5736,0xffdbac,0x887264,.00029,.13,4.2],
 industrial:[0xbbc5c6,0x587189,0x6a7266,0x3f4240,0xffce95,0x606e85,.00035,.68,3.8],
 ocean:[0xc7d7de,0x586f83,0x69836d,0x364448,0xffe6d6,0x4d6373,.00031,.84,3.7],
 temperate:[0xe0e9e9,0x537fa9,0x778451,0x514839,0xffe6c6,0x6f8593,.00021,.32,4.2],
 ice:[0xe7f5ff,0x577998,0xc3d2e0,0x56636e,0xfff6e8,0x8f9db0,.00025,.52,3.8],
 forest:[0xc2cec0,0x667987,0x525d34,0x393834,0xffddaa,0x61716d,.00029,.55,4.0],
 rock:[0xe1bda7,0x656877,0x9c745d,0x544445,0xffdcc1,0x645768,.00017,.16,4.35],
 volcanic:[0xf6a66f,0x664948,0x453636,0x201e1e,0xffbd91,0x804239,.00038,.78,3.4],
 storm:[0xadbdc7,0x33404e,0x555956,0x2d3539,0xbdd1e7,0x51637a,.00049,.94,2.52],
 garden:[0xffedd7,0x789db6,0x8b9251,0x9c825a,0xffe6c3,0x81929b,.00025,.23,4.4]
}
const heroes:Record<string,Palette>={
 arvon:[0xaab5c5,0x405169,0xbfb9ad,0x555357,0xfff1de,0x505872,0,0,4.76],
 krelln:[0xc3b79f,0x584741,0x9d8e82,0x3e3737,0xffe6ca,0x5e4d4b,0,0,5.08],
 ven:[0xe8a496,0x683e63,0xe68c8f,0x763549,0xffddb4,0x926683,.000215,.85,3.98],
 arrakis:[0xf0ce99,0x798a97,0xeaba80,0x8c4d2c,0xffe6c6,0xa18770,.000142,.118,4.36],
 caladan:[0xc8d4d7,0x435e75,0x637b50,0x353c3b,0xffedd2,0x637b95,.00019,.83,3.42],
 enfeil:[0xb2c5ca,0x435361,0x413f3c,0x343737,0xc3d9e7,0x71899a,.000335,.91,2.38],
 wallach:[0xd6e0e2,0x365364,0xaabdc6,0x283642,0xeeeef1,0x7895bb,.000119,.10,4.52],
 ix:[0xb8ced4,0x344c61,0x455944,0x363b3e,0xffdbac,0x566a7e,.000157,.53,4.91],
 giedi:[0xf4f4f4,0xdbdbdb,0xa0a0a0,0x474747,0xffffff,0x6c6c6c,.000162,.19,4.2],
 salusa:[0x94a9b5,0x3f5361,0x414742,0x2c363a,0xc0d4df,0x44576b,.000246,.98,2.18],
 kaitain:[0xffecd0,0x7d9aae,0x7c8f49,0x8d734d,0xffdcaf,0x8d8874,.00023,.22,4.9],
 tleilax:[0xb2b793,0x3e5852,0x78764b,0x4a4030,0xffda9f,0x697165,.000181,.65,3.74],
 lankiveil:[0xb6d5e0,0x43627e,0xd7e9ef,0x324760,0xffebd5,0x6786a8,.000153,.51,3.77],
 ginaz:[0xc3e6ee,0x2d638b,0x486f57,0x424440,0xfff0d7,0x65819a,.000152,.416,4.38],
 buzzell:[0xadc9ce,0x3f506b,0x606d77,0x35384a,0xd8dbf4,0x60809a,.00026,.824,3.02],
 chapterhouse:[0xe1d7ae,0x6692a2,0x8c8854,0x644d34,0xffe6c6,0x7e725e,.00016,.27,4.07],
 rossak:[0xb2a3bc,0x463256,0x6a5179,0x38334a,0xfad9df,0x8074a1,.000247,.625,4.06],
 poritrin:[0xbadad6,0x41798b,0x737e46,0x50493d,0xffedc4,0x5b8086,.000168,.38,4.1],
 junction:[0xb6c4d2,0x486582,0x808689,0x4d565d,0xf8e8d2,0x72829c,.000151,.472,4.29],
 corrin:[0xc18061,0x562b35,0x6b3930,0x372730,0xff7347,0xa35649,.000201,.28,4.86],
 hagal:[0xc0dbcb,0x3b6582,0x6c857b,0x3c4653,0xe9eff7,0x7985a1,.000172,.253,4.22],
 ecaz:[0xc5d5c7,0x4f786f,0x526540,0x393e3d,0xffde9e,0x628682,.000277,.674,4.02],
 tupile:[0xc28b8a,0x493655,0x5a4d54,0x2a2438,0xffb98a,0x866378,.000196,.423,3.54],
 richese:[0xe5e5e9,0x6b7896,0x786f62,0x474652,0xffefe3,0x7b7da5,.00025,.4,4.1]
}
// Stable IDs shared with the orbital and ground shaders. Never derive
// these from the insertion order of the display swatches.
export const palettes:readonly ImperiumBiome[]=[
 'desert','rock','ocean','temperate','ice','forest','volcanic','industrial','storm','garden'
]
const codes:Record<string,number>={giedi:1,ix:3,wallach:4,enfeil:5,lankiveil:6,ginaz:7,buzzell:8,chapterhouse:9,corrin:10,rossak:11,arvon:12,krelln:13}
const terrainCodes:Record<string,number>={giedi:1,enfeil:2,wallach:3,arrakis:4,ginaz:5,lankiveil:6,buzzell:7,kaitain:8,rossak:9,chapterhouse:10,poritrin:11,ven:12,arvon:13,krelln:14,ix:15}
export const terrainRole=(w:ImperiumWorld)=>terrainCodes[w.id]??0
export function climateFor(w:ImperiumWorld){
 const seed=signature(w.id+'biome'),climate=palettes.indexOf(w.biome)
 const [haze,sky,bed,rock,lamp,shade,density,cover,intensity]=heroes[w.id]??colors[w.biome]
 const blend=(col:number,k:number)=>new Color(col).lerp(new Color(w.color),heroes[w.id]?0:k)
 const rgb=(c:Color)=>new Vector3(c.r,c.g,c.b)
 const dust=blend(haze,.14),blue=blend(sky,.13),land=blend(bed,.33),stone=blend(rock,.086)
 if(!w.pressure){dust.set(0x17141c);blue.set(0x020307)}
 return {seed,climate,density:w.pressure?(heroes[w.id]?density:density*.612):0,cover:w.pressure?cover:0,intensity,
  haze:dust,sky:blue,bed:land,rock:stone,lamp:new Color(lamp),shade:new Color(shade),
  orbital:{
   planetInfo:{value:new Vector4(climate,seed,w.pressure?cover:0,w.gasGiant?2:codes[w.id]??0)},
   hazeRGB:{value:rgb(dust.clone().convertLinearToSRGB())},
   skyRGB:{value:rgb(blue.clone().convertLinearToSRGB())},
   bedRGB:{value:rgb(land.clone().convertLinearToSRGB())},
   rockRGB:{value:rgb(stone.clone().convertLinearToSRGB())}
  }
 }
}
export function flashAt(w:ImperiumWorld,time:number){
 if(w.biome!=='storm'&&!w.gasGiant)return 0
 const t=(time+signature(w.id)*5)%11.09
 return Math.exp(-Math.abs(t-1.42)*16)*.76+Math.exp(-Math.abs(t-1.63)*9)*.58+Math.exp(-Math.abs(t-7.05)*12)
}
