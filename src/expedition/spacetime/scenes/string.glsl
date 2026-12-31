vec3 stringRotate(vec3 v, vec3 axis, float angle) {
  float c = cos(angle), s = sin(angle);
  return normalize(v * c + cross(axis, v) * s + axis * dot(axis, v) * (1. - c));
}

vec3 stringStellarKnots(vec2 q, float width, float nursery) {
  vec2 seed = q * 58.;
  vec2 cell = floor(seed);
  float mask = hash21(cell + 19.3);
  if (mask < .72) return vec3(0.);
  vec2 gap = fract(seed) - (.16 + .68 * vec2(hash21(cell + 1.7), hash21(cell - 13.)));
  float r = length(gap);
  float angular = max(.064, width * 29.);
  float point = exp(-sq(r / angular)) * (.064 / angular);
  float dust = exp(-r * 7.);
  vec3 color = mix(vec3(1.22, .39, .50), vec3(.71, .86, 1.37), hash21(cell + 51.));
  return color * nursery * sq(mask) * (.80 * point + .24 * dust);
}

vec3 stringGalaxy(vec3 ray, vec3 eye, float t, float u, float px) {
  float pass = exp(-sq((u - .53) / .42));
  vec3 center = vec3(.031 + .19 * sin(2.4 * u - 1.32), .21, 3.19 - .96 * pass) - eye;
  vec3 normal = normalize(vec3(.39 + .13 * u, .50, .78));
  vec3 basisA = normalize(cross(vec3(.10, 1., 0.), normal));
  vec3 basisB = cross(normal, basisA);
  float incidence = dot(normal, ray);
  float distance = dot(normal, center) / max(.035, incidence);
  vec3 peak = distance * ray - center;

  float clouds = fbm3(ray * 3.8 + vec3(12.1, 3.6, 4.7));
  float clouds2 = noise3(ray * 13.1 + vec3(10.2, 9.6, 3.5));
  float trellis = exp(-2.2 * abs(ray.y - .77 * ray.x + .26));
  vec3 rgb = .70 * cosmos(ray) + vec3(.19, .035, .15) * sq(clouds) * trellis
    + vec3(.14, .053, .098) * pow(clouds2, 3.) * trellis * .54;
  if (incidence <= .035 || length(peak) > 3.35) return rgb;

  float alpha = 1.;
  vec3 emission = vec3(0.);
  float aa = px * distance;
  vec3 rose = vec3(1.24, .24, .40);
  vec3 coral = vec3(1.16, .40, .30);
  vec3 pearl = vec3(1.68, 1.02, .76);
  vec3 azure = vec3(.34, .51, .90);
  for (int i = 0; i < 6; i++) {
    float sheet = float(i) - 2.5;
    float height = sheet * .084;
    vec3 loc = ray * (distance + height / incidence) - center;
    vec2 pointOnSheet = vec2(dot(loc, basisA), dot(loc, basisB));
    pointOnSheet = rot(.43 - .021 * t) * pointOnSheet / 1.64;
    float r = length(pointOnSheet * vec2(.93, 1.10));
    float az = atan(pointOnSheet.y + .000001, pointOnSheet.x);
    float taper = 1. - smoothstep(.83, 1.32, r);
    if (taper < .001) continue;
    vec3 q = vec3(pointOnSheet, height * 2.7);
    float fluid = fbm3(q * 7. + vec3(3.6, 1.9, 0.));
    float fold = noise3(q * 17. + vec3(7.1, 8.9, 4.1) + 2.7 * fluid);
    float intricate = noise3(q * 47. + vec3(29.1, 75.6, 15.1) + 3. * fold);
    float armPhase = 2. * az + 5.2 * log(r + .146) + 2.1 * (fluid - .5)
      + .53 * sin(3. * az - 3.9 * r);
    float arm = pow(.5 + .5 * cos(armPhase), 2.45);
    float arc = pow(.5 + .5 * cos(.74 + 3. * az + 7.4 * r + 2.5 * fold), 3.3);
    float veining = pow(.5 + .5 * cos(armPhase - .52 + 1.75 * (fold - .5)), 5.2);
    float profile = exp(-sq(sheet / mix(1.25, 2.8, r)));
    float ring = exp(-1.35 * r) * smoothstep(.050, .26, r);
    float clinker = smoothstep(.24, .77, .39 * fluid + .53 * fold + .36 * intricate);
    float nursery = arm * (.28 + 1.01 * clinker) + .25 * arc * fluid;
    float gold = exp(-10.8 * length(pointOnSheet * vec2(.81, 1.5))) * exp(-.28 * sheet * sheet);
    float core = exp(-sq(r / .056) - .31 * sheet * sheet);
    float absorption = ring * (.17 + .53 * veining + .29 * arm) * sq(fold) * (1.24 - .60 * clinker);
    float pale = smoothstep(.58, .86, .51 * fluid + .59 * intricate) * (.31 + .60 * arm);
    vec3 tint = mix(rose, coral, smoothstep(.26, .79, fluid));
    vec3 cloud = ring * (tint * nursery * (.28 + .36 * intricate) + azure * pale * .37
      + vec3(.34, .10, .25) * fluid * .16);
    vec3 luminous = cloud * profile * taper + pearl * (.33 * gold + .45 * core);
    if (i == 2 || i == 3) {
      luminous += stringStellarKnots(pointOnSheet, aa, taper * ring * nursery) * .81;
    }
    emission += luminous * alpha * .65;
    alpha *= exp(-absorption * profile);
  }

  vec2 focal = vec2(dot(peak, basisA), dot(peak, basisB));
  float nuclear = exp(-sq(length(focal * vec2(1., 1.35)) / .080));
  float aureole = exp(-length(focal) / .22);
  return rgb * alpha + emission + pearl * (.47 * aureole + .91 * nuclear);
}

vec3 journey(vec3 rd, vec2 p, float t, float u, float px) {
  vec3 axis = normalize(vec3(.48 - .13 * u, .87, .15));
  vec3 side = normalize(vec3(axis.y, -axis.x, 0.));
  float slip = mix(-.30, .30, smoothstep(.07, .90, u)) - .023;
  float proximity = exp(-sq((u - .51) / .24));
  vec3 eye = vec3(helm.xy * (.88 * helm.w), 0.);
  vec3 point = (vec3(0., 0., 1.) + slip * side) * (2.21 - 1.44 * proximity) - eye;
  vec3 plane = normalize(cross(axis, point));
  float cut = dot(rd, plane);
  float measure = max(.0012, .60 * px);
  float spread = .183 + .074 * proximity;
  float cone = spread * smoothstep(-.4, .45, dot(rd, normalize(point)));
  float stepSign = cut > 0. ? -1. : 1.;
  vec3 ray = stringRotate(rd, axis, stepSign * cone);
  vec3 rgb = stringGalaxy(ray, eye, t, u, px);
  if (abs(cut) < measure) {
    vec3 adjacent = stringRotate(rd, axis, -stepSign * cone);
    rgb = mix(stringGalaxy(adjacent, eye, t, u, px), rgb, .5 + .5 * smoothstep(0., measure, abs(cut)));
  }

  vec3 facing = rd - axis * dot(rd, axis);
  vec3 base = point - axis * dot(point, axis);
  float depth = dot(base, facing) / max(.0001, dot(facing, facing));
  float lengthwise = depth * dot(rd, axis) - dot(point, axis);
  float tensile = noise2(vec2(lengthwise * 10.1 + 4.3, .11 * t));
  float twists = .5 + .5 * sin(lengthwise * 27.1 + 3.4 * tensile - .25 * t);
  float exposure = smoothstep(.12, .43, depth) * exp(-.12 * abs(lengthwise));
  float thread = exp(-abs(cut) / measure);
  float glow = exp(-abs(cut) / (.018 + .012 * proximity));
  float glimmer = smoothstep(.64, .89, tensile) * (.64 + .36 * twists);
  vec3 white = vec3(1.34, .99, .87);
  vec3 ember = vec3(.78, .16, .37);
  rgb += exposure * (white * thread * (.63 + .83 * glimmer) + ember * glow * (.16 + .23 * tensile));
  return rgb;
}
