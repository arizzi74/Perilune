struct SightLine {
    origin: vec3f,
    plateScale: f32,
    bins: u32,
}

@group(0) @binding(0) var repeating: sampler;
@group(0) @binding(1) var randomField: texture_2d<f32>;
@group(0) @binding(2) var linear: sampler;
@group(0) @binding(3) var diskPlate: texture_2d<f32>;
@group(0) @binding(4) var<uniform> sight: SightLine;
@group(0) @binding(5) var destination: texture_storage_2d<rgba8unorm, write>;

const pi = 3.14159265359;

fn sq(x: f32) -> f32 { return x * x; }

fn fog(p: vec2f) -> f32 {
    let a = floor(p);
    let b = fract(p);
    return textureSampleLevel(randomField, repeating, (a + .5 + b * b * (3. - 2. * b)) / 256., 0.).r;
}

fn turbulent(p: vec2f) -> f32 {
    var position = p;
    var weight = .51;
    var value = 0.;
    let turn = mat2x2f(vec2f(1.63, 1.31), vec2f(-1.31, 1.63));
    for (var i = 0; i < 7; i++) {
        value += weight * fog(position);
        position = turn * position + vec2f(4.2, -1.7);
        weight *= .51;
    }
    return value;
}

// Intrinsic surface light and dust from the same spiral density model as
// the navigational chart. The sight-line pass adds the vertical structure.
@compute @workgroup_size(8, 8)
fn paint(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(destination);
    if any(id.xy >= size) { return; }
    let coord = (vec2f(id.xy) + .5) / vec2f(size);
    let p = (coord - .5) * 111.;
    let r = length(p);
    let angle = atan2(p.y, p.x);
    let arm = angle - (.46 + 3.68 * log(max(.45, r / 9.2)) + .09 * sin(r * .39));
    let q = vec2f(cos(arm), sin(arm)) * r;
    let a = turbulent(.32 * q + vec2f(.17, 4.0));
    let b = turbulent(.73 * p + vec2f(a * 2.7, a * .73));
    let g = turbulent(q * 1.36 + p * .42 + vec2f(a * .66, b * 1.5));
    let grain = turbulent(p * 7.9 + vec2f(2.4 * g, 2.1 * b));
    let phase = arm + .157 * (a - .5) + .26 * (b - .5) + .077 * (g - .5) + .058 * sin(angle * 3. + r * .32);
    let h = sin(phase * 2.);
    let strength = .72 + .28 * cos(phase * 2.);
    let onset = smoothstep(5.5, 12., r);
    let edge = 1. - smoothstep(42., 52.8, r + 4. * (b - .5) + 1.4 * (g - .5));
    let band = exp(-sq(3.12 * h)) * onset;
    let lane = exp(-sq(8.7 * sin(phase * 2. - .154))) * onset;
    let spur = exp(-sq((p.x - 26. - .16 * p.y + .87 * (a - .5)) / 1.3) - sq(p.y / 6.8));
    let armWeight = strength * band + .48 * spur;
    let wide = exp(-sq(1.35 * h)) * onset * strength + .15 * spur;
    let structure = max(0., 2.05 * a + 1.66 * b + .74 * g + .47 * grain - 1.6);
    let density = (.11 + .53 * wide + .79 * armWeight) * structure * exp(-r * .027);
    let old = vec3f(.98, .65, .38) * exp(-r * .094) * (.76 + .31 * a);
    let sheen = mix(vec3f(.48, .41, 1.36), vec3f(.48, .97, 1.44), smoothstep(.2, .8, g));
    let bright = pow(max(0., 1.54 * g + .73 * b + grain * .39 - .7), 3.);
    let hii = smoothstep(.57, .84, .48 * a + .35 * b + .17 * grain) * pow(g * 1.62, 3.);
    let radiance = sheen * density + .45 * vec3f(.71, .64, .85) * armWeight * exp(-r * .022) * (.5 + grain)
        + vec3f(.53, .68, 1.) * armWeight * exp(-r * .026) * bright
        + vec3f(1.38, .165, .49) * armWeight * hii * 1.14;
    let dust = clamp(.065 + .48 * lane + .33 * wide + .58 * (.75 - g) + .3 * (.5 - b), 0., 1.);
    let medium = vec3f(.14, .20, .4) + .48 * vec3f(.63, .56, .94) * wide;
    let source = (old + .32 * medium * exp(-r * .028) + radiance) * (1. + .27 * (grain - .58));
    textureStore(destination, vec2i(id.xy), vec4f(sqrt(clamp(source * .68 * edge, vec3f(0.), vec3f(1.))), dust * edge));
}

fn cloud(p: vec3f) -> vec2f {
    let i = floor(p);
    var u = fract(p);
    u = u * u * (3. - 2. * u);
    let a = i.xy + u.xy + vec2f(37., 17.) * i.z;
    let low = textureSampleLevel(randomField, repeating, (a + .5) / 256., 0.).rg;
    let high = textureSampleLevel(randomField, repeating, (a + vec2f(37.5, 17.5)) / 256., 0.).rg;
    return mix(low, high, u.z);
}

// Galactic axes are outward from the centre, north, and longitude 90°.
// Pack latitudes near the disk into more rows. stellar.frag inverts this
// exact mapping before using the density to modulate unresolved stars.
@compute @workgroup_size(8, 8)
fn integrate(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(destination);
    if any(id.xy >= size) { return; }
    let coord = (vec2f(id.xy) + .5) / vec2f(size);
    let lon = (.5 - coord.x) * (2. * pi);
    let y = 2. * coord.y - 1.;
    let lat = y * (.25 + .75 * abs(y)) * (.5 * pi);
    let ray = vec3f(-cos(lon) * cos(lat), sin(lat), sin(lon) * cos(lat));
    let origin = sight.origin;
    let a = max(1.e-7, dot(ray.xz, ray.xz));
    let b = dot(origin.xz, ray.xz);
    let outside = dot(origin.xz, origin.xz) - sq(53.);
    var end = (sqrt(max(0., b * b - a * outside)) - b) / a;
    var start = 0.;
    if abs(ray.y) > .00001 {
        let slab = sign(ray.y) * 6.;
        start = max(start, (-slab - origin.y) / ray.y);
        end = min(end, (slab - origin.y) / ray.y);
    }
    if end <= start {
        textureStore(destination, vec2i(id.xy), vec4f(0.));
        return;
    }
    let wind = origin * vec3f(3.21, 6.1, 3.21) + vec3f(71.1, 2.4, 28.7);
    let sky = wind + ray * vec3f(9.2, 15.7, 9.2);
    let drift = cloud(sky);
    let wisp = cloud(sky * 2.35 + drift.xyx * 2.15);
    let knot = cloud(sky * 5.87 + vec3f(wisp, drift.y) * 2.65);
    let filaments = cloud(sky * 13.8 + vec3f(knot, drift.y) * 2.5);
    let complexity = .40 * drift + .31 * wisp + .19 * knot + .10 * filaments;
    let porosity = mix(.14, 2.93, smoothstep(.316, .694, complexity.x));
    let ripple = dot(complexity - .5, vec2f(.17, .8));
    var sum = vec3f(0.);
    var through = vec3f(1.);
    var rich = 0.;
    var distance = start;
    let reddening = vec3f(.695, 1., 1.43);
    for (var i = 1u; i <= sight.bins; i++) {
        let u = f32(i) / f32(sight.bins);
        let farther = mix(start, end, u * (.08 + .92 * u));
        let span = farther - distance;
        let p = origin + ray * (.5 * (distance + farther));
        distance = farther;
        let r = length(p.xz);
        let h = .159 + .62 * exp(-sq(r / 6.4)) + .07 * sq(r / 51.2);
        let width = sqrt(h * h + sq(.17 * ray.y * span));
        let e = exp(-abs(p.y) / width);
        let thin = .159 / width * 4. * e / sq(1. + e);
        let thick = exp(-abs(p.y) / .89);
        let lod = log2(max(1., .126 * length(ray.xz) * span * sight.plateScale));
        let sheet = textureSampleLevel(diskPlate, linear, p.xz / 111. + .5, lod);
        let wisps = cloud(p * vec3f(1.43, 4.7, 1.43) + vec3f(11.37, 8.39, 41.2));
        let grain = wisps.x + .42 * wisps.y - .71;
        let clump = clamp(.94 + 1.52 * grain, .16, 2.4);
        let lane = p.y - .14 * (wisps.y - .5) - ripple * min(1., distance * .66);
        let lift = exp(-abs(lane) / (.67 * width + .048));
        let tau = lift * span * clump * porosity * (.045 + .15 * sheet.a + .78 * sheet.a * sheet.a);
        let attenuate = exp(-.5 * tau * reddening);
        through *= attenuate;
        let young = sheet.rgb * sheet.rgb * (thin * (1.31 + 1.19 * wisps.y));
        var old = vec3f(1., .745, .553) * thick * (.084 * exp(-r * .056));
        let bar = vec2f(dot(p.xz, vec2f(.896, .444)), dot(p.xz, vec2f(-.444, .896)));
        let center = length(p * vec3f(1., 1.52, 1.));
        let body = exp(-sq(bar.x / 7.9) - sq(bar.y / 2.35) - sq(p.y / 1.46));
        let bulge = exp(-sq(center / 2.65));
        old += vec3f(1., .70, .47) * (.56 * body + .98 * bulge);
        old += vec3f(1., .85, .64) * 2.7 * exp(-center * .92);
        let light = (old + young) * through * span;
        sum += light;
        rich += dot(light, vec3f(.265, .616, .119));
        through *= attenuate;
    }
    let clusters = .59 + .84 * smoothstep(.26, .73, complexity.y);
    let radiance = .62 * (1. - exp(-sum * (.116 * clusters)));
    let stars = 1. - exp(-rich * clusters * .29);
    textureStore(destination, vec2i(id.xy), vec4f(sqrt(max(radiance, vec3f(0.))), stars));
}

@compute @workgroup_size(8, 8)
fn downsample(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(destination);
    if any(id.xy >= size) { return; }
    let coord = (vec2f(id.xy) + .5) / vec2f(size);
    textureStore(destination, vec2i(id.xy), textureSampleLevel(diskPlate, linear, coord, 0.));
}
