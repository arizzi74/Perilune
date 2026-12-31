vec2 foamAxis(float z, float pulse) {
  return vec2(0.55 * sin(z * 0.54 + pulse), 0.46 * cos(z * 0.71 - pulse));
}

float foamOpening(float z, float pulse) {
  return 0.50 + 0.13 * cos(z * 1.17 + pulse);
}

float foamRoundMax(float a, float b, float radius) {
  float arc = max(radius - abs(a - b), 0.0) / radius;
  return max(a, b) + 0.25 * radius * arc * arc;
}

// Twisted gyroid membranes share the channel with softer, torn pockets.
float foamDistance(vec3 point, float pulse) {
  vec2 axis = foamAxis(point.z, pulse);
  vec2 radial = point.xy - axis;
  vec3 q = point * vec3(1.63, 1.77, 1.58);
  q += 0.52 * sin(q.yzx * 0.62 + vec3(1.2, 0.6, 2.8) + pulse * vec3(0.7, -0.5, 0.6));
  q += 0.24 * sin(q.zxy * 1.45 - pulse * 1.6);
  float membrane = dot(sin(q), cos(q.yzx));
  float thickness = 0.19 + 0.085 * sin(q.x * 1.8 + q.y * 1.1 + q.z + pulse);
  float skin = (abs(membrane) - thickness) * 0.205;
  float pockets = (dot(sin(q * 0.57 - 0.7), cos(q.zxy * 0.83 + pulse * 0.7)) - 0.98) * 0.23;
  float passage = (foamOpening(point.z, pulse) - length(radial * vec2(1.0, 0.85))) * 0.72;
  return foamRoundMax(foamRoundMax(skin, pockets, 0.067), passage, 0.093);
}

vec3 foamNormal(vec3 point, float pulse, float edge) {
  vec3 a = vec3(1.0, -1.0, -1.0);
  vec3 b = vec3(-1.0, -1.0, 1.0);
  vec3 c = vec3(-1.0, 1.0, -1.0);
  vec3 d = vec3(1.0, 1.0, 1.0);
  vec3 gradient = a * foamDistance(point + edge * a, pulse)
    + b * foamDistance(point + edge * b, pulse)
    + c * foamDistance(point + edge * c, pulse)
    + d * foamDistance(point + edge * d, pulse);
  return gradient / max(length(gradient), 0.00001);
}

vec3 journey(vec3 rd, vec2 p, float t, float u, float px) {
  float pulse = 0.30 * t + 0.34 * sin(t * 0.36);
  float rise = sin(PI * u);
  float z = 0.32 + t * 0.67;
  vec2 steer = helm.w > 0.5 ? helm.xy : vec2(0.0);
  // Stay within the open channel even when steering into a diagonal.
  vec2 clearance = steer / max(1.0, length(steer)) * (foamOpening(z, pulse) - 0.092);
  vec3 eye = vec3(foamAxis(z, pulse) + vec2(0.05, 0.015) + clearance / vec2(1.0, 0.85), z);
  vec3 col = 0.29 * cosmos(rd) + vec3(0.017, 0.032, 0.073);
  float depth = 0.045;
  float vapor = 0.0;
  bool surface = false;
  float edge = 0.003;
  int steps = detail < 0.5 ? 61 : (detail < 1.5 ? 84 : 106);
  for (int stepIndex = 0; stepIndex < 106; ++stepIndex) {
    if (stepIndex >= steps || depth > 12.0) break;
    float distanceToSkin = foamDistance(eye + depth * rd, pulse);
    edge = 0.002 + min(0.012, 0.16 * px * depth);
    if (distanceToSkin < edge) {
      surface = true;
      break;
    }
    float stride = clamp(distanceToSkin * 0.88, 0.008, 0.34);
    vapor += stride * (0.016 + 0.084 * exp(-8.1 * distanceToSkin)) / (1.0 + 0.21 * depth);
    depth += stride;
  }

  if (surface) {
    vec3 loc = eye + rd * depth;
    vec3 n = foamNormal(loc, pulse, max(0.009, edge));
    float face = sat(dot(n, -rd));
    float rim = sq(1.0 - face);
    vec3 light = normalize(vec3(-0.58, 0.72, -0.49));
    vec3 blueLight = normalize(vec3(0.69, -0.38, 0.80));
    float illumination = 0.16 + 0.82 * sat(dot(n, light)) + 0.35 * sat(dot(n, blueLight));
    float local = noise3(loc * 2.35 + vec3(1.2, -pulse * 0.22, 3.8));
    float growth = noise3(loc * 0.69 + vec3(0.2, 4.1, pulse * 0.13));
    float wave = 6.4 * local + 3.4 * growth + 4.6 * rim + 0.43 * sin(pulse + loc.z * 0.56);
    vec3 iridescence = 0.34 + 0.50 * cos(wave + vec3(0.7, 2.74, 3.79));
    iridescence = max(iridescence, vec3(0.0));
    vec3 base = mix(vec3(0.09, 0.17, 0.33), vec3(0.22, 0.048, 0.19), growth);
    vec3 skin = (base + 0.49 * iridescence) * illumination;
    float plate = foamDistance(loc + n * 0.15, pulse);
    skin *= 0.58 + 0.42 * smoothstep(0.024, 0.12, plate);

    float pores = noise3(loc * 13.7 + 4.2 * local);
    float beads = smoothstep(0.65, 0.86, pores) * smoothstep(0.29, 0.68, growth);
    float sparks = smoothstep(0.79, 0.95, noise3(loc * 29.0 - 4.1 * growth));
    float lightGlint = pow(sat(dot(reflect(rd, n), light)), 15.0);
    float blueGlint = pow(sat(dot(reflect(rd, n), blueLight)), 8.0);
    float ribbons = pow(0.5 + 0.5 * sin(wave * 2.17 + 3.0 * pores), 8.0);
    vec3 pearl = mix(vec3(0.16, 0.86, 0.88), vec3(1.0, 0.41, 0.62), smoothstep(0.40, 0.71, growth));
    skin += pearl * (rim * (0.39 + 0.78 * ribbons) + beads * (0.21 + 0.52 * rise) + 0.47 * sparks);
    skin += vec3(1.0, 0.76, 0.48) * lightGlint * (0.34 + 0.73 * local);
    skin += vec3(0.22, 0.56, 1.0) * (0.31 * blueGlint + 0.14 * rim);
    float veil = 1.0 - exp(-depth * 0.086);
    col = mix(skin, col + vec3(0.009, 0.046, 0.094), veil);
  }
  return col + vapor * vec3(0.27, 0.56, 0.81);
}
