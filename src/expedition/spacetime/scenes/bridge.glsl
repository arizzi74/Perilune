float bridgeArc(float b, float end, float begin, bool turns) {
  // For a transmitted ray, l = tan(phi) removes the infinite end of
  // the Ellis throat integral. A reflected ray uses l = sqrt(b²-1)/cos(phi).
  float mid = .5 * (begin + end);
  float span = .5 * (end - begin);
  float sum = 0.;
  for (int i = 0; i < 7; i++) {
    float x = 0.;
    float w = .41795918;
    if (i == 1 || i == 2) { x = .40584515; w = .38183005; }
    if (i == 3 || i == 4) { x = .74153119; w = .27970539; }
    if (i == 5 || i == 6) { x = .94910791; w = .12948497; }
    if (i == 2 || i == 4 || i == 6) x = -x;
    float c2 = sq(cos(mid + span * x));
    float term = turns ? c2 + b * b - 1. : 1. - b * b * c2;
    sum += w * inversesqrt(max(.0026, term));
  }
  return span * b * sum;
}

vec3 bridgeFarWorld(vec3 ray, vec2 eye, float t, float aa) {
  vec3 center = vec3(vec2(.30, .21) - eye, 1.24);
  vec3 ringNormal = normalize(vec3(-.19, .88, .37));
  vec3 sun = normalize(vec3(-.71, .66, -.28));
  float worldRadius = .427;
  float along = dot(center, ray);
  float impact = length(cross(center, ray));
  float land = (1. - smoothstep(worldRadius - aa, worldRadius + aa, impact)) * step(0., along);
  float rim = exp(-abs(impact - worldRadius) / .019) * step(0., along);
  vec3 blue = vec3(.096, .44, .75);
  vec3 sky = farSky(ray);
  float veil = noise3(ray * 3.2 + vec3(3.2, 1., 0.));
  sky += vec3(.06, .13, .20) * sq(veil) * exp(-2.2 * abs(ray.y - .26 * ray.x + .21));
  float atmosphere = .08 + .50 * sat(dot(ray * along - center, sun) * 3.);
  sky += blue * rim * atmosphere;
  sky += vec3(.18, .38, .56) * sq(rim) * atmosphere;
  if (land > .001) {
    vec3 n = (ray * (along - sqrt(max(0., worldRadius * worldRadius - impact * impact))) - center) / worldRadius;
    vec3 bend = n;
    bend.xz = rot(.018 * t) * bend.xz;
    vec2 vortex = vec2((bend.x + .21) * 1.22, (bend.y + .21) * 2.67);
    float spin = exp(-dot(vortex, vortex) * 8.1) * smoothstep(.08, .68, -bend.z);
    vortex = rot(2.4 * spin) * vortex;
    bend.y = mix(bend.y, vortex.y / 2.67 - .21, spin);
    float weather = fbm3(bend * vec3(6., 15., 6.) + vec3(1., 3., 0.));
    float jet = .5 + .5 * sin(24. * bend.y + 4.7 * weather + .48 * sin(57. * bend.y));
    float streams = fbm3(bend * vec3(17., 73., 17.) + 2.5 * weather + vec3(3.1, 0., 1.));
    float lace = noise3(bend * vec3(57., 168., 59.) + 2.7 * streams);
    float clouds = smoothstep(.24, .81, .23 * weather + .36 * jet + .38 * streams + .16 * lace);
    float cloudColor = .34 + .66 * smoothstep(-.67, .38, bend.y + .27 * sin(bend.y * 17.));
    vec3 ice = mix(vec3(.62, .62, .60), vec3(.68, .87, .94), cloudColor);
    vec3 surface = mix(vec3(.083, .18, .25) + vec3(.056, .076, .067) * streams, ice, clouds);
    float lit = smoothstep(-.18, .80, dot(n, sun));
    float limb = pow(1. - sat(-dot(ray, n)), 3.2);
    float ringShadowRadius = length(worldRadius * (n - sun * dot(n, ringNormal) / dot(sun, ringNormal)));
    float ringShadow = step(dot(n, ringNormal), 0.) * smoothstep(.525, .546, ringShadowRadius)
      * (1. - smoothstep(.78, .85, ringShadowRadius));
    ringShadow *= .74 + .26 * cos(95. * ringShadowRadius);
    vec3 pigment = surface * (.105 + 1.23 * lit * (1. - .51 * ringShadow))
      + limb * blue * (.34 + .53 * lit);
    sky = mix(sky, pigment, land);
  }

  float tilt = dot(ray, ringNormal);
  if (abs(tilt) > .015) {
    float d = dot(center, ringNormal) / tilt;
    vec3 hit = ray * d - center;
    float radius = length(hit);
    float band = smoothstep(.52, .55, radius) * (1. - smoothstep(.78, .85, radius));
    float foremost = 1. - land * step(along, d);
    float grit = noise3(hit * 53. + vec3(0., .18 * t, 3.1));
    float braids = .65 + .13 * cos(294. * radius + .6 * grit) + .22 * cos(83. * radius + .2);
    float lane = smoothstep(.005, .020, abs(radius - .684)) * (.70 + .30 * grit);
    if (d > 0.) {
      vec3 ring = mix(vec3(.19, .50, .69), vec3(1.15, .95, .72), sat(dot(hit, sun) + .28));
      sky += ring * band * lane * braids * foremost * (.62 + .38 * abs(tilt));
    }
  }
  return sky;
}

vec3 journey(vec3 rd, vec2 p, float t, float u, float px) {
  float proper = 4.8 * pow(1. - u, 1.4) - 5.0 * pow(u, 2.45);
  vec3 forward = normalize(vec3(.13 * cos(2.4 * u), .075 + .04 * sin(PI * u), 1.));
  float metricRadius = sqrt(1. + proper * proper);
  vec2 lateral = helm.xy * (1.35 * helm.w);
  if (dot(lateral, lateral) > 0.) {
    // At fixed proper distance, a lateral move changes the angular
    // position on the throat's sphere of constant areal radius.
    forward = normalize(forward - vec3(lateral / metricRadius, 0.));
  }
  float axial = dot(rd, forward);
  float side = axial < 0. ? -1. : 1.;
  vec3 pole = side * forward;
  vec3 crossRay = rd - pole * abs(axial);
  float sine = length(crossRay);
  vec3 radial = crossRay / max(sine, .00001);
  float b = metricRadius * sine;
  float l = proper * side;
  float aa = max(.0018, px * metricRadius * .57);

  bool reflectSide = l > 0. && b > 1.;
  float sweep;
  if (reflectSide) {
    float root = sqrt(max(0., b * b - 1.));
    float limit = acos(clamp(root / max(.0001, l), 0., 1.));
    sweep = PI - bridgeArc(b, .5 * PI, -limit, true);
  } else {
    sweep = bridgeArc(b, atan(l), -.5 * PI, false);
  }
  vec3 exitRay = normalize(pole * cos(sweep) + radial * sin(sweep) + .00001 * rd);
  bool arrival = (side > 0.) != reflectSide;
  vec2 arrivalEye = lateral * (.35 * smoothstep(.0, 1.5, -proper));
  vec3 rgb = arrival ? bridgeFarWorld(exitRay, arrivalEye, t, aa) : homeSky(exitRay);
  float rimOffset = b - 1.;
  float halo = exp(-abs(rimOffset) / .158);
  if (halo > .012) {
    vec3 enamel = radial;
    enamel.xy = rot(.22 * rimOffset + .12 * rimOffset * sin(.39 * t + 5.2 * radial.y)) * enamel.xy;
    vec3 texturePoint = enamel * (2. + .44 * rimOffset) + vec3(.15 * proper, .09 * t, 3. + .74 * rimOffset);
    float clouds = fbm3(texturePoint * 3.6);
    float filigree = noise3(texturePoint * 19. + vec3(clouds * 4., 0., 0.));
    float angle = atan(radial.y + .00001, radial.x);
    float fine = noise3(texturePoint * 32.);
    float rip = .016 * sin(13. * angle + .31 * t) + .009 * sin(28. * angle - .17 * t);
    float pearl = exp(-abs(rimOffset - rip) / max(.012, aa));
    float trace = exp(-abs(rimOffset + .057 + .02 * sin(9. * angle + .25 * t)) / max(.010, aa));
    float trace2 = exp(-abs(rimOffset - .104 - .03 * sin(5. * angle - .22 * t)) / max(.022, aa));
    float prism = exp(-abs(rimOffset + .165 + .10 * clouds) / .079) * sq(filigree);
    float crest = .36 + .64 * smoothstep(.20, .81, .67 * clouds + .6 * filigree);
    vec3 cobalt = vec3(.085, .27, .73);
    vec3 turquoise = vec3(.13, .76, .93);
    vec3 crystal = mix(cobalt, turquoise, smoothstep(.23, .79, clouds + .19 * sin(4. * angle)));
    float facing = .35 + .65 * smoothstep(-.23, .2, abs(proper));
    rgb *= 1. - .32 * halo * crest;
    rgb += facing * (crystal * (halo * crest * .71 + trace2 * .31 + prism * .43)
      + turquoise * trace * (.20 + .47 * fine)
      + vec3(1.03, 1.15, 1.36) * pearl * (.42 + .48 * crest));
  }

  float inner = exp(-2.9 * abs(proper));
  if (inner > .006) {
    float corrugation = fbm3(rd * 9. + vec3(0., .13 * t, 4.));
    float vein = pow(sat(1. - 2.5 * abs(corrugation - .49)), 5.);
    float wall = pow(sine, 2.4);
    rgb += vec3(.12, .47, .76) * inner * wall * (.16 + .50 * vein);
    rgb += vec3(.37, .82, .92) * inner * wall * sq(vein) * .16;
  }
  return rgb;
}
