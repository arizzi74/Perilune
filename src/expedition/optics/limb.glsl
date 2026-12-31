// Exponential Earth refractivity. First-order integration along a grazing
// straight ray. Heights and the projected path are in equatorial Earth radii.
// Finite observer distance is included so the bend at a surface horizon
// approaches half the bend through both halves of a full occultation.
float bendAir(float r,float along){
 const float invH=6378.137/7.8;
 float closest=sqrt(max(0.,r*r-along*along));
 const float unit=.0098902;
 float q=abs(along)*20.2202;
 if(along>=0.){
  // Scaled complementary error function on the receding half of the ray.
  return unit*exp(-max(0.,r-1.)*invH)/(1.+q*(1.12838+.64*q/(1.+q)))
   *sqrt(max(0.,1.-along*along/(r*r)));
 }
 if(closest>1.015)return 0.;
 // On long sightlines the incoming half is fully saturated. Avoid
 // overflowing an adapter's intermediate exponentials inside tanh.
 float incoming=tanh(min(10.,q*(1.12838+.086*q*q)));
 return unit*(1.+incoming)*exp(-max(0.,closest-1.)*invH);
}
