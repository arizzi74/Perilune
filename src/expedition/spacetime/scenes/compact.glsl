// Fivefold symmetry and open folds evoke compact dimensions projected into the flight view.
vec3 compactCoordinates(vec3 world, out float cell) {
  cell = floor(world.z / 6.4 + .5);
  vec3 q = world - vec3(.83 * sin(cell * 2.4 + .36), .44 * cos(cell * 2.1 + .83), cell * 6.4);
  q.xz = rot(.34 + .19 * sin(1.7 * cell)) * q.xz;
  q.yz = rot(-.2 + .21 * cos(1.3 * cell)) * q.yz;
  q.xy = rot(cell * 1.67 + .24) * q.xy;
  return q;
}

vec2 compactShape(vec3 q, vec2 slice) {
  float radial = length(q.xy);
  if (radial > 3.08 || abs(q.z) > 1.95) return vec2(max(radial - 3.02, abs(q.z) - 1.89), 0.);
  float phase = 5. * atan(q.y, q.x + (abs(q.x) < 1e-6 ? 1e-6 : 0.));
  // The two folds wind around the same compact angle in opposite directions.
  float innerPhase = phase + slice.x;
  float outerPhase = phase - slice.x;
  float petal = cos(innerPhase);
  float pleat = sin(innerPhase);
  float fold = cos(innerPhase * 2. + .8);
  float innerRadius = 1.13 + .34 * petal + .075 * fold;
  float innerHeight = .26 * pleat + .15 * sin(2. * innerPhase + .6);
  innerHeight += .20 * slice.y;
  vec2 section = rot(.8 + 1.45 * pleat + slice.y) * vec2(radial - innerRadius, q.z - innerHeight);
  float lip = length(section * vec2(.93, 1.40)) - (.41 + .066 * petal);
  float inner = max(abs(lip) - .025, -section.y - .15 - .10 * fold);
  float innerLining = length(vec2(lip, section.y + .15 + .10 * fold)) - .039;
  if (innerLining < inner) inner = innerLining;

  float outerPleat = slice.x == 0. ? pleat : sin(outerPhase);
  float outerFold = slice.x == 0. ? fold : cos(outerPhase * 2. + .8);
  float outerRadius = 1.91 + .45 * cos(outerPhase - .77) + .11 * sin(2. * outerPhase);
  float outerHeight = .30 * cos(outerPhase + .34) + .15 * sin(outerPhase * 2. - .7);
  outerHeight -= .20 * slice.y;
  vec2 petalSection = rot(-.69 + 1.52 * cos(outerPhase -.4) - slice.y) * vec2(radial - outerRadius, q.z - outerHeight);
  float roll = length(petalSection * vec2(1., 1.43)) - (.33 + .047 * outerPleat);
  float outer = max(abs(roll) - .020, petalSection.y - .115 - .092 * outerFold);
  float outerLining = length(vec2(roll, petalSection.y - .115 - .092 * outerFold)) - .029;
  if (outerLining < outer) outer = outerLining;

  float thread = length(vec2(radial - 2.68 + .16 * outerPleat + .10 * outerFold, q.z - .64 * sin(outerPhase + .59) + .20 * slice.y)) - .026;
  thread = min(thread, length(vec2(radial - .44 - .095 * fold, q.z + .16 * pleat)) - .047);
  float crossing = length(vec2(radial - .65 - .18 * cos(innerPhase - .5), q.z - .36 * pleat)) - .033;
  return inner < min(outer, min(thread, crossing)) ? vec2(inner, 0.)
       : outer < min(thread, crossing) ? vec2(outer, 1.)
       : thread < crossing ? vec2(thread, 2.) : vec2(crossing, 3.);
}

vec2 compactGarden(vec3 q, float cell, vec2 slice, out vec3 surface) {
  vec2 primary = compactShape(q, slice);
  surface = q;
  vec3 bud = (q - vec3(-3.18 + .19 * sin(cell), 1.17, .71)) / .37;
  float bound = max(length(bud.xy) - 3.08, abs(bud.z) - 1.95) * .37;
  if (bound < primary.x) {
    bud.xy = rot(cell + .76) * bud.xy;
    bud.yz = rot(.39) * bud.yz;
    vec2 secondary = compactShape(bud, slice);
    secondary.x *= .37;
    if (secondary.x < primary.x) {
      surface = bud;
      return secondary;
    }
  }
  return primary;
}

float compactDistance(vec3 world, vec2 slice) {
  float cell;
  vec3 surface;
  vec3 q = compactCoordinates(world, cell);
  return compactGarden(q, cell, slice, surface).x;
}

vec3 compactNormal(vec3 point, vec2 slice) {
  const vec2 e = vec2(.0036, -.0036);
  return normalize(vec3(1e-6) + e.xyy * compactDistance(point + e.xyy, slice)
                   + e.yyx * compactDistance(point + e.yyx, slice) + e.yxy * compactDistance(point + e.yxy, slice)
                   + e.xxx * compactDistance(point + e.xxx, slice));
}

vec3 compactLight(vec3 point, vec3 q, vec3 ray, float cell, float material, float distanceAlongRay, float px, vec2 slice, out float opacity) {
  vec3 normal = compactNormal(point, slice);
  if (dot(normal, ray) > 0.) normal *= -1.;
  float facing = sat(-dot(normal, ray));
  float fresnel = .14 + .86 * pow(1. - facing, 3.);
  vec3 key = normalize(vec3(-.44, .72, -.51));
  vec3 fill = normalize(vec3(.81, .39, .44));
  vec3 reflected = reflect(ray, normal);
  float diffuse = sat(dot(normal, key) * .55 + .45);
  float pearl = pow(sat(dot(reflected, key)), 11.);
  float prism = pow(sat(dot(reflected, fill)), 6.);
  float wave = fbm3(q * vec3(2.2, 2.4, 3.7) + vec3(1.3, .7, .4));
  float angle = atan(q.y, q.x + (abs(q.x) < 1e-6 ? 1e-6 : 0.));
  float weave = material < .5 || material > 2.5 ? slice.x : -slice.x;
  float ripples = .5 + .5 * sin(q.z * 17. + 5. * angle + wave * 3.7 + weave);
  float carved = mix(.73, 1.20, smoothstep(.12, .88, ripples)) * (.69 + .61 * wave);
  float veins = smoothstep(.88, .99, ripples) * (1. - smoothstep(.012, .075, px * distanceAlongRay));
  carved = mix(carved, 1., smoothstep(.014, .085, px * distanceAlongRay));
  vec3 aqua = mix(vec3(.023, .26, .43), vec3(.27, 1., .88), sat(.25 + .96 * wave));
  vec3 wine = mix(vec3(.36, .061, .31), vec3(.97, .44, .60), wave);
  vec3 gold = mix(vec3(.55, .23, .36), vec3(1., .71, .34), wave);
  float hue = .5 + .5 * sin(5. * angle + 5. * q.z + .61 * cell + weave);
  vec3 tint = material < .5 ? mix(aqua, wine, .62 * hue) : mix(wine, gold, .67 * hue);
  if (material > 1.5) tint = material > 2.5 ? aqua : mix(gold, vec3(.80, .57, 1.), hue);
  vec3 color = tint * carved * (.35 + .80 * diffuse + .54 * fresnel);
  color += vec3(.87, .94, 1.) * (.92 * pearl + fresnel * .22);
  color += vec3(.42, .78, .93) * .40 * prism;
  color += (.37 * tint + vec3(.09, .12, .16)) * veins * (.45 + .55 * fresnel);
  if (material > 1.5) color += tint * .42;
  opacity = mix(.43 + .43 * fresnel, .73, step(1.5, material));
  opacity *= smoothstep(.035, .40, distanceAlongRay);
  return color;
}

vec3 journey(vec3 rd, vec2 p, float t, float u, float px) {
  vec3 ro = vec3(.30 + .46 * sin(5.9 * u), -.12 + .25 * sin(8.1 * u - .2), -4.1 + 29.0 * u);
  mat2 bank = rot(-.09 + .24 * sin(4.5 * u));
  mat2 yaw = rot(.074 * sin(6.7 * u));
  rd.xy = bank * rd.xy;
  rd.xz = yaw * rd.xz;
  vec2 slice = vec2(0.);
  if (helm.w > .5) {
    vec3 lateral = vec3(helm.xy * vec2(4.4, 3.8), 0.);
    lateral.xy = bank * lateral.xy;
    lateral.xz = yaw * lateral.xz;
    ro += lateral;
    slice.x = 1.72 * clamp(helm.z, -1., 1.);
    slice.y = .62 * sin(slice.x);
  }
  vec3 backdrop = cosmos(rd) * vec3(.52, .64, .77);
  float cloud = pow(sat(dot(rd, normalize(vec3(-.39, .31, .87)))), 2.4);
  backdrop += cloud * vec3(.091, .022, .095) * (.38 + .62 * fbm3(rd * 4. - 2.5));
  backdrop += vec3(.024, .031, .067);

  vec3 color = vec3(0.);
  float pass = 1.;
  float trace = .048;
  float previous = .048;
  int marchCount = detail < .5 ? 68 : 91;
  for (int i = 0; i < 91; ++i) {
    if (i >= marchCount || pass < .028 || trace > 42.) break;
    float cell;
    vec3 point = ro + rd * trace;
    vec3 q = compactCoordinates(point, cell);
    vec3 surface;
    vec2 shape = compactGarden(q, cell, slice, surface);
    float width = .0026 + min(.022, trace * px * .30);
    if (shape.x < width) {
      float contact = trace;
      if (shape.x < .0 && trace - previous < .25) {
        float first = previous;
        float last = trace;
        for (int j = 0; j < 4; ++j) {
          float between = .5 * (first + last);
          if (compactDistance(ro + rd * between, slice) < .0) last = between;
          else first = between;
        }
        contact = .5 * (first + last);
        point = ro + rd * contact;
        q = compactCoordinates(point, cell);
        shape = compactGarden(q, cell, slice, surface);
      }
      float opacity;
      vec3 shade = compactLight(point, surface, rd, cell, shape.y, contact, px, slice, opacity);
      float haze = exp(-.031 * trace);
      color += mix(vec3(.08, .069, .13), shade, haze) * opacity * pass;
      pass *= 1. - opacity;
      trace += .102 + min(.08, width * 2.1);
      previous = trace;
    } else {
      previous = trace;
      trace += clamp(shape.x * .49, .013, .91);
    }
  }
  return color + pass * backdrop;
}
