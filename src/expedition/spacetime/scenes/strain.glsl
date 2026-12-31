vec2 strainPolarization(vec2 displacement, float phase, float strength) {
  // The retarded wave phase advances the two transverse strain components.
  float plus = cos(phase);
  float crossMode = .65 * sin(phase);
  vec2 change = vec2(plus * displacement.x + crossMode * displacement.y,
    crossMode * displacement.x - plus * displacement.y);
  return change * strength;
}

vec3 strainStars(vec3 ray, float travel, vec2 source, vec2 eye, float t, float px) {
  vec3 light = vec3(0.);
  if (ray.z <= .048) return light;
  for (int i = 0; i < 3; i++) {
    float layer = float(i);
    float depth = 1.8 + 4.1 * layer - travel;
    float distance = depth / ray.z;
    if (distance < .16) continue;
    vec2 pointOnSheet = eye + ray.xy * distance;
    vec2 relative = pointOnSheet - source;
    float rho = length(relative);
    float wave = (rho - .60 * t) * (4.8 + .63 * layer) + .64 * layer;
    pointOnSheet += strainPolarization(relative, wave, .092 * exp(-.25 * rho));
    float spacing = .32 + .31 * layer;
    vec2 key = pointOnSheet / spacing + vec2(29.3, 73.1) * (1. + layer);
    vec2 cell = floor(key);
    float seed = hash21(cell);
    vec2 point = fract(key) - (.18 + .64 * vec2(hash21(cell + 17.), hash21(cell - 31.7)));
    float radius = length(point);
    float rare = smoothstep(.895, .998, seed);
    float width = .015 + .021 * rare;
    float aa = min(.38, distance * px / spacing);
    float coreWidth = length(vec2(width, aa));
    float core = exp(-sq(radius / coreWidth)) * width / coreWidth;
    float halo = rare * exp(-radius / .095) * .31;
    vec2 spikePoint = rot(.23) * point;
    float spikes = exp(-18. * radius) * (exp(-abs(spikePoint.x) / (.008 + .25 * aa))
      + .77 * exp(-abs(spikePoint.y) / (.009 + .25 * aa)));
    vec3 hue = mix(vec3(.32, .50, .98), vec3(.99, .62, .60), hash21(cell + 22.1));
    float alpha = smoothstep(.19, .74, distance) * smoothstep(.51, .92, seed);
    light += hue * alpha * (core * (.30 + .94 * rare) + halo + rare * .45 * spikes);
  }
  return light;
}

vec3 strainStar(vec3 ray, vec3 point, float radius, vec3 tint, float t, float px) {
  float distance = dot(point, ray);
  if (distance <= 0.) return vec3(0.);
  vec3 perpendicular = distance * ray - point;
  float impact = length(perpendicular);
  float rr = impact / radius;
  float worldPx = px * distance * .7;
  float visible = 1. - smoothstep(radius - worldPx, radius + worldPx, impact);
  float glow = exp(-rr / 1.44);
  vec3 rgb = tint * glow * .37 + tint * exp(-rr / 5.3) * .059;
  vec3 local = perpendicular / radius;
  float curve = .17 * sin(t * .7);
  float az = atan(local.y + .000001, local.x);
  float tendrils = noise3(vec3(cos(az) * 5.3, sin(az) * 5.3, .11 * t));
  float corona = exp(-max(0., rr - 1.) / max(.09, .47 * tendrils));
  rgb += tint * corona * (.26 + .31 * tendrils) * glow;
  if (visible > .001) {
    vec3 normal = local - ray * sqrt(max(0., 1. - sq(rr)));
    normal.xz = rot(.41 * t) * normal.xz;
    float plasma = fbm3(normal * 4.9 + vec3(2., 4., 1.));
    float granules = noise3(normal * 24. + 4. * plasma);
    float fault = smoothstep(.015, .18, abs(plasma - .52));
    float illumination = .72 + .28 * sat(-dot(normal, ray));
    vec3 hot = mix(tint * .72, vec3(1.67, 1.57, 1.61), smoothstep(.28, .81, .59 * granules + .55 * fault));
    rgb += hot * visible * illumination * (.77 + .24 * sin(10. * plasma + curve));
  }
  return rgb;
}

vec3 journey(vec3 rd, vec2 p, float t, float u, float px) {
  float approach = exp(-sq((u - .53) / .315));
  float travel = 4.85 * approach;
  vec3 center = vec3(.24 * sin(2.7 * u - 1.3), .31 + .15 * approach, 8.53 - travel);
  vec2 source = center.xy;
  vec2 eye = helm.xy * (1.9 * helm.w);
  center.xy -= eye;
  float distance = dot(center, rd);
  vec3 nearest = rd * distance - center;
  float impact = length(nearest);
  float face = smoothstep(-.4, .45, distance);
  float az = atan(nearest.y + .00001, nearest.x);
  float tighten = smoothstep(.18, .70, u);
  float emissionTime = t - impact / .495;
  float chirp = clamp(emissionTime - 3., 0., 11.);
  float cycles = .345 * emissionTime + .018 * chirp * chirp + .396 * max(0., emissionTime - 14.);
  float phase = .64 * cos(2. * az - .16 * t) - TAU * cycles;
  float strength = face * exp(-impact * .38) * .082;
  vec2 pulled = strainPolarization(nearest.xy, phase, strength);
  vec3 bent = normalize(rd + vec3(pulled, 0.) / max(1.2, abs(distance)));
  vec3 rgb = .82 * cosmos(bent) + strainStars(rd, travel, source, eye, t, px);

  float quadrant = .5 + .5 * cos(4. * az - .29 * t + .74 * impact);
  float veil = noise3(nearest * 1.5 + vec3(2.5, 1.4, .1 * t));
  float clouds = fbm3(nearest * .63 + vec3(3.21, 1.31, .04 * t));
  float fan = sqrt(sat(quadrant)) * (.44 + .79 * veil);
  float crest = pow(.5 + .5 * cos(phase + .16 * veil), 14.);
  float shock = sq(.5 + .5 * cos(phase - .68));
  float counter = pow(.5 + .5 * cos(phase - .97 - .15 * clouds), 9.);
  float envelope = face * smoothstep(.20, .58, impact) * exp(-.44 * impact);
  vec3 cobalt = vec3(.19, .32, .91);
  vec3 frost = vec3(.24, .69, 1.12);
  vec3 orchid = vec3(.76, .25, .75);
  vec3 hue = mix(orchid, frost, smoothstep(.25, .78, .67 * quadrant + .44 * clouds));
  rgb += envelope * (hue * crest * fan * .98 + cobalt * shock * clouds * .50 + hue * counter * .24);
  rgb += vec3(.14, .09, .33) * face * exp(-impact * .49) * sq(clouds) * .80;

  vec3 orbitU = vec3(.951, .309, 0.);
  vec3 orbitV = vec3(-.188, .578, .794);
  float angle = 1.62 + 14.8 * u + 18.5 * pow(u, 3.);
  vec3 binary = cos(angle) * orbitU + sin(angle) * orbitV;
  float separation = (1.34 - .51 * tighten) * (1. - smoothstep(.58, .696, u));
  float pair = 1. - smoothstep(.666, .697, u);
  rgb += pair * strainStar(rd, center + separation * binary, .202,
    vec3(.49, .88, 1.48), t, px);
  rgb += pair * strainStar(rd, center - separation * .86 * binary, .252,
    vec3(1.24, .49, .74), t + 5.7, px);

  vec3 plane = normalize(cross(orbitU, orbitV));
  float inclination = dot(rd, plane);
  if (abs(inclination) > .032 && distance > 0.) {
    float depth = dot(center, plane) / inclination;
    vec3 debris = rd * depth - center;
    float r = length(debris);
    float theta = atan(dot(debris, orbitV) + .00001, dot(debris, orbitU));
    float braidRadius = 1.47 * separation + .23 + .20 * sin(2. * (theta - angle));
    float arc = exp(-sq((r - braidRadius) / (.035 + .075 * r + px * distance)));
    float clump = pow(.5 + .5 * cos(2. * (theta - angle) + .96 * r), 2.);
    rgb += vec3(.82, .29, .66) * pair * arc * clump * step(0., depth) * (.17 + .65 * noise3(debris * 9.));
  }

  float merged = smoothstep(.676, .710, u);
  float flare = exp(-sq((u - .694) / .029));
  rgb += merged * strainStar(rd, center, .214 + .11 * flare, vec3(.78, .45, 1.21), t, px)
    * (.66 + .53 * flare);
  rgb += vec3(.83, .51, 1.04) * flare * face * exp(-2.2 * impact) * .47;
  float shellRadius = max(.01, (u - .675) * 15.);
  float ring = exp(-abs(impact - shellRadius) / (.065 + .021 * shellRadius));
  rgb += vec3(.48, .71, 1.15) * merged * face * ring * exp(-.51 * shellRadius) * (.33 + .36 * quadrant);
  return rgb;
}
