vec3 ergSpin(vec3 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
}

vec4 ergDisk(float r, float theta, float shift, float t, float aa) {
  float inner = 2.19;
  float edge = smoothstep(inner, inner + .22, r) * (1. - smoothstep(13., 23., r));
  if (edge < .001) return vec4(0.);
  float l = log(r / inner);
  float shear = 6.7 * t / (pow(r, 1.37) + 1.9);
  float az = theta + shear;
  vec2 seed = vec2(cos(az), sin(az));
  float flare = fbm2(seed * 3.1 + vec2(5.9 * l, -3.1 * l));
  float wave = 46. * l + 2.4 * sin(3. * theta + 6.1 * l) + 4.7 * flare;
  float lane = noise2(vec2(wave, 13. * l) + seed * 12.);
  float shearLayer = noise2(seed * 16. + vec2(34. * l, 72. * l) + 4. * lane);
  float whirl = .5 + .5 * cos(4. * az + 20. * l + 3. * flare);
  float ripples = .5 + .5 * cos(118. * l + 5. * shearLayer + 2. * whirl);
  float fine = noise2(seed * 57. + vec2(143. * l, 88. * l) + 4. * shearLayer);
  float dust = noise2(seed * 112. + vec2(240. * l, 190. * l) + 1.6 * fine);
  float detailWeight = 1. - smoothstep(.036, .168, aa);
  float wisps = mix(shearLayer, .54 * shearLayer + .21 * ripples + .18 * fine + .14 * dust, detailWeight);
  float ribbon = sat(.20 * flare + .28 * lane + .48 * wisps + .13 * whirl);
  float filament = smoothstep(.50, .79, .84 * wisps + .32 * lane);
  float ash = smoothstep(.23, .79, .66 * flare + .35 * lane + .17 * wisps);
  float hot = exp(-.78 * l) * (.71 + .42 * ribbon);
  float beaming = pow(clamp(shift, .24, 1.7), 1.22);
  vec3 deep = vec3(.41, .105, .062);
  vec3 copper = vec3(1.27, .49, .27);
  vec3 gold = vec3(1.48, .96, .64);
  vec3 cream = vec3(1.68, 1.49, 1.22);
  vec3 rgb = mix(deep, copper, sat(.21 + .43 * ribbon + .39 * ash));
  float heat = hot * beaming + .28 * filament;
  rgb = mix(rgb, gold, smoothstep(.30, .91, heat));
  rgb = mix(rgb, cream, smoothstep(.70, 1.41, heat + .17 * filament));
  float glow = (hot * (.66 + .66 * ribbon) + .11) * (.31 + .69 * beaming) * (.70 + .30 * ash);
  glow += .23 * filament * exp(-.93 * l);
  float alpha = edge * sat(.68 + .52 * ribbon) * (1. - .75 * smoothstep(4.2, 22., r));
  return vec4(rgb * glow, alpha);
}

float ergAcceleration(float invR, vec3 coeff) {
  return invR * (coeff.x + invR * (coeff.y + invR * coeff.z));
}

float ergDrag(float invR, float spin, float lambda) {
  return -spin * invR * (2. - spin * lambda * invR) / max(1. - 2. * invR + sq(spin * invR), .001);
}

vec3 ergCoronalLight(vec3 eye, vec3 ray, float t, float px) {
  float xyz = -dot(eye, ray);
  vec3 closest = eye + ray * xyz;
  float impact = length(closest);
  float halo = step(0., xyz) * exp(-abs(impact - 5.7) / 6.1);
  float dust = fbm3(closest * .44 + vec3(.03 * t, 3.8, 1.7));
  float sheath = exp(-abs(closest.y) / (1.1 + .24 * impact));
  float fine = noise3(closest * 1.24 + vec3(.09 * t, 3.8, 1.7));
  vec3 color = vec3(.27, .112, .081) * halo * sheath * (.22 + .63 * dust * fine);

  float jetNear = -dot(eye.xz, ray.xz) / max(.002, dot(ray.xz, ray.xz));
  vec3 streak = eye + ray * jetNear;
  float height = abs(streak.y);
  float width = .20 + .071 * height + 1.2 * px;
  float jetRadius = length(streak.xz);
  float plume = step(0., jetNear) * smoothstep(4.3, 7.6, height) * exp(-height / 10.);
  float drape = noise3(streak * vec3(2.9, .71, 2.9) + vec3(2., -.39 * t, 0.));
  color += vec3(.29, .20, .39) * plume * exp(-jetRadius / (2.6 * width)) * (.34 + .66 * drape);
  color += vec3(.87, .43, .28) * plume * exp(-sq(jetRadius / width)) * .61 * sq(drape);
  return color;
}

vec3 journey(vec3 rd, vec2 p, float t, float u, float px) {
  const float spin = .91;
  const vec3 axis = vec3(0., 1., 0.);
  float encounter = exp(-sq((u - .49) / .31));
  float r = 17.7 - 8.5 * encounter + .9 * u;
  float roll = .41 - .39 * u;
  float lift = .19 + .24 * sin(PI * (u + .08));
  vec3 n = normalize(vec3(.29 * sin(2.6 * (u - .44)), .029, -1.));
  n.yz = rot(lift) * n.yz;
  vec3 eye = n * r;
  vec2 lateral = helm.xy * (5.4 * helm.w);
  if (dot(lateral, lateral) > 0.) {
    vec3 translation = vec3(rot(-roll) * lateral, 0.);
    translation.yz = rot(lift) * translation.yz;
    eye += translation;
    r = length(eye);
    n = eye / r;
  }
  vec3 ray = rd;
  ray.xy = rot(-roll) * ray.xy;
  ray.yz = rot(lift) * ray.yz;

  // Backward Kerr null geodesic in the locally nonrotating observer frame.
  // Advancing the angular motion on the sphere avoids pole crossings.
  float a2 = spin * spin;
  float minor = max(.0001, length(n.xz));
  vec3 phi = cross(axis, n) / minor;
  vec3 north = cross(n, phi);
  float sigma = r * r + a2 * n.y * n.y;
  float delta = r * r - 2. * r + a2;
  float metric = sq(r * r + a2) - a2 * delta * minor * minor;
  float momentum = dot(ray, phi) * sqrt(metric / sigma);
  float energy = sqrt(sigma * delta / metric) - 2. * spin * r * minor * momentum / metric;
  float pn = dot(ray, north) * sqrt(sigma) / energy;
  float pe = momentum / energy;
  vec3 tangent = pn * north + pe * phi;
  float lambda = -minor * pe;
  float q = pn * pn + n.y * n.y * (pe * pe - a2);
  float b2 = lambda * lambda + q - a2;
  float horizon = 1. / (1. + sqrt(1. - a2));
  vec3 coeff = vec3(-b2, 3. * (sq(lambda - spin) + q), -2. * a2 * q);
  float invR = 1. / r;
  float velocity = -sqrt(sigma * delta) * dot(ray, n) / (r * r * energy);
  float h = mix(.154, .105, sat(detail * .82)) / max(1.7, sqrt(max(0., b2) + 2. * a2));
  float drag = 0.;
  float swept = 0.;
  float alpha = 1.;
  vec3 light = vec3(0.);
  bool escaped = false;
  int hits = 0;
  int steps = int(82. + 29. * min(detail, 1.) + 15. * max(0., detail - 1.));

  for (int i = 0; i < 126; i++) {
    if (i >= steps) break;
    float a1 = ergAcceleration(invR, coeff);
    float mid = invR + .5 * h * velocity + .125 * h * h * a1;
    float a2step = ergAcceleration(mid, coeff);
    float endR = invR + h * velocity + .5 * h * h * a2step;
    float a3 = ergAcceleration(endR, coeff);
    float next = invR + h * velocity + h * h * (a1 + 2. * a2step) / 6.;
    velocity += h * (a1 + 4. * a2step + a3) / 6.;
    float part = next >= horizon ? (horizon - invR) / max(.00001, next - invR)
      : next <= 0. ? invR / max(.00001, invR - next) : 1.;
    float dt = h * part;
    float stop = clamp(next, 0., horizon * .999);
    float oldDrag = drag;
    drag += dt * (ergDrag(invR, spin, lambda) + 4. * ergDrag(.5 * (invR + stop), spin, lambda)
      + ergDrag(stop, spin, lambda)) / 6.;

    vec3 last = n;
    tangent += .5 * dt * a2 * n.y * (axis - n * n.y);
    float speed = length(tangent);
    float arc = speed * dt;
    float c = cos(arc), s = sin(arc);
    n = normalize(n * c + tangent * (s / max(speed, .000001)));
    tangent = tangent * c - last * (speed * s);
    tangent += .5 * dt * a2 * n.y * (axis - n * n.y);
    swept += arc;

    if (last.y * n.y < 0. && hits < 4) {
      float slice = last.y / (last.y - n.y);
      float radius = 1. / max(.000001, mix(invR, stop, slice));
      if (radius > 2.19 && radius < 23.) {
        vec3 point = mix(last, n, slice);
        float angle = atan(point.z + .000001, point.x) - mix(oldDrag, drag, slice);
        float orbital = inversesqrt(radius * radius * radius);
        float shift = sqrt(max(0., 1. - 3. / radius + 2. * spin * orbital))
          / (energy * max(.0001, 1. + (spin - lambda) * orbital));
        vec4 disk = ergDisk(radius, angle, shift, t, px * radius);
        light += alpha * disk.rgb * disk.a;
        alpha *= 1. - disk.a;
        hits++;
      }
    }
    invR = next;
    if (invR >= horizon || alpha < .012) break;
    if (invR <= 0.) { escaped = true; break; }
  }

  vec3 backdrop = vec3(.0017, .0011, .0032);
  if (escaped) {
    vec3 d = normalize(ergSpin(n, drag));
    float violet = noise3(d * 4. + vec3(3., 1., 0.));
    float veil = exp(-8. * sq(d.y + .47 * d.x + .26));
    backdrop = .69 * cosmos(d) + vec3(.13, .045, .116) * veil * sq(violet);
  }
  float photon = smoothstep(4.67, 8.8, swept);
  light += vec3(.86, .32, .15) * photon * (.19 + .38 * alpha);
  light += vec3(1.3, .89, .58) * exp(-abs(swept - 6.5) / .52) * (.16 + .16 * alpha);
  return light + alpha * backdrop + ergCoronalLight(eye, ray, t, px);
}
