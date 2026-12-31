// Rebuild the local, quantized mesh with:
// node src/expedition/environment/pack-comet.mjs [downloaded .wrl]
// R. Gaskell, L. Jorda, C. Capanna, S. Hviid and P. Gutierrez,
// SPC SHAP5 Cartesian plate model for comet 67P/C-G 50K plates,
// RO-C-MULTI-5-67P-SHAPE-V2.0:CG_SPC_SHAP5_050K_CART,
// NASA Planetary Data System and ESA Planetary Science Archive, 2017.
// https://data.nasa.gov/dataset/shape-models-of-67p-churyumov-gerasimenko-v2-0
import {readFile,writeFile} from 'node:fs/promises'
const source='https://pdssbn.astro.umd.edu/holdings/ro-c-multi-5-67p-shape-v2.0/data/triplate/spc_lam_psi/shap5/cg_spc_shap5_050k_cart.wrl'
const text=process.argv[2]?await readFile(process.argv[2],'utf-8'):await (await fetch(source)).text()
const fields=s=>s.trim().split(/\s+/).map(Number)
const vertices=fields(text.split('point [')[1].split(']')[0].replace(/#.*/g,''))
const faces=fields(text.split('coordIndex [')[1].split(']')[0]).filter(n=>n!==-1)
if(vertices.length!==3*24877||faces.length!==3*49748)throw Error('Unexpected shape model dimensions')
const bytes=Buffer.alloc((vertices.length+faces.length)*2)
let i=0
for(const x of vertices){
 if(!Number.isFinite(x))throw Error('Invalid vertex')
 bytes.writeInt16LE(Math.round(x*10000),i);i+=2
}
for(const index of faces){
 if(!Number.isInteger(index)||index<0||index>=24877)throw Error('Invalid face')
 bytes.writeUInt16LE(index,i);i+=2
}
await writeFile(new URL('./shap5.bin',import.meta.url),bytes)
