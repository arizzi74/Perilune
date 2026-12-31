// Planetary maps store sea level as zero before ellipsoid curvature.
// Taper only the final centimetre of wet terrain, leaving all dry
// vertices fixed even when the lander is on a mixed coastal patch.
export const shorelineLimit=.012
export const earthGravity=9.80665

// k is in radians per metre. The longer swells use the deep-water
// dispersion relation and a weak second harmonic to sharpen the crests.
// Generate the vertex function from the same constants as hull contact.
// Spread the incoming swell across several directions with similar
// wavelengths. Interference breaks the long parallel lines of crests.
export const bands=[
 {x:.127,z:.049,height:.275,ridge:.33,sign:-1,wind:1.55,near:179,far:618},
 {x:.139,z:.012,height:.195,ridge:.21,sign:-1,wind:1.54,near:166,far:580},
 {x:.079,z:.097,height:.176,ridge:.17,sign:-1,wind:1.44,near:190,far:661},
 {x:.171,z:.062,height:.138,ridge:.10,sign:-1,wind:1.52,near:158,far:549},
 {x:.036,z:-.205,height:.14,ridge:.12,sign:1,wind:1.48,near:148,far:512},
 {x:.059,z:-.023,height:.119,ridge:.07,sign:-1,wind:1.13,near:282,far:1421}
].map(b=>{
 const k=Math.hypot(b.x,b.z)
 return {...b,k,omega:b.sign*Math.sqrt(k*earthGravity)}
})
const scalar=x=>x.toFixed(8)
export const seaVertex=bands.map(b=>`{
 vec2 wave=vec2(${scalar(b.x)},${scalar(b.z)});
 float x=dot(spot,wave)+tClock*${scalar(b.omega)};
 float y=sin(x);
 float h=${scalar(b.height)}*(.82+${scalar(b.wind)}*grWeather.y);
 float reach=1.-smoothstep(${scalar(b.near)},${scalar(b.far)},length(position.xz));
 float stokes=${scalar(.5*b.k)}*h;
 elevation+=h*(y+stokes*(2.*y*y-1.))*reach;
 slope+=wave*h*cos(x)*(1.+4.*stokes*y)*reach;
 vRidge+=${scalar(b.ridge)}*(.5+.5*y)*reach;
}`).join('\n')
