vec3 bubblesFilm(vec3 normal, float fresnel, float seed, float t, vec3 palette) {
  vec3 light = normalize(vec3(-0.54, 0.73, -0.46));
  float fine = noise3(normal * 4.1 + vec3(3.2 * seed, -0.056 * t, 2.0));
  float fold = noise3(normal * 11.6 + vec3(1.7, 0.1 * t, 4.8 * seed));
  float pressure = 4.4 * fine + 1.1 * fold + 3.8 * fresnel + 0.22 * t;
  vec3 rainbow = max(vec3(0.0), vec3(0.50) + 0.62 * cos(pressure + vec3(0.3, 2.4, 4.2)));
  float band = pow(0.5 + 0.5 * sin(pressure * 1.9 + 0.91 * normal.y), 7.0);
  float reflection = pow(sat(dot(normal, light)), 7.0);
  float iridescence = (0.08 + 0.22 * band) * (0.25 + 0.75 * fresnel);
  return rainbow * iridescence + (palette * 0.36 + vec3(0.06, 0.08, 0.12)) * reflection * (0.38 + 0.62 * band);
}

vec3 bubblesGalaxy(vec3 rd, vec3 center, float radius, float seed,
  vec3 palette, float t, float px) {
  vec3 face = normalize(vec3(0.82 * cos(15.1 * seed), 0.73 * sin(9.3 * seed), -0.79));
  vec3 axis = normalize(cross(face, vec3(0.0, 1.0, 0.0)));
  vec3 other = cross(face, axis);
  float tilt = dot(rd, face);
  float viewTilt = (tilt < 0.0 ? -1.0 : 1.0) * max(0.027, abs(tilt));
  float where = dot(center, face) / viewTilt;
  float along = dot(center, rd);
  float coreDistance = length(rd * max(0.0, along) - center) / radius;
  float visible = smoothstep(0.02, 0.25 * radius, along);
  float pearl = exp(-20.0 * coreDistance) * 0.52 + exp(-6.3 * coreDistance) * 0.19;
  vec3 lantern = mix(palette, vec3(1.0, 0.79, 0.53), 0.58);
  vec3 col = lantern * pearl * visible;
  if (where < 0.014 || abs(tilt) < 0.025) return col;

  vec3 relative = (rd * where - center) / radius;
  vec2 disk = vec2(dot(relative, axis), dot(relative, other));
  float distanceToCore = length(disk);
  if (distanceToCore > 0.89) return col;
  float angle = atan(disk.y, disk.x + 0.00001);
  float dust = fbm2(disk * 31.0 + seed * 22.0);
  float arms = sin(3.0 * angle - 7.3 * log(0.085 + distanceToCore) + seed * TAU + 0.038 * t + 2.3 * dust);
  float haze = exp(-3.55 * distanceToCore) * (0.32 + 0.71 * pow(0.5 + 0.5 * arms, 6.0));
  float outline = 1.0 - smoothstep(0.58, 0.89, distanceToCore);
  float colorBand = smoothstep(0.24, 0.70, dust * 0.64 + 0.4 * arms);
  vec3 silk = mix(palette * 0.83, lantern, colorBand);
  float weightedDust = (0.27 + 0.91 * smoothstep(0.27, 0.78, dust));
  col += silk * outline * haze * weightedDust * (0.57 + 0.44 * abs(tilt));

  vec2 cells = disk * 76.0;
  vec2 tile = floor(cells);
  float chance = hash21(tile + vec2(seed * 50.0, seed + 9.0));
  vec2 loc = vec2(chance, hash21(tile + 23.8));
  float starRadius = min(0.41, max(0.044, 39.0 * px * where / radius));
  float star = exp(-2.2 * sq(length(fract(cells) - 0.25 - 0.50 * loc) / starRadius));
  col += lantern * star * smoothstep(0.79, 0.98, chance) * haze * outline * 0.52;
  return col;
}

vec3 bubblesWorld(vec3 rd, vec3 center, float radius, vec3 palette, float seed, float t, float px) {
  float along = dot(center, rd);
  float halfDiameter2 = radius * radius - dot(center, center) + along * along;
  if (halfDiameter2 <= 0.0) return vec3(0.0);
  float halfDiameter = sqrt(halfDiameter2);
  float front = along - halfDiameter;
  float back = along + halfDiameter;
  if (back <= 0.0) return vec3(0.0);
  bool inside = front < 0.0;
  vec3 backNormal = (rd * back - center) / radius;
  vec3 frontNormal = inside ? -backNormal : (rd * front - center) / radius;
  float grazing = sat(1.0 - halfDiameter / radius);
  float rim = pow(grazing, 4.5);
  float glass = pow(grazing, 1.65);
  float attenuation = 1.0 / (1.0 + 0.025 * max(0.0, along - radius));
  vec3 light = normalize(vec3(-0.41, 0.72, -0.58));
  float highlight = pow(sat(dot(frontNormal, light)), 25.0);
  float cove = pow(sat(dot(frontNormal, vec3(0.52, -0.84, 0.13))), 8.0);
  float ripples = 0.73 + 0.27 * sin(1.4 * t + seed * 12.0 + 9.3 * frontNormal.y);
  vec3 col = bubblesFilm(frontNormal, grazing, seed, t, palette) * (0.48 + 0.59 * glass);
  if (!inside) col += 0.38 * bubblesFilm(backNormal, grazing, seed + 0.13, t, palette);
  col += palette * (0.31 * glass + 0.64 * rim * ripples + 0.17 * cove);
  col += mix(palette, vec3(1.0, 0.87, 0.68), 0.56) * (0.83 * highlight + 0.26 * rim);
  col += bubblesGalaxy(rd, center, radius, seed, palette, t, px);
  return attenuation * col * (inside ? 0.77 : 1.0);
}

vec3 bubblesContact(vec3 rd, vec3 a, vec3 b, float ra, float rb, float u, float px) {
  vec3 displacement = b - a;
  float separation = length(displacement);
  float overlap = ra + rb - separation;
  if (overlap < 0.0) return vec3(0.0);
  vec3 axis = displacement / separation;
  float plane = (ra * ra - rb * rb + separation * separation) / (2.0 * separation);
  vec3 center = a + axis * plane;
  float circle = sqrt(max(0.0, ra * ra - plane * plane));
  if (circle < 0.04) return vec3(0.0);

  // The collision front lies on the physical intersection circle of the two films.
  vec3 first = normalize(cross(axis, vec3(0.0, 1.0, 0.0)));
  vec3 second = cross(axis, first);
  vec3 col = vec3(0.0);
  vec3 previous = center + circle * first;
  for (int section = 1; section <= 20; ++section) {
    float q = TAU * float(section) / 20.0;
    vec3 current = center + circle * (cos(q) * first + sin(q) * second);
    vec3 line = current - previous;
    vec3 start = previous - rd * dot(previous, rd);
    vec3 tangent = line - rd * dot(line, rd);
    float s = sat(-dot(start, tangent) / max(0.0001, dot(tangent, tangent)));
    vec3 loc = previous + s * line;
    float where = dot(loc, rd);
    if (where > 0.0) {
      float d = length(loc - where * rd);
      float sparkle = 0.64 + 0.36 * sin(q * 7.0 - 24.0 * u + 2.0 * sin(q * 3.0));
      vec3 color = mix(vec3(0.98, 0.32, 0.23), vec3(0.20, 0.85, 1.0), sin(q + 24.0 * u) * 0.5 + 0.5);
      float edge = exp(-1.3 * sq(d / max(0.021, px * where * 0.83)));
      float diffusion = exp(-0.94 * sq(d / 0.107));
      col = max(col, color * (edge * 1.17 + diffusion * 0.46) * sparkle);
    }
    previous = current;
  }
  return col * smoothstep(0.004, 0.14, overlap);
}

vec3 journey(vec3 rd, vec2 p, float t, float u, float px) {
  float merge = smoothstep(0.17, 0.60, u);
  vec3 eye = vec3(-0.10 - 2.1 * smoothstep(0.44, 1.0, u), 0.20 + 0.28 * sin(t * 0.20), -7.9 + 18.9 * pow(u, 1.18));
  if (helm.w > 0.5) eye.xy += helm.xy * vec2(4.7, 3.7);
  vec3 a = vec3(mix(-5.3, -3.64, merge), 0.69, 8.8) - eye;
  vec3 b = vec3(mix(4.98, 3.63, merge), -0.84, 7.9) - eye;
  vec3 col = cosmos(rd) * vec3(0.58, 0.66, 0.90);
  col += bubblesWorld(rd, a, 4.54, vec3(0.20, 0.78, 0.96), 0.62, t, px);
  col += bubblesWorld(rd, b, 4.13, vec3(1.0, 0.36, 0.32), 0.17, t, px);
  col += bubblesContact(rd, a, b, 4.54, 4.13, u, px);

  int worlds = detail < 0.5 ? 13 : 18;
  for (int index = 0; index < 18; ++index) {
    if (index >= worlds) break;
    float i = float(index);
    float seed = hash21(vec2(i * 2.42 + 0.32, 5.3));
    float angle = 1.38 + i * 2.39996;
    float layer = sqrt(i + 0.64);
    vec2 spread = vec2(cos(angle), sin(angle)) * (3.3 + 2.24 * layer);
    vec3 center = vec3(spread, 14.7 + 1.41 * i + 5.4 * seed);
    float radius = 1.6 + seed * 2.9;
    vec3 tint = 0.62 + 0.41 * cos(angle + vec3(0.1, 2.2, 4.0));
    col += bubblesWorld(rd, center - eye, radius, tint, seed, t, px) * (0.61 + 0.37 * seed);
  }
  col += 0.53 * bubblesWorld(rd, vec3(4.3, 4.5, 1.2) - eye, 2.2, vec3(0.52, 0.37, 1.0), 0.88, t, px);
  return col;
}
