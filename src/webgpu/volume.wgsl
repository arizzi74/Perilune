@group(0) @binding(0) var filtered: sampler;
@group(0) @binding(1) var source: texture_3d<f32>;
@group(0) @binding(2) var field: texture_storage_3d<rgba8unorm, write>;

fn tile(p: vec3i, period: i32) -> vec3u {
    let n = vec3i(period);
    return vec3u((p % n + n) % n);
}

fn hash(p: vec3u) -> vec3f {
    var v = p * vec3u(1597334677u, 3812015801u, 2798796415u) +
        vec3u(115792089u, 2791646701u, 411295861u);
    v ^= v.yzx >> vec3u(11u, 14u, 17u);
    v += v.zxy * 1540483477u;
    v ^= v >> vec3u(16u);
    return vec3f(v & vec3u(0xffffffu)) * (1. / 16777216.);
}

fn turbulence(uv: vec3f, period: i32) -> f32 {
    let p = uv * f32(period);
    let i = vec3i(floor(p));
    let f = fract(p);
    let u = f * f * (3. - 2. * f);
    let a = mix(hash(tile(i, period)).x, hash(tile(i + vec3i(1, 0, 0), period)).x, u.x);
    let b = mix(hash(tile(i + vec3i(0, 1, 0), period)).x, hash(tile(i + vec3i(1, 1, 0), period)).x, u.x);
    let c = mix(hash(tile(i + vec3i(0, 0, 1), period)).x, hash(tile(i + vec3i(1, 0, 1), period)).x, u.x);
    let d = mix(hash(tile(i + vec3i(0, 1, 1), period)).x, hash(tile(i + vec3i(1, 1, 1), period)).x, u.x);
    return mix(mix(a, b, u.y), mix(c, d, u.y), u.z);
}

fn cells(uv: vec3f, period: i32) -> vec2f {
    let p = uv * f32(period);
    let origin = vec3i(floor(p));
    let f = fract(p);
    var first = 8.;
    var second = 8.;
    for (var z = -1; z <= 1; z++) {
        for (var y = -1; y <= 1; y++) {
            for (var x = -1; x <= 1; x++) {
                let offset = vec3i(x, y, z);
                let random = hash(tile(origin + offset, period));
                let d = vec3f(offset) + .09 + .82 * random - f;
                let distance = dot(d, d);
                second = min(second, max(first, distance));
                first = min(first, distance);
            }
        }
    }
    return sqrt(vec2f(first, second));
}

// The first Worley distance forms round billows, and the gap to the second
// outlines the eroded channels between adjacent cells. Smaller turbulence
// breaks their surfaces while a low-frequency term keeps interiors coherent.
@compute @workgroup_size(4, 4, 4)
fn generate(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(field);
    if any(id >= size) { return; }
    let uv = (vec3f(id) + .5) / vec3f(size);
    let warp = vec3f(
        turbulence(uv + vec3f(.13, .43, .71), 7),
        turbulence(uv.yzx + vec3f(.29, .41, .47), 7),
        turbulence(uv.zxy + vec3f(.61, .22, .37), 7)
    ) - .5;
    let position = uv + .054 * warp;
    let broad = cells(position, 5);
    let medium = cells(position.yzx + vec3f(.41, .27, .16), 13);
    let fine = turbulence(position + warp * .036, 29);
    let thread = turbulence(position.zxy + warp.yzx * .027, 21);
    let billow = clamp(.5 + 1.12 * (.54 - broad.x) + .29 * (.54 - medium.x) + .21 * (thread - .5), 0., 1.);
    let edges = 1. - smoothstep(.015, .27, medium.y - medium.x);
    let erosion = clamp(.22 + .48 * edges + .36 * fine - .21 * thread, 0., 1.);
    let fibers = clamp(.5 + .55 * (fine - .5) + .42 * (thread - .5) + .32 * (.53 - medium.x), 0., 1.);
    let ambient = clamp(.5 + .67 * (.54 - broad.x) + .17 * (thread - .5), 0., 1.);
    textureStore(field, vec3i(id), vec4f(billow, erosion, fibers, ambient));
}

@compute @workgroup_size(4, 4, 4)
fn downsample(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(field);
    if any(id >= size) { return; }
    let uv = (vec3f(id) + .5) / vec3f(size);
    textureStore(field, vec3i(id), textureSampleLevel(source, filtered, uv, 0.));
}
