vec3 branchesLight(vec3 rd, vec3 first, vec3 last, vec3 arch, float size,
  float seed, float energy, float t, float px) {
  vec3 line = last - first;
  vec3 lateral = line - rd * dot(rd, line);
  vec3 projectedFirst = first - rd * dot(rd, first);
  float s = sat(-dot(projectedFirst, lateral) / max(0.001, dot(lateral, lateral)));
  float coarse = length(projectedFirst + s * lateral);
  if (coarse > size * 4.2 + 0.26 * length(arch)) return vec3(0.0);

  vec3 projectedArch = arch - rd * dot(rd, arch);
  for (int iteration = 0; iteration < 2; ++iteration) {
    vec3 curve = projectedFirst + s * (lateral + (1.0 - s) * projectedArch);
    vec3 tangent = lateral + (1.0 - 2.0 * s) * projectedArch;
    float stepSize = dot(curve, tangent) / max(0.004, dot(tangent, tangent) - 2.0 * dot(curve, projectedArch));
    s = sat(s - clamp(stepSize, -0.36, 0.36));
  }

  vec3 closest = first + s * (line + (1.0 - s) * arch);
  float rayDepth = dot(rd, closest);
  if (rayDepth <= 0.045) return vec3(0.0);
  vec3 gap = rd * rayDepth - closest;
  float delta = length(gap);
  float aa = max(0.002, px * 0.48 * rayDepth);
  float endFade = mix(0.73, 1.0, sin(PI * s));
  float cloudRadius = size * (0.74 + 0.46 * sin(PI * s + 0.30) + 0.13 * sin(s * 21.0 + seed));
  float cloud = exp(-1.6 * sq(delta / cloudRadius));
  float valley = noise3(closest * 0.53 + gap * 3.2 + vec3(13.2 * seed, 7.0, t * 0.16));
  float foam = noise3(closest * 1.23 + gap * 8.7 + vec3(3.0, -t * 0.12, seed * 31.0));
  float knot = pow(0.5 + 0.5 * cos(s * 28.0 + seed * 3.0 + 1.85 * cos(s * 59.0)), 4.0);
  float phase = s * 16.0 + seed * 3.0 + 0.41 * t;
  float plume = sin(s * 28.0 - 1.25 * t + seed * 5.0) + 0.64 * sin(s * 61.0 + seed * 3.0);
  vec3 frame = cross(line, vec3(0.0, 1.0, 0.0));
  vec3 strandAxis = frame / max(0.01, length(frame));
  vec3 strandLean = cross(strandAxis, line / max(0.01, length(line)));
  vec3 bend = size * 0.24 * (cos(phase) * strandAxis + sin(phase) * strandLean);
  vec3 curl = size * 0.40 * (cos(phase * 0.8 + 1.1) * strandAxis + sin(phase * 0.8 + 1.1) * strandLean);
  bend -= rd * dot(bend, rd);
  curl -= rd * dot(curl, rd);
  float thread = max(size * 0.095, aa);
  float pearl = exp(-1.1 * sq(length(gap + 0.48 * bend) / thread));
  float twin = exp(-0.88 * sq(length(gap - bend) / max(aa, size * 0.060)));
  float tracer = exp(-0.91 * sq(length(gap + 1.58 * bend) / max(aa, size * 0.035)));
  float ribbon = exp(-1.35 * sq(length(gap - curl) / max(aa, size * 0.108)));
  float dustLane = exp(-1.1 * sq(length(gap + 0.71 * curl) / (size * 0.28)));
  float resolved = sat(size * 0.19 / aa);

  vec2 sparkGrid = vec2(s * (118.0 + 21.0 * seed) - t * 2.45, dot(gap, strandAxis) * 73.0 / size);
  vec2 tile = floor(sparkGrid);
  float chance = hash21(tile + seed * 74.2);
  vec2 offset = vec2(chance, hash21(tile + 2.8 + seed));
  float sparks = exp(-4.3 * sq(length(fract(sparkGrid) - 0.23 - 0.54 * offset) / 0.53));
  sparks *= smoothstep(0.74, 0.99, chance) * cloud * (0.2 + 0.8 * foam);

  vec3 gas = mix(vec3(0.52, 0.17, 0.055), vec3(0.69, 0.13, 0.17), seed);
  vec3 silk = mix(vec3(1.0, 0.78, 0.32), vec3(1.0, 0.38, 0.21), seed);
  vec3 glint = mix(vec3(1.0, 0.98, 0.78), vec3(1.0, 0.87, 0.62), seed);
  vec3 light = gas * cloud * (0.29 + 0.09 * plume + 0.46 * valley);
  light += silk * dustLane * (0.12 + 0.27 * sq(foam) + 0.11 * knot);
  light += silk * (0.38 * twin + 0.37 * pearl + 0.21 * tracer + (0.12 + 0.20 * valley) * ribbon) * resolved;
  light += glint * (0.32 * knot + 0.27 * foam) * max(pearl, twin * 0.74) * resolved;
  light += glint * (0.43 + 0.41 * knot) * sparks;
  return light * energy * endFade * smoothstep(0.04, 0.58, rayDepth);

}

vec3 journey(vec3 rd, vec2 p, float t, float u, float px) {
  float follow = smoothstep(0.57, 0.97, u);
  vec3 eye = vec3(0.24 * sin(t * 0.19) - 0.03 + 2.7 * follow,
    -0.54 + 0.17 * cos(t * 0.23) + 0.62 * follow, -8.7 + t * 1.51);
  if (helm.w > 0.5) eye.xy += helm.xy * vec2(5.4, 3.8) * (0.82 + 0.42 * follow);
  float cameraTilt = 0.10 * sin(3.2 * u + 0.04);
  rd.xy = rot(cameraTilt) * rd.xy;
  rd.xz = rot(-0.22 * follow) * rd.xz;

  vec3 root = vec3(-2.7, -3.1, -6.5);
  vec3 fork = vec3(0.27, 0.45, 10.1);
  vec3 col = 0.72 * cosmos(rd);
  col += branchesLight(rd, root - eye, fork - eye, vec3(-7.5, -2.8, -0.82), 1.45, 0.27, 1.32, t, px);

  // Every endpoint becomes the next split in the same three-dimensional tree.
  vec3 endpoints[64];
  endpoints[0] = fork;
  int count = detail < 0.5 ? 30 : 62;
  for (int node = 1; node <= 62; ++node) {
    if (node > count) break;
    int parentNode = (node - 1) / 2;
    vec3 start = endpoints[parentNode];
    float family = float(node);
    float generation = floor(log2(family + 1.0));
    float side = mod(family, 2.0) * 2.0 - 1.0;
    float branchSeed = hash21(vec2(family * 1.85 + 2.0, generation * 11.30 + 0.83));
    float angle = 0.58 + 1.1 * sin(float(parentNode) * 2.79) + 0.38 * cos(generation * 2.55);
    vec2 spread = rot(angle) * vec2(side, 0.0);
    float width = 10.7 * pow(0.71, generation - 1.0);
    float reach = 7.5 + 3.9 * branchSeed + generation * 0.94;
    vec2 drift = 0.85 * start.xy / max(12.0, start.z) + vec2(0.08, 0.22);
    vec3 end = start + vec3(width * (spread + drift), reach);
    endpoints[node] = end;

    vec3 bend = vec3(width * (-0.84 * spread + vec2(0.12 * sin(family), 0.48 - branchSeed)), 1.5 + 1.3 * branchSeed);
    float colorSeed = sat(0.47 + side * (0.29 - 0.027 * generation) + 0.25 * (branchSeed - 0.5));
    float strand = 1.29 * pow(0.68, generation - 1.0);
    float energy = 1.07 * pow(0.75, generation - 1.0);
    col += branchesLight(rd, start - eye, end - eye, bend, strand, colorSeed, energy, t, px);
  }

  return col;
}
