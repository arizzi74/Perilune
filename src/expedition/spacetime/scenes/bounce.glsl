vec3 bounceFrame(vec3 point) {
  point.xy = rot(-0.49) * point.xy;
  return point * vec3(0.90, 1.16, 0.96);
}

vec3 bounceWorld(vec3 point) {
  point /= vec3(0.90, 1.16, 0.96);
  point.xy = rot(0.49) * point.xy;
  return point;
}

// The luminous threads follow curved trajectories through the contracting gas.
vec3 bounceFilaments(vec3 rd, vec3 center, float size, float wind, float heat,
  float newborn, float front, float lengthInside, float transmittance, float t, float px) {
  vec3 col = vec3(0.0);
  int strands = detail < 0.5 ? 21 : (detail < 1.5 ? 34 : 43);
  for (int index = 0; index < 43; ++index) {
    if (index >= strands) break;
    float i = float(index);
    float seed = hash21(vec2(17.3 * i + 2.71, 2.94));
    float orbit = 0.35 + i * 2.39996 + wind * 0.54;
    float h = (i + 0.49) / float(strands) * 2.0 - 1.0;
    float radial = sqrt(max(0.0, 1.0 - h * h));
    vec3 n = vec3(radial * cos(orbit), radial * sin(orbit), h);
    vec3 side = vec3(-sin(orbit), cos(orbit), 0.0);
    vec3 crosswise = cross(n, side);
    float edge = 0.60 + 0.35 * seed;
    vec3 nearPoint = size * bounceWorld((0.08 + 0.48 * sq(seed)) * n + 0.11 * side);
    vec3 farPoint = size * bounceWorld(edge * n + 0.21 * cos(i * 6.3) * side);
    vec3 first = center + nearPoint;
    vec3 line = farPoint - nearPoint;
    vec3 bow = size * bounceWorld((0.74 - 1.15 * seed) * (side + 0.34 * crosswise) +
      (0.32 * sin(i * 7.7) + wind * 0.13) * crosswise);
    vec3 projectedFirst = first - rd * dot(rd, first);
    vec3 projectedLine = line - rd * dot(rd, line);
    vec3 projectedBow = bow - rd * dot(rd, bow);
    float s = sat(-dot(projectedFirst, projectedLine) / max(0.0004, dot(projectedLine, projectedLine)));
    if (length(projectedFirst + s * projectedLine) > size * 0.081 + 0.26 * length(bow)) continue;

    for (int refinement = 0; refinement < 2; ++refinement) {
      vec3 gap = projectedFirst + s * (projectedLine + (1.0 - s) * projectedBow);
      vec3 tangent = projectedLine + (1.0 - 2.0 * s) * projectedBow;
      float shift = dot(gap, tangent) / max(0.0006, dot(tangent, tangent) - 2.0 * dot(gap, projectedBow));
      s = sat(s - clamp(shift, -0.31, 0.31));
    }

    vec3 where = first + s * (line + (1.0 - s) * bow);
    float depth = dot(where, rd);
    if (depth < 0.038) continue;
    vec3 gap = where - rd * depth;
    float d = length(gap);
    float aa = max(0.002, px * depth * 0.50);
    float fray = noise3(where / size * 16.0 + vec3(0.14 * t, 3.2, seed * 12.0));
    float sharp = exp(-1.3 * sq(d / max(aa, size * (0.0014 + 0.0039 * fray))));
    float corona = exp(-1.55 * sq(d / (size * (0.011 + 0.010 * fray))));
    float variance = noise3(vec3(s * 14.3, seed * 21.0, -t * 0.16));
    float knots = smoothstep(0.43, 0.85, variance);
    float gate = smoothstep(0.018, 0.25, s) * (1.0 - smoothstep(0.69, 1.0, s));

    float anchor = 0.26 + 0.59 * seed;
    vec3 knotPosition = first + anchor * (line + (1.0 - anchor) * bow);
    float knotDepth = dot(knotPosition, rd);
    vec3 knotGap = knotPosition - rd * knotDepth;
    float point = exp(-1.8 * sq(length(knotGap) / max(aa * 1.19, size * 0.0040)));
    float diffraction = exp(-1.9 * sq(length(knotGap * vec3(0.21, 1.0, 1.0)) / max(aa, size * 0.0028)));
    float knotLight = (0.34 * point + 0.10 * diffraction) * smoothstep(0.038, 0.20, knotDepth);
    float depthFade = mix(1.0, transmittance, sat((depth - front) / max(0.01, lengthInside)));
    vec3 hot = mix(vec3(0.83, 0.29, 0.36), vec3(1.0, 0.67, 0.25), heat * (0.42 + 0.58 * seed));
    vec3 cold = mix(vec3(0.22, 0.64, 0.89), vec3(0.62, 1.0, 0.88), seed);
    vec3 glow = mix(hot, cold, newborn);
    col += glow * (gate * ((0.04 + 0.10 * knots) * corona + (0.11 + 0.44 * knots) * sharp) +
      knotLight * (0.52 + 0.66 * heat)) * depthFade * smoothstep(0.038, 0.38, depth);
  }
  return col;
}

vec3 bounceStars(vec3 rd, vec3 origin, float size, float newborn, float t, float px) {
  vec3 col = vec3(0.0);
  for (int star = 0; star < 32; ++star) {
    float i = float(star);
    float seed = hash21(vec2(48.2, i + 0.43));
    float height = (i + 0.50) / 16.0 - 1.0;
    float angle = 2.39996 * i + 0.04 * t;
    vec3 outward = vec3(cos(angle) * sqrt(1.0 - height * height), height, sin(angle) * sqrt(1.0 - height * height));
    vec3 position = origin + outward * size * (0.18 + 0.65 * seed);
    float depth = dot(rd, position);
    if (depth < 0.08) continue;
    vec3 gap = rd * depth - position;
    float d = length(gap);
    float spread = max(0.007, px * depth * 0.52);
    float light = exp(-1.75 * sq(d / spread));
    float corona = exp(-2.2 * sq(d / (0.039 + 0.039 * seed)));
    float streak = exp(-2.3 * sq(length(gap * vec3(0.18, 1.6, 1.0)) / (spread * 0.78)));
    vec3 tint = mix(vec3(0.39, 0.80, 1.0), vec3(1.0, 0.76, 0.39), seed);
    col += tint * (light * (0.59 + 0.92 * seed) + 0.29 * corona + 0.19 * streak)
      * smoothstep(0.08, 0.52, depth);
  }
  return col * newborn;
}

vec3 journey(vec3 rd, vec2 p, float t, float u, float px) {
  float compression = 1.0 - smoothstep(0.03, 0.52, u);
  float expansion = smoothstep(0.52, 1.0, u);
  float heat = exp(-sq((u - 0.515) / 0.102));
  float newborn = smoothstep(0.56, 0.89, u);
  float size = 3.32 + 5.38 * compression + 7.77 * expansion;
  vec3 source = vec3(0.13, 0.32, 6.05);
  vec3 eye = vec3(0.62 * cos(4.0 * u + 0.4) - 0.16, -0.27 + 0.31 * sin(3.9 * u), -8.7 + 16.9 * u);
  if (helm.w > 0.5) eye.xy += helm.xy * vec2(1.0, 0.78) * (3.82 + 0.20 * size);
  vec3 center = source - eye;
  vec3 from = bounceFrame(-center) / size;
  vec3 ray = bounceFrame(rd) / size;
  float rayLength2 = dot(ray, ray);
  float along = dot(from, ray);
  float discriminant = along * along - rayLength2 * (dot(from, from) - 1.0);
  vec3 distant = cosmos(rd);
  vec3 col = distant * mix(vec3(0.75, 0.59, 0.82), vec3(0.66, 0.92, 0.96), newborn);
  col += 0.14 * newborn * farSky(rd);
  if (discriminant <= 0.0) return col;

  float entry = max(0.034, (-along - sqrt(discriminant)) / rayLength2);
  float exitDistance = (-along + sqrt(discriminant)) / rayLength2;
  if (exitDistance <= entry) return col;

  float lengthInside = exitDistance - entry;
  float samples = detail < 0.5 ? 27.0 : (detail < 1.5 ? 43.0 : 61.0);
  float stride = lengthInside / samples;
  float opticalStride = stride / size;
  float transmittance = 1.0;
  vec3 light = vec3(0.0);
  float pulseRadius = 0.18 + 0.93 * smoothstep(0.48, 0.78, u);
  float wave = smoothstep(0.44, 0.53, u) * (1.0 - smoothstep(0.66, 0.82, u));
  float wind = (u - 0.52) * 2.2;
  vec3 gasColor = mix(vec3(0.47, 0.15, 0.55), vec3(0.059, 0.44, 0.66), newborn);
  vec3 coolThread = mix(vec3(0.58, 0.18, 0.66), vec3(0.23, 0.90, 0.98), newborn);
  for (int layer = 0; layer < 61; ++layer) {
    if (float(layer) >= samples || transmittance < 0.012) break;
    float depth = entry + (float(layer) + 0.50) * stride;
    vec3 q = from + ray * depth;
    float radius = length(q);
    vec3 radial = q / max(0.12, radius);
    float roll = 0.52 * radius + wind + 0.16 * sin(radius * 10.0 - 5.5 * wind);
    radial.xy = rot(roll) * radial.xy;
    float weather = noise3(q * 6.1 + vec3(3.8, -wind * 0.41, 5.1));
    float grainField = noise3(q * 14.9 - wind * vec3(1.3, 0.7, 0.62));
    vec3 warped = radial + (weather - 0.5) * vec3(0.43, -0.57, 0.32);
    float crease = sin(6.6 * warped.x + 3.1 * warped.z + sin(5.1 * warped.y - 2.9 * radius))
      + 0.59 * sin(8.7 * warped.y + 2.7 * warped.z - 1.3 * wind);
    float crossweave = sin(6.8 * warped.z - 2.8 * warped.y + sin(5.4 * warped.x + 3.4 * radius))
      + 0.54 * sin(8.1 * warped.x + 5.9 * warped.y + 3.8 * radius + wind);
    float ridge = exp(-5.4 * (sq(crease) + sq(crossweave)));
    float curls = exp(-3.7 * sq(crease)) * (0.20 + 0.80 * grainField);
    float web = ridge * (0.27 + 0.73 * grainField);
    float cloud = smoothstep(0.32, 0.82, weather * 0.74 + grainField * 0.48);
    float envelope = (1.0 - smoothstep(0.55, 1.0, radius)) * smoothstep(0.035, 0.17, radius);
    float pressureFront = exp(-sq((radius - pulseRadius + (weather - 0.5) * 0.083) / 0.052));
    float frontGlow = pressureFront * wave * (0.09 + 0.64 * ridge + 0.28 * cloud);
    float inner = exp(-radius * (4.8 + 1.7 * heat));
    float embers = cloud * web * smoothstep(0.35, 0.80, grainField);
    vec3 filament = mix(coolThread, vec3(1.0, 0.32, 0.086), sat(0.30 * (1.0 - newborn) + 0.68 * heat + 0.21 * inner));
    vec3 radiant = gasColor * (0.40 * cloud + 0.24 * curls) * envelope;
    radiant += filament * (3.23 * web + 2.7 * embers) * envelope;
    radiant += vec3(1.0, 0.49, 0.14) * frontGlow * 2.17;
    radiant += vec3(1.0, 0.47, 0.16) * inner * (0.24 + 1.67 * heat) * (0.42 + 0.58 * weather);
    float density = 0.83 * cloud * envelope + 0.55 * curls * envelope + 0.24 * frontGlow;
    light += transmittance * radiant * opticalStride;
    transmittance *= exp(-density * opticalStride);
  }

  float nearest = dot(center, rd);
  float gap = length(center - rd * nearest);
  float heart = (0.08 + 0.14 * heat) * size;
  float heartGlow = exp(-1.45 * sq(gap / heart)) * smoothstep(0.035, 0.73, nearest);
  vec3 core = mix(vec3(0.93, 0.37, 0.14), vec3(1.0, 0.87, 0.59), heat);
  col = col * transmittance + light + core * heartGlow * (0.22 + 0.75 * heat) * transmittance;
  col += bounceFilaments(rd, center, size, wind, heat, newborn, entry, lengthInside, transmittance, t, px);
  if (newborn > 0.0) col += bounceStars(rd, center, size, newborn, t, px) * transmittance;
  return col;
}
