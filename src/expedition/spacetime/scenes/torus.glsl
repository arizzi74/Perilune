// A single cell is repeated exactly across three axes. The rings and moons wrap with the planet.
const vec3 torusRingPole = vec3(.26027, .82244, .50568);
const vec3 torusSun = vec3(-.48637, .67250, -.55768);
const float torusPlanetRadius = 1.33;

vec3 torusPlanet(vec3 normal, vec3 ray, float u, float lod) {
  float latitude = dot(normal, torusRingPole);
  vec3 sphere = normal;
  sphere.xz = rot(.29 * sin(u * 3.)) * sphere.xz;
  float turbulent = fbm3(sphere * vec3(3.1, 5.3, 3.3) + vec3(2.4, .9, 6.3));
  float fine = fbm3(sphere * 16. + vec3(0., 4.82, 2.8));
  float gas = latitude + .081 * (turbulent - .5) + .022 * (fine - .5);
  float folds = .5 + .5 * sin(gas * 37. + 2.1 * sin(gas * 11.) + .3);
  float silk = .5 + .5 * sin(gas * 105. + .85 * cos(gas * 22.) + fine);
  silk = mix(silk, .5, smoothstep(.007, .063, lod));
  float brew = sat(.48 * folds + .23 * silk + .35 * turbulent);
  vec3 ocean = vec3(.022, .235, .292);
  vec3 jade = vec3(.116, .57, .60);
  vec3 cream = vec3(.84, .83, .61);
  vec3 copper = vec3(.78, .33, .18);
  vec3 color = mix(ocean, jade, smoothstep(.11, .65, brew));
  color = mix(color, cream, .94 * smoothstep(.52, .87, brew));
  color = mix(color, copper, .63 * smoothstep(.40, .78, brew) * pow(.5 + .5 * sin(18. * gas + 1.1), 4.));
  color *= .79 + .34 * fine;

  vec3 center = normalize(vec3(-.09, -.12, -.98));
  vec2 storm = vec2(dot(sphere - center, vec3(.970, -.23, -.06)), dot(sphere - center, vec3(.22, .97, -.14)) * 1.79);
  float eye = length(storm);
  if (eye < .24 && dot(sphere, center) > .0) {
    float spiral = .5 + .5 * sin(74. * eye - 5. * atan(storm.y, storm.x + 1e-6) + 2.8 * fine);
    vec3 glow = mix(vec3(.48, .17, .15), vec3(1., .73, .36), spiral);
    color = mix(color, glow, .86 * (1. - smoothstep(.105, .229, eye)));
  }
  float sun = dot(normal, torusSun);
  float day = smoothstep(-.16, .86, sun);
  vec3 lit = color * (.15 + 1.12 * day);
  float limb = pow(1. - sat(-dot(normal, ray)), 4.);
  lit += vec3(.14, .55, .82) * limb * (.13 + .65 * day);
  float ringPlane = dot(torusSun, torusRingPole);
  float castDistance = -dot(normal * torusPlanetRadius, torusRingPole) / ringPlane;
  float shadowRadius = length(normal * torusPlanetRadius + castDistance * torusSun);
  float castShadow = smoothstep(0., .20, castDistance) * smoothstep(1.47, 1.63, shadowRadius) * (1. - smoothstep(2.35, 2.54, shadowRadius));
  return lit * (1. - .43 * castShadow * day);
}

vec3 torusMoon(vec3 normal) {
  float rock = fbm3(normal * 4.3 + .7);
  float ridge = noise3(normal * 24.7 + 7.3);
  float sun = smoothstep(-.19, .79, dot(normal, torusSun));
  vec3 land = mix(vec3(.28, .116, .17), vec3(.87, .60, .34), smoothstep(.28, .77, rock));
  land *= .75 + .41 * ridge;
  return land * (.27 + .86 * sun) + vec3(.07, .04, .09) * (1. - sun);
}

vec4 torusRing(vec3 q, float rayWidth) {
  float radius = length(q);
  float lit = smoothstep(1.44 - rayWidth, 1.55 + rayWidth, radius)
            * (1. - smoothstep(2.47 - rayWidth, 2.55 + rayWidth, radius));
  if (lit < .001) return vec4(0.);
  float gap = exp(-sq((radius - 2.166) / (.024 + rayWidth)));
  float groove = exp(-sq((radius - 2.414) / (.010 + rayWidth)));
  float strands = .5 + .5 * sin(radius * 65. + 1.3 * sin(radius * 38.) + .3 * sin(radius * 99.));
  strands = mix(strands, .5, smoothstep(.006, .054, rayWidth));
  float dust = .5 + .5 * sin(radius * 20. + 1.4 * cos(radius * 12.));
  float density = lit * (.38 + .47 * strands + .13 * dust) * (1. - .94 * gap) * (1. - .78 * groove);
  vec3 c = mix(vec3(.45, .34, .52), vec3(1., .83, .58), sat(.24 + .42 * dust + .27 * strands));
  c = mix(c, vec3(.32, .68, .75), .59 * smoothstep(2.14, 2.50, radius));
  float behind = dot(q, torusSun);
  float castShadow = length(q - behind * torusSun);
  float shadow = (1. - smoothstep(1.24, 1.38, castShadow)) * (1. - smoothstep(-.41, -.07, behind));
  c *= .98 + .23 * sat(dot(normalize(q + vec3(1e-5)), vec3(-.65, .35, -.67)));
  return vec4(c * (1. - .82 * shadow), density);
}

float torusSphereHit(vec3 origin, vec3 ray, float radius, float blur, out float coverage, out float nearest) {
  float along = -dot(origin, ray);
  nearest = sqrt(max(.0, dot(origin, origin) - along * along));
  coverage = (1. - smoothstep(radius - blur, radius + blur, nearest)) * step(0., along + radius);
  if (coverage < .001) return 1e4;
  float front = along - sqrt(max(.0, radius * radius - nearest * nearest));
  return front > .001 ? front : max(.001, 2. * along - front);
}

vec3 journey(vec3 rd, vec2 p, float t, float u, float px) {
  const vec3 repeatSize = vec3(11.3, 9.1, 12.6);
  const vec3 moonCenter = vec3(-2.51, 1.54, -.73);
  vec3 ro = vec3(3.10 + 1.17 * sin(5.8 * u + .3), 3.12 + .95 * sin(5.3 * u - 1.6),
                 -7.5 + 44.6 * u + 3.2 * sin(PI * u));
  mat2 yaw = rot(-.08 - .153 * sin(PI * u));
  mat2 pitch = rot(-.12 + .095 * sin(5.7 * u - .2));
  mat2 bank = rot(.19 * sin(6.7 * u));
  rd.xz = yaw * rd.xz;
  rd.yz = pitch * rd.yz;
  rd.xy = bank * rd.xy;
  if (helm.w > .5) {
    vec3 lateral = vec3(helm.xy * vec2(16., 13.), 0.);
    lateral.xz = yaw * lateral.xz;
    lateral.yz = pitch * lateral.yz;
    lateral.xy = bank * lateral.xy;
    ro += lateral;
  }
  vec3 background = cosmos(rd) * vec3(.68, .77, .89);
  float open = pow(sat(dot(rd, vec3(-.35, .29, .89))), 3.);
  background += open * vec3(.094, .062, .115) * (.44 + .56 * fbm3(rd * 4.1 + 4.));
  background += pow(sat(dot(rd, torusSun)), 36.) * vec3(.37, .21, .11);
  vec3 color = vec3(0.);
  float pass = 1.;
  float depth = 0.;
  vec3 index = floor(ro / repeatSize);
  vec3 side = step(vec3(.0), rd);
  vec3 cellStep = side * 2. - 1.;
  vec3 inv = cellStep / max(vec3(1e-5), abs(rd));
  vec3 delta = repeatSize * abs(inv);
  vec3 next = ((index + side) * repeatSize - ro) * inv;
  float ringAlong = dot(rd, torusRingPole);
  float ringInv = (ringAlong >= .0 ? 1. : -1.) / max(.0001, abs(ringAlong));
  int marchCount = detail < .5 ? 14 : 19;
  for (int i = 0; i < 19; ++i) {
    if (i >= marchCount || pass < .023 || depth > 72.) break;
    float boundary = min(next.x, min(next.y, next.z));
    vec3 local = ro - (index + .5) * repeatSize;
    float width = clamp(px * max(1., -dot(local, rd)) * .39, .0016, .18);
    float planetCoverage;
    float rim;
    float planet = torusSphereHit(local, rd, torusPlanetRadius, width, planetCoverage, rim);
    float moonCoverage;
    float moonRim;
    float moon = torusSphereHit(local - moonCenter, rd, .29, width, moonCoverage, moonRim);
    float opaque = min(planet, moon);
    float ring = -dot(local, torusRingPole) * ringInv;
    float ringAlpha = 0.;
    vec3 ringTint = vec3(0.);
    if (ring > max(.012, depth - .0003) && ring <= boundary + .0003 && abs(ringAlong) > .0001) {
      vec4 material = torusRing(local + rd * ring, min(.095, width / max(.46, abs(ringAlong))));
      float ringFog = 1. - smoothstep(13., 57., ring);
      float aspect = smoothstep(.018, .12 + min(.03, width), abs(ringAlong));
      ringAlpha = material.a * smoothstep(.018, .22, ring) * ringFog * aspect;
      ringTint = mix(vec3(.16, .15, .235), material.rgb, .18 + .82 * exp(-.023 * ring));
      if (ring < opaque) {
        color += pass * ringAlpha * ringTint;
        pass *= 1. - ringAlpha;
      }
    }
    if (opaque > max(.002, depth - .0003) && opaque <= boundary + .0003) {
      float fades = .20 + .80 * exp(-.024 * opaque);
      float visibility = 1. - smoothstep(17., 69., opaque);
      planetCoverage *= visibility;
      moonCoverage *= visibility;
      if (planet < moon) {
        vec3 normal = normalize(local + rd * planet + vec3(1e-6));
        vec3 shade = torusPlanet(normal, rd, u, width);
        color += pass * planetCoverage * mix(vec3(.089, .134, .219), shade, fades);
        pass *= 1. - planetCoverage;
      } else {
        vec3 normal = normalize(local - moonCenter + rd * moon + vec3(1e-6));
        color += pass * moonCoverage * mix(vec3(.122, .094, .146), torusMoon(normal), fades);
        pass *= 1. - moonCoverage;
      }
    }
    float center = -dot(local, rd);
    if (rim > torusPlanetRadius - width && center > depth && center < boundary && center < moon) {
      float halo = exp(-max(.0, rim - torusPlanetRadius) / (.026 + .35 * width));
      color += pass * halo * vec3(.06, .23, .42) * (1. - planetCoverage) * (1. - smoothstep(18., 66., center));
    }
    if (ring >= opaque && ringAlpha > .0) {
      color += pass * ringAlpha * ringTint;
      pass *= 1. - ringAlpha;
    }
    vec3 crossing = step(next, vec3(boundary + .00003));
    index += crossing * cellStep;
    next += crossing * delta;
    depth = boundary;
  }
  return color + pass * background;
}
