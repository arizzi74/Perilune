// The ball's circular geodesics meet its spherical boundary orthogonally.
// The boundary carries the same octahedral subdivision that generates the routes inside.
vec3 boundaryOrder(vec3 q) {
  vec3 a = abs(q);
  float first = max(a.x, max(a.y, a.z));
  float third = min(a.x, min(a.y, a.z));
  return vec3(first, a.x + a.y + a.z - first - third, third);
}

float boundaryChartLine(vec3 tri, float repeats, float width) {
  vec3 wave = abs(fract(tri * repeats + .5) - .5);
  float rim = min(wave.x, min(wave.y, wave.z));
  return 1. - smoothstep(width, width * 2.8 + .001, rim);
}

vec3 boundaryWall(vec3 surface, float px, float u) {
  vec3 a = abs(surface);
  vec3 tri = a / max(.001, a.x + a.y + a.z);
  float seam = min(tri.x, min(tri.y, tri.z));
  float sector = hash31(floor(tri * 3.) + sign(surface));
  float fine = fbm3(surface * 24. + vec3(1.7, 1.1, 8.6));
  float light = .39 + .55 * sat(dot(surface, vec3(-.44, .60, .51)) + .29);
  float cloud = fbm3(surface * 2.8 + vec3(8.7, 2.7, .3));
  float mainSeam = exp(-84. * seam);
  float first = boundaryChartLine(tri, 2., .016 + 1.2 * px);
  float second = boundaryChartLine(tri, 4., .011 + 2.7 * px);
  float third = boundaryChartLine(tri, 12., .017 + 5.2 * px) * (1. - smoothstep(.0018, .009, px));
  vec3 chart = fract(tri * 12.);
  float seed = hash31(floor(tri * 12. + .03) + sign(surface) * 9.);
  float data = smoothstep(.28, .34, chart.x) * (1. - smoothstep(.60, .67, chart.x));
  data *= smoothstep(.90, .985, seed) * (1. - smoothstep(.041, .095 + 17. * px, chart.y));
  float ripple = pow(.5 + .5 * sin(sector * 1.92 + 13. * (tri.z - tri.x) - u * 11.), 7.);
  vec3 blue = mix(vec3(.026, .035, .109), vec3(.12, .34, .68), cloud);
  vec3 aqua = vec3(.20, .52, .94);
  vec3 gold = vec3(.96, .54, .16);
  vec3 color = blue * (.51 + .37 * sector + .24 * fine) * light;
  color += vec3(.045, .15, .29) * (first + .44 * second + .29 * third) * (.43 + .57 * fine);
  color += aqua * (.11 * mainSeam + .15 * second * ripple + .73 * data) * light;
  color += gold * (.17 * first * ripple + .20 * mainSeam * cloud) * light;
  float nodes = pow(max(tri.x, max(tri.y, tri.z)), 23.);
  float smaller = pow(sat(1. - 2.6 * length(boundaryOrder(tri) - vec3(.5, .5, 0.))), 9.);
  color += vec3(.53, .78, 1.) * (nodes * .8 + .31 * smaller) * (.46 + .54 * fine);
  return color;
}

// A geodesic plane in the ball is a spherical cap orthogonal to the bounding sphere.
// Each cap reveals another image of the subdivided data on the enclosing surface.
vec3 boundaryCap(vec3 ro, vec3 ray, vec3 axis, float span, float px, float u, float hue, out float opacity) {
  vec3 center = axis * span;
  vec3 relative = ro - center;
  float ahead = dot(ray, relative);
  float disc = sq(ahead) - dot(relative, relative) + span * span - 1.;
  opacity = 0.;
  if (disc <= 0.) return vec3(0.);
  float root = sqrt(disc);
  float distanceAlongRay = -ahead - root;
  if (distanceAlongRay < .008) distanceAlongRay = -ahead + root;
  vec3 q = ro + distanceAlongRay * ray;
  float ball = length(q);
  if (ball > 1. || distanceAlongRay < .008) return vec3(0.);
  vec3 outward = normalize(q - center);
  vec3 tangent = normalize(cross(axis, abs(axis.y) < .96 ? vec3(0., 1., 0.) : vec3(1., 0., 0.)));
  vec3 across = cross(tangent, axis);
  vec2 chart = vec2(dot(q, tangent), dot(q, across)) / (.64 - .30 * dot(axis, outward));
  float radius = length(chart);
  vec3 tri = vec3(chart.x, dot(chart, vec2(.5, .8660254)), dot(chart, vec2(-.5, .8660254)));
  float pixel = min(.029, px * distanceAlongRay / max(.18, abs(dot(ray, outward))));
  float coarse = boundaryChartLine(tri, 2.45, .010 + 1.2 * pixel);
  float etching = boundaryChartLine(tri, 2.45, .0031 + .68 * pixel);
  float fine = boundaryChartLine(tri, 7.35, .009 + 2.4 * pixel);
  float silver = boundaryChartLine(tri, 14.7, .011 + 2.6 * pixel) * (1. - smoothstep(.01, .029, pixel));
  vec3 repeated = abs(fract(tri * 2.45 + .5) - .5);
  float junctions = exp(-12. * length(repeated));
  float ringing = .5 + .5 * sin(radius * 40. - 2.7 * tri.y);
  float halo = exp(-9. * abs(radius - .51));
  float finePulse = pow(.5 + .5 * cos(15. * ball + 11. * u + 2.8 * tri.x), 8.);
  float screenPulse = pow(.5 + .5 * sin(ball * 22. + 11. * u + hue * 2.), 12.);
  float angle = atan(chart.y, chart.x + (abs(chart.x) < 1e-6 ? 1e-6 : 0.));
  float conduit = abs(radius - .42 - .042 * cos(6. * angle));
  float web = 1. - smoothstep(.003 + pixel * .8, .009 + 1.45 * pixel, conduit);
  web *= .30 + .70 * sq(.5 + .5 * cos(12. * angle + 4. * u));
  float boundaryGlow = pow(ball, 13.);
  float area = smoothstep(.014, .22, distanceAlongRay) * smoothstep(.029, .21, abs(dot(ray, outward)));
  float cloud = fbm3(4.5 * q + vec3(2.2, 7.6, .9));
  vec3 projected = boundaryWall(normalize(q + vec3(1e-5)), px, u);
  vec3 cyan = vec3(.115, .65, .95);
  vec3 amber = vec3(.99, .53, .125);
  vec3 violet = vec3(.44, .32, .94);
  vec3 dye = mix(cyan, amber, hue);
  vec3 color = .21 * projected * (.5 + .56 * finePulse);
  color += mix(violet, dye, cloud) * (.24 * coarse + .11 * fine + .036 * silver + .069 * halo * ringing);
  color += dye * (.35 * junctions + .73 * screenPulse * (.17 * fine + .43 * coarse));
  color += mix(vec3(.30, .67, 1.), vec3(1., .77, .35), hue) * etching * (.31 + .48 * screenPulse);
  color += mix(violet, amber, .58 + .28 * hue) * web * (.27 + .48 * finePulse);
  color += cyan * boundaryGlow * (.12 + .22 * coarse + .23 * finePulse);
  color += .21 * amber * coarse * finePulse;
  opacity = area * (.126 + .06 * coarse);
  return area * color * (.64 + .36 * cloud);
}

vec3 journey(vec3 rd, vec2 p, float t, float u, float px) {
  vec3 ro = vec3(-.14 + .30 * sin(u * 4.5), -.12 + .25 * sin(u * 4.), -.63 + 1.29 * u);
  mat2 bank = rot(-.16 + .40 * sin(u * 2.9));
  mat2 yaw = rot(.21 + .29 * sin(u * 3.7 - .3));
  mat2 pitch = rot(-.14 + .17 * sin(u * 4.1 + .26));
  rd.xy = bank * rd.xy;
  rd.xz = yaw * rd.xz;
  rd.yz = pitch * rd.yz;
  if (helm.w > .5) {
    vec3 lateral = vec3(.65 * helm.xy, 0.);
    lateral.xy = bank * lateral.xy;
    lateral.xz = yaw * lateral.xz;
    lateral.yz = pitch * lateral.yz;
    // Keep the eye on the interior side of the projected boundary.
    float projection = dot(ro, lateral);
    float displacement = dot(lateral, lateral);
    float clearance = sq(.94) - dot(ro, ro);
    float limit = (sqrt(sq(projection) + displacement * clearance) - projection) / max(1e-6, displacement);
    ro += min(1., limit) * lateral;
  }
  float along = dot(ro, rd);
  float edge = -along + sqrt(max(.0, along * along + 1. - dot(ro, ro)));
  vec3 shell = normalize(ro + edge * rd);
  vec3 backdrop = boundaryWall(shell, px, u) * 1.1 + .16 * cosmos(rd);
  vec3 shellLight = vec3(0.);
  float attenuation = 0.;
  for (int i = 0; i < 8; ++i) {
    float j = float(i);
    vec3 axis = .577350269 * (2. * mod(floor(j / vec3(1., 2., 4.)), 2.) - 1.);
    float opacity;
    shellLight += boundaryCap(ro, rd, axis, 1.44, px, u, .15 + .72 * mod(j, 2.), opacity);
    attenuation += opacity;
  }
  for (int i = 0; i < 6; ++i) {
    float j = float(i / 2);
    vec3 axis = (2. * mod(float(i), 2.) - 1.) * (1. - step(vec3(.5), abs(j - vec3(0., 1., 2.))));
    float opacity;
    shellLight += boundaryCap(ro, rd, axis, 1.20, px, u, .32, opacity);
    attenuation += opacity;
  }
  return backdrop * exp(-attenuation) + shellLight / (1. + attenuation * .42);
}
