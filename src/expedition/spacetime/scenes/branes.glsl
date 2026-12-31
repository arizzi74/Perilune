// A stack of translucent world sheets. The ship is free to cross the bulk between them.
float braneHeight(vec2 v) {
  return .91 * sin(dot(v, vec2(.43, .26)) + .66)
       + .54 * sin(dot(v, vec2(-.29, .92)))
       + .46 * sin(dot(v, vec2(.69, .49)) + 1.1)
       + .11 * sin(dot(v, vec2(1.77, -.46)));
}

vec3 braneNormal(vec2 v) {
  vec2 slope = .91 * vec2(.43, .26) * cos(dot(v, vec2(.43, .26)) + .66)
             + .54 * vec2(-.29, .92) * cos(dot(v, vec2(-.29, .92)))
             + .46 * vec2(.69, .49) * cos(dot(v, vec2(.69, .49)) + 1.1)
             + .11 * vec2(1.77, -.46) * cos(dot(v, vec2(1.77, -.46)));
  return normalize(vec3(-slope.x, 1., -slope.y));
}

vec3 braneLight(vec3 point, vec3 ray, float layer, float travel, float px, out float opacity) {
  vec3 normal = braneNormal(point.xz);
  float incidence = abs(dot(normal, ray));
  vec2 surface = point.xz + vec2(2.84, -1.6) * layer;
  vec2 current = vec2(dot(surface, vec2(.75, .43)), dot(surface, vec2(-.18, .64)));
  float eddy = fbm2(current * .64);
  float plume = fbm2(vec2(current.x * .25 + eddy * .38, current.y * 1.6));
  float strand = sin(current.y * 2.7 + 7. * eddy + .31 * sin(current.x * 2.2));
  float width = .072 + min(.34, px * travel * 1.2 / (.31 + incidence));
  float glimmer = (1. - smoothstep(.015, width, abs(strand))) * smoothstep(.36, .74, plume + .18 * eddy);
  float spun = sin(current.y * 1.3 + eddy * 4.4 + 3.8 * normal.z);
  float shift = sat(.48 + .42 * spun + .44 * (plume - .5));
  vec3 warm = mix(vec3(.021, .24, .285), vec3(.32, .94, .79), shift);
  warm = mix(warm, vec3(1., .49, .24), .83 * smoothstep(.55, .91, plume + .21 * (1. - incidence)));
  vec3 cool = mix(vec3(.072, .029, .21), vec3(.56, .26, .79), shift);
  cool = mix(cool, vec3(.98, .5, .76), .69 * smoothstep(.51, .95, plume + .18 * (1. - incidence)));
  float alternate = mod(layer, 2.);
  vec3 dye = mix(warm, cool, alternate);
  vec3 key = normalize(vec3(-.47, .55, .69));
  vec3 face = dot(ray, normal) < 0. ? normal : -normal;
  float relief = .32 + .68 * abs(dot(normal, key));
  float grazing = pow(max(0., 1. - incidence), 3.15);
  vec3 gloss = reflect(ray, face);
  float sheen = pow(sat(dot(gloss, key)), 10.) + .3 * pow(sat(dot(gloss, vec3(.08, -.71, -.7))), 7.);
  vec3 pearl = mix(vec3(1., .75, .56), vec3(.66, .64, 1.), alternate);
  vec3 radiance = dye * (.44 + .91 * relief * plume) + pearl * (.39 * grazing + .68 * sheen);
  radiance += (.55 * dye + .33 * pearl) * glimmer * (.38 + 1.14 * grazing);
  vec2 focal = (point.xz - vec2(.05, 8.3)) * vec2(.39, .24);
  float flare = exp(-dot(focal, focal)) * exp(-.76 * abs(layer));
  radiance += flare * (pearl + .54 * dye) * (.21 + .82 * glimmer + .81 * grazing + .31 * sheen);
  opacity = (.18 + .21 * plume + .43 * grazing) * smoothstep(.08, .68, travel);
  return mix(vec3(.105, .062, .20), radiance, .32 + .68 * exp(-.014 * travel));
}

vec3 braneMotes(vec3 ro, vec3 ray, float u, float px) {
  vec3 motes = vec3(0.);
  float start = floor(ro.z / 1.6);
  for (int i = 0; i < 18; ++i) {
    float j = float(i) + start - 4.;
    float seed = hash21(vec2(j, 17.3));
    float stream = hash21(vec2(j, 73.9));
    float layer = floor(5. * hash21(vec2(j, 6.1))) - 2.;
    vec3 mote = vec3(12. * seed - 5.7 + .28 * sin(j + u * 2.7), 0., 1.6 * (j + stream));
    mote.y = braneHeight(mote.xz) + layer * 3.05 + .42 + .54 * sin(j * 3.7 + u * 2.8);
    vec3 offset = mote - ro;
    float ahead = dot(offset, ray);
    float depth = length(offset);
    float crossRay = length(offset - ray * ahead);
    float radius = max(.012 + .020 * seed, .65 * px * depth);
    float spark = exp(-1.9 * sq(crossRay / radius));
    float halo = exp(-2. * crossRay / (5. * radius));
    vec3 hue = mix(vec3(1., .68, .47), vec3(.51, .87, .94), seed);
    float visibility = smoothstep(.4, 2.4, ahead) * exp(-.115 * depth);
    motes += visibility * hue * (.75 * spark + .18 * halo);
  }
  return motes;
}

vec3 journey(vec3 rd, vec2 p, float t, float u, float px) {
  const float separation = 3.05;
  vec3 ro = vec3(.48 + .65 * sin(5.1 * u - .2), -4.7 + 10.1 * u, -8.7 + 25.7 * u);
  mat2 bank = rot(-.103 + .12 * sin(TAU * u));
  mat2 pitch = rot(.015 + .13 * sin(4.5 * u - .62));
  rd.xy = bank * rd.xy;
  rd.yz = pitch * rd.yz;
  if (helm.w > .5) {
    vec3 lateral = vec3(helm.xy * vec2(8.6, 6.4), 0.);
    lateral.xy = bank * lateral.xy;
    lateral.yz = pitch * lateral.yz;
    ro += lateral;
    if (helm.z != 0.) {
      // Start along the local sheet normal and advance the signed bulk coordinate
      // y - height(x,z) by a fixed amount even as the folded sheets curve.
      float bulk = clamp(helm.z, -1., 1.) * (2.12 * separation);
      vec3 normal = braneNormal(ro.xz);
      float height = braneHeight(ro.xz);
      ro.xz += normal.xz * (normal.y * bulk);
      ro.y += bulk + (braneHeight(ro.xz) - height);
    }
  }
  float down = sat(.52 - rd.y * .72);
  vec3 backdrop = cosmos(rd) * vec3(.69, .79, .98);
  backdrop += mix(vec3(.07, .026, .126), vec3(.039, .135, .152), down)
            * (.34 + .66 * fbm3(2.4 * rd + vec3(3.1, 0., 4.7)));
  float daylight = pow(sat(dot(rd, normalize(vec3(-.53, .31, .75)))), 16.);
  backdrop += daylight * vec3(.21, .09, .084);

  vec3 color = vec3(0.);
  float pass = 1.;
  float travel = .063;
  float faint = 0.;
  vec3 point = ro + travel * rd;
  float vertical = point.y - braneHeight(point.xz);
  int marchCount = detail < .5 ? 46 : 70;
  for (int i = 0; i < 70; ++i) {
    if (i >= marchCount || pass < .028 || travel > 53.) break;
    float distanceToSheet = abs(vertical - separation * floor(.5 + vertical / separation));
    float stride = clamp(.13 + distanceToSheet * .52, .13, .80);
    vec3 nextPoint = ro + (travel + stride) * rd;
    float nextVertical = nextPoint.y - braneHeight(nextPoint.xz);
    float previousSlab = floor(vertical / separation);
    float nextSlab = floor(nextVertical / separation);
    if (previousSlab != nextSlab) {
      float layer = max(previousSlab, nextSlab);
      float planeHeight = layer * separation;
      float range = nextVertical - vertical;
      float contact = travel + stride * (planeHeight - vertical) / range;
      vec3 hit = ro + rd * contact;
      float residual = hit.y - braneHeight(hit.xz) - planeHeight;
      contact = clamp(contact - residual * stride / range, travel, travel + stride);
      hit = ro + rd * contact;
      float opacity;
      vec3 radiance = braneLight(hit, rd, layer, contact, px, opacity);
      float angle = abs(dot(rd, braneNormal(hit.xz)));
      opacity *= smoothstep(.001, .14 + min(.15, contact * px), angle);
      color += pass * opacity * radiance;
      pass *= 1. - opacity;
    }
    faint += pass * stride * exp(-8. * distanceToSheet) / (1. + .11 * travel);
    travel += stride;
    vertical = nextVertical;
  }
  return color + pass * backdrop + vec3(.079, .062, .139) * min(.48, faint)
       + braneMotes(ro, rd, u, px) * (.38 + .62 * pass);
}
