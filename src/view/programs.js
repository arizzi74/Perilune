// Both the WebGL material and the offline WebGPU compiler assemble the
// same source strings, including the optional atmosphere and lens variants.
export function solarSource({bend,optics,skySource,plasma}){
 return bend+optics+skySource.replace('// SOLAR_PLASMA',plasma)
}
export function planetSources({bend,occultation,planetSource,worlds,ringSource,weather,exo,jovianAtmosphere,terrestrialSource,coastalAir,frontier}){
 const terrestrial=terrestrialSource.replace('// LAUNCH_SITE',coastalAir)
 return {
  chartedFrag:occultation+planetSource.split('// WEATHER_FIELD')[0]+worlds,
  planetFrag:bend+occultation+planetSource
   .replace('// RING_FIELD',ringSource).replace('// WEATHER_FIELD',weather)
   .replace('// EXOPLANET',exo).replace('// JOVIAN_VOLUME',jovianAtmosphere)
   .replace('// TERRESTRIAL_VOLUME',terrestrial).replace('// FRONTIER',frontier)
 }
}
export function externalWorldSource(charted,weather){
 const entry=charted.lastIndexOf('void main(){')
 const main=charted.slice(entry)
  .replace('windsAndHaze(rd,p,n,uv,d,mu,solar)','orbitalSurface(rd,p,n,uv,d,mu,solar,pixel)')
  .replace('clouds(cp,dot(cn,light),solar,transition*smoothstep(0.,.0004,gap))',
   'orbitalClouds(cp,dot(cn,light),solar,transition*smoothstep(0.,.0004,gap),orbitalFootprint(cn,rd,t,pixel))')
 return charted.slice(0,entry)+weather+'\n'+main
}
export function stellarSource({stellar,kerr,lens,golden,caustics,pulsar},trace,black,gargantua,psr){
 return stellar.replace('// BLACK_HOLE',trace?kerr:black?lens:'')
  .replace('// GARGANTUA',gargantua?golden.replace('// CAUSTICS',caustics):'')
  .replace('// PULSAR',psr?pulsar:'')
}
