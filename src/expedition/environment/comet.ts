import * as T from 'three'

// Gaskell et al., SPC SHAP5 (2017), from Rosetta / OSIRIS observations.
// See pack-comet.mjs for the complete attribution and reproducible export.
export function readNucleus(data:ArrayBuffer){
 const count=24877
 if(data.byteLength!==447750)throw Error('Missing 67P shape data')
 const view=new DataView(data)
 const position=new Float32Array(count*3),faces=new Uint16Array(49748*3)
 const ao=new Float32Array(count)
 for(let i=0;i<count;i++){
  // Body-fixed x,z,-y puts the spin axis up. Units are km.
  position[3*i]=view.getInt16(6*i,true)*.0001
  position[3*i+1]=view.getInt16(6*i+4,true)*.0001
  position[3*i+2]=-view.getInt16(6*i+2,true)*.0001
  ao[i]=.865
 }
 for(let i=0;i<faces.length;i++)faces[i]=view.getUint16(count*6+i*2,true)
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.BufferAttribute(position,3))
 geometry.setAttribute('occlusion',new T.BufferAttribute(ao,1))
 geometry.setIndex(new T.BufferAttribute(faces,1))
 geometry.computeVertexNormals()
 // Local curvature approximates ambient occlusion in pits and overhangs.
 const pos=geometry.getAttribute('position'),normal=geometry.getAttribute('normal')
 const x=new T.Vector3(),y=new T.Vector3(),out=new T.Vector3()
 const sum=new Float32Array(count),degree=new Uint16Array(count)
 for(let i=0;i<faces.length;i++){
  const a=faces[i],b=faces[i%3===2?i-2:i+1]
  x.fromBufferAttribute(pos,a);y.fromBufferAttribute(pos,b);out.fromBufferAttribute(normal,a)
  sum[a]+=x.sub(y).normalize().dot(out)
  degree[a]++
 }
 for(let i=0;i<count;i++)if(degree[i])ao[i]=Math.min(1.02,Math.max(.32,.844+sum[i]*1.73/degree[i]))
 return geometry
}
