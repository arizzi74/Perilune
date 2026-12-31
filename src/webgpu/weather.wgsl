struct Weather {
    time: f32,
    step: f32,
    radius: f32,
    profile: f32,
    seed: f32,
    reset: f32,
    visibility: f32,
    _pad: f32,
    storm: vec4f,
}

@group(0) @binding(0) var<uniform> weather: Weather;
@group(0) @binding(1) var airSampler: sampler;
@group(0) @binding(2) var previous: texture_2d<f32>;
@group(0) @binding(3) var next: texture_storage_2d<rgba16float, write>;

const pi = 3.14159265359;
const tau = 6.28318530718;
const day = 86400.;

fn square(x: f32) -> f32 {
    return x * x;
}

fn gaussian(x: f32) -> f32 {
    return exp(-square(x));
}

fn parallel(u: f32) -> vec2f {
    return vec2f(cos(tau * u), sin(tau * u));
}

// At a pole the meridian continues on the opposite side of the globe.
fn globe(uv: vec2f) -> vec2f {
    let v = 2. * fract(uv.y * .5);
    return vec2f(fract(uv.x + select(0., .5, v > 1.)), min(v, 2. - v));
}

// Jet speeds in m/s match the profiles used by the orbital weather shader.
// Jupiter's belts and zones contain oppositely directed cloud-top jets.
// https://science.nasa.gov/photojournal/jets-at-jupiter/
fn jet(lat: f32, profile: i32) -> f32 {
    let a = abs(lat);
    switch profile {
        case -1: {
            return -9. - 5. * cos(lat * 13.) + 43. * gaussian((a - .72) * 4.3) -
                12. * gaussian((a - 1.34) * 6.);
        }
        case 0: {
            return 98. * gaussian(a / .164) + 48. * gaussian((a - .13) / .048) -
                66. * gaussian((a - .31) / .048) +
                (58. * sin(a * 35. - 1.4) + 27. * sin(lat * 63. + .5)) * smoothstep(.25, .55, a);
        }
        case 1: { return 408. * gaussian(a / .31) + 73. * cos(lat * 26.) + 34. * sin(lat * 55.); }
        case 2: { return -79. + 305. * smoothstep(.27, .97, a) + 21. * sin(18. * a); }
        case 3: { return -386. + 691. * smoothstep(.14, 1.11, a) + 81. * sin(14. * a); }
        case 4: { return 2850. * gaussian(a / .61) + 361. * cos(11. * lat); }
        case 9: { return 92. * cos(lat * 24. + .57) + 57. * sin(lat * 53.) + 37. * cos(11. * lat); }
        case 10: { return 2070. * gaussian(a / .68) + 344. * cos(17. * lat); }
        case 11: { return 253. * gaussian(a / .31) + 83. * sin(lat * 26.) + 51. * cos(lat * 43.); }
        default: {
            let k = f32(profile) - 4.;
            return 248. * cos(lat * (9. + k) + k * .35) +
                87. * sin(lat * (24. + k * 3.)) + 147. * gaussian(a / .26);
        }
    }
}

fn stormCoords(uv: vec2f, center: vec2f, axes: vec2f) -> vec2f {
    return vec2f(fract(uv.x - center.x + .5) - .5, uv.y - center.y) / axes;
}

fn vortex(uv: vec2f, center: vec2f, axes: vec2f, rate: f32) -> vec2f {
    let p = stormCoords(uv, center, axes);
    let r2 = dot(p, p);
    let decay = (1. - smoothstep(.85, 3.6, r2)) / (1. + 1.45 * r2);
    return vec2f(-p.y, p.x) * axes * (rate * decay);
}

fn cycloneCenter(center: vec2f, time: f32) -> vec2f {
    return center + vec2f(-.0052 * sin(.78 * time), .0032 * sin(1.58 * time));
}

fn velocity(uv: vec2f, time: f32, profile: i32) -> vec2f {
    let lat = pi * (uv.y - .5);
    let c = max(.26, cos(lat));
    let polarFalloff = 1. - smoothstep(1.24, 1.57, abs(lat));
    let circle = parallel(uv.x);
    let wave = dot(circle, vec2f(2.7, 4.8));
    let turn = day / (tau * weather.radius);
    var flow = vec2f(jet(lat, profile) * turn / c, .0017 * sin(lat * 22. + wave - time * .24));
    if profile == -1 {
        flow.y *= 1.7;
        flow += vortex(uv, cycloneCenter(vec2f(.6727778, .581667), time), vec2f(.014, .022), -5.4);
        flow += vortex(uv, cycloneCenter(vec2f(.348333, .6125), time), vec2f(.016, .023), -5.4);
        flow += vortex(uv, cycloneCenter(vec2f(.89111, .584), time), vec2f(.016, .022), -5.4);
        flow += vortex(uv, cycloneCenter(vec2f(.735833, .4125), time), vec2f(.014, .02), 5.4);
    } else if profile == 0 && weather.storm.z == 0. {
        let red = vec2f(.3697, .3848);
        let spot = stormCoords(uv, red, vec2f(.033, .043));
        flow *= smoothstep(.85, 2.2, length(spot));
        flow += vortex(uv, red, vec2f(.033, .043), 2.16);
        flow += vortex(uv, vec2f(.4545, .388), vec2f(.018, .021), -2.35);
        flow += vortex(uv, vec2f(.686, .307), vec2f(.013, .020), 1.85);
    } else if weather.storm.z > 0. {
        let axes = weather.storm.z * vec2f(1., 1.36);
        let side = select(-1., 1., weather.storm.y > .5);
        flow += vortex(uv, weather.storm.xy, axes, 1.91 * side);
        flow += vortex(uv, weather.storm.xy + axes * vec2f(1.37, .79 * side), axes * .54, -2.76 * side);
    } else {
        let latA = select(.34, .68, profile == 1);
        let latB = select(.65, .38, profile == 3);
        let u = .08 + fract(weather.seed * .017) * .44;
        let a = vec2f(u + time * turn * jet(pi * (latA - .5), profile), latA);
        let b = vec2f(u + .31 + time * turn * jet(pi * (latB - .5), profile), latB);
        flow += vortex(uv, a, vec2f(.028, .028), 1.45);
        flow += vortex(uv, b, vec2f(.019, .025), -2.);
    }
    return flow * polarFalloff;
}

fn hash(p: vec3f) -> f32 {
    var q = fract(p * vec3f(.1031, .11369, .13787));
    q += dot(q, q.yzx + vec3f(19.19));
    return fract((q.x + q.y) * q.z);
}

fn noise(p: vec3f) -> f32 {
    let i = floor(p);
    let d = fract(p);
    let f = d * d * (3. - 2. * d);
    let a = mix(hash(i), hash(i + vec3f(1., 0., 0.)), f.x);
    let b = mix(hash(i + vec3f(0., 1., 0.)), hash(i + vec3f(1., 1., 0.)), f.x);
    let c = mix(hash(i + vec3f(0., 0., 1.)), hash(i + vec3f(1., 0., 1.)), f.x);
    let e = mix(hash(i + vec3f(0., 1., 1.)), hash(i + vec3f(1., 1., 1.)), f.x);
    return mix(mix(a, b, f.y), mix(c, e, f.y), f.z);
}

// A sinking eye, raised eyewall, and outward trailing rainbands. The cloud
// photograph and the existing tropical storm shader still supply the base.
// https://www.noaa.gov/jetstream/tropical/tropical-cyclone-introduction/tropical-cyclone-structure
fn rainbands(uv: vec2f, center: vec2f, time: f32) -> f32 {
    let signHemisphere = select(1., -1., center.y < .5);
    let p = stormCoords(uv, cycloneCenter(center, time), vec2f(.015, .023));
    let r = length(p);
    if r >= 1.4 { return 0.; }
    let azimuth = atan2(p.y * signHemisphere, p.x + 1.e-7);
    let spiral = sin(3. * azimuth + 6.2 * log(r + .17) - time * 10.1);
    let eye = gaussian(r * 15.);
    let wall = gaussian((r - .15) * 14.);
    return (.27 * wall - .42 * eye + .16 * spiral * smoothstep(.08, .31, r)) *
        (1. - smoothstep(.57, 1.4, r));
}

fn forcing(uv: vec2f, profile: i32) -> vec3f {
    let time = weather.time;
    let lat = pi * (uv.y - .5);
    let ring = parallel(uv.x) * cos(lat);
    let sphere = vec3f(ring.x, sin(lat), ring.y);
    let bands = select(vec3f(1., 2.96, 1.), vec3f(1.), profile == -1);
    let offset = vec3f(.47, 1.33, .71) * weather.seed;
    let base = noise(sphere * bands * 11. + offset + .34 * vec3f(sin(.53 * time), cos(.47 * time), sin(.31 * time))) - .5;
    let parcels = noise(sphere * bands * 27. + offset.zxy + 1.27 * base) - .5;
    let wisps = noise(sphere * bands * 62. + offset.yzx + vec3f(1.84 * parcels, 2.91 * base, 1.27 * parcels)) - .5;
    var cloud = .59 * base + .37 * parcels + .24 * wisps;
    if profile == -1 {
        cloud += rainbands(uv, vec2f(.6727778, .581667), time);
        cloud += rainbands(uv, vec2f(.348333, .6125), time);
        cloud += rainbands(uv, vec2f(.89111, .584), time);
        cloud += rainbands(uv, vec2f(.735833, .4125), time);
    } else {
        let shear = min(1., abs(jet(lat + .013, profile) - jet(lat - .013, profile)) * .016);
        let billow = sin(lat * 83. + 6.5 * parcels + 3.2 * base);
        cloud += .17 * shear * billow;
    }
    let filament = .53 * parcels + .64 * wisps + .13 * base;
    let loft = .39 * base + .55 * wisps - .28 * parcels;
    return clamp(vec3f(cloud, filament, loft), vec3f(-.49), vec3f(.49)) + .5;
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(next);
    if any(id.xy >= size) { return; }
    let uv = (vec2f(id.xy) + .5) / vec2f(size);
    let profile = i32(weather.profile);
    var cloud = forcing(uv, profile);
    if weather.reset < .5 {
        // Trace the midpoint first to keep streamlines curved on fast steps.
        let midpoint = globe(uv - velocity(uv, weather.time, profile) * (.5 * weather.step));
        let flow = velocity(midpoint, weather.time - .5 * weather.step, profile);
        let depthUV = globe(uv - flow * weather.step);
        let highUV = globe(uv - vec2f(flow.x * 1.36, flow.y - .0015 * sin(tau * uv.x)) * weather.step);
        let deck = textureSampleLevel(previous, airSampler, depthUV, 0.).rg;
        let cirrus = textureSampleLevel(previous, airSampler, highUV, 0.).b;
        let renewal = 1. - exp(-weather.step * vec3f(1.35, 2.6, 3.22));
        cloud = mix(vec3f(deck, cirrus), cloud, renewal);
    }
    textureStore(next, vec2i(id.xy), vec4f(cloud, weather.visibility));
}
