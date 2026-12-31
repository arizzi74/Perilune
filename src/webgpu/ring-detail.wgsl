struct RingCamera {
    projection: mat4x4f,
    view: mat4x4f,
    sun: vec4f,
    orbit: vec4f,
    pixels: vec4f,
    dispatch: vec4u,
}

struct OrbitRow {
    distances: vec4f,
    phase: vec4f,
    address: vec4u,
}

struct Ice {
    center: vec4f,
    shape: vec4f,
}

struct DrawArguments {
    vertices: u32,
    instances: atomic<u32>,
    firstVertex: u32,
    firstInstance: u32,
}

@group(0) @binding(0) var<uniform> camera: RingCamera;
@group(0) @binding(1) var<storage, read> orbits: array<OrbitRow>;
@group(0) @binding(2) var<storage, read_write> output: array<Ice>;
@group(0) @binding(3) var<storage, read_write> draw: DrawArguments;
@group(0) @binding(4) var<storage, read> particles: array<Ice>;

fn mixBits(value: u32) -> u32 {
    var hash = value;
    hash = (hash ^ (hash >> 16u)) * 0x7feb352du;
    hash = (hash ^ (hash >> 15u)) * 0x846ca68bu;
    return hash ^ (hash >> 16u);
}

fn rand(value: u32) -> f32 {
    return f32(value & 0x00ffffffu) * (1. / 16777216.);
}

// Every cell keeps its orbit and phase as the ship recasts the nearby
// window. The long wakes represent many icy grains in a single draw.
@compute @workgroup_size(8, 8)
fn compact(@builtin(global_invocation_id) id: vec3u) {
    if id.y >= camera.dispatch.x { return; }
    let row = orbits[id.y];
    if id.x >= row.address.w { return; }
    let shift = i32(id.x) - i32(row.address.w / 2u);
    let absolute = i32(row.address.y) + shift;
    let count = i32(row.address.z);
    let cell = u32((absolute % count + count) % count);
    let key = mixBits(row.address.x ^ (cell * 0x8bef5cedu));
    let large = row.phase.w > .5;
    let density = row.phase.z * select(.79, .84, large);
    if rand(key) > density { return; }

    let kind = mixBits(key + 0x9e3779b9u);
    let detail = mixBits(kind + 0x56b19d55u);
    let along = (f32(shift) - row.distances.z + .08 + .84 * rand(kind)) * row.distances.y;
    let radial = row.distances.x - .5 * along * along / camera.orbit.y;
    let vertical = 4.35 * (row.phase.x * (2. * rand(detail) - 1.) +
        row.phase.y * (2. * rand(mixBits(detail + 0x38b337bbu)) - 1.)) - camera.orbit.x;
    let anchor = vec3f(radial, vertical, along);
    let distance = length(anchor);
    let extent = row.distances.w;
    let abundance = (1. - smoothstep(.66 * extent, extent, distance)) *
        smoothstep(select(62., 185., large), select(126., 510., large), distance) * camera.orbit.z;
    if abundance < .004 { return; }

    let view = (camera.view * vec4f(anchor, 0.)).xyz;
    if view.z >= -20. { return; }
    let clip = camera.projection * vec4f(view, 1.);
    let margin = vec2f(1.) + camera.pixels.xy * 26.;
    if any(abs(clip.xy) > margin * clip.w) || clip.z < 0. || clip.z >= clip.w { return; }

    let form = rand(mixBits(detail + 0x833e1849u));
    let wake = large && row.phase.z > .48 && form < .16 + .34 * row.phase.z;
    let size = rand(mixBits(kind + 0x99a6aebdu));
    var radius = select(.31 + 1.51 * size * size, .92 + 5.2 * size * size, large);
    if wake { radius = 15. + 25. * size; }
    let tint = rand(mixBits(key + 0x6eed0e9du));
    let index = atomicAdd(&draw.instances, 1u);
    output[index] = Ice(vec4f(view, radius), vec4f(tint, abundance, select(0., 1., wake), row.phase.z));
}

struct IceVertex {
    @builtin(position) clip: vec4f,
    @location(0) point: vec2f,
    @location(1) @interpolate(flat) phase: vec4f,
    @location(2) @interpolate(flat) light: vec3f,
}

@vertex
fn billboard(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> IceVertex {
    let ice = particles[index];
    let center = ice.center.xyz;
    let radius = ice.center.w;
    let corners = array<vec2f, 6>(vec2f(-1., -1.), vec2f(1., -1.), vec2f(-1., 1.),
        vec2f(-1., 1.), vec2f(1., -1.), vec2f(1., 1.));
    let p = corners[vertex];
    let wake = ice.shape.z > .5;
    var clip = camera.projection * vec4f(center, 1.);
    let pixel = radius * camera.pixels.z / -center.z;
    var stretch = vec2f(max(.58, pixel));
    var coverage = min(1., pixel * pixel / (stretch.x * stretch.y));
    var axis = vec2f(1., 0.);
    if wake {
        // Cassini occultations show elongated clumps canted roughly 20°
        // to the azimuth. Preserve the projected direction at any camera roll.
        // https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2005GL025163
        let projected = (camera.view * vec4f(.342, 0., .940, 0.)).xy;
        axis = normalize(projected + vec2f(.00001, 0.));
        stretch = clamp(vec2f(pixel * max(.18, length(projected)), pixel * (.16 + .18 * abs(camera.orbit.x) / 850.)),
            vec2f(.62), vec2f(25., 8.));
        coverage = min(1., .30 * pixel * pixel / (stretch.x * stretch.y));
    }
    let out = axis * p.x * stretch.x + vec2f(-axis.y, axis.x) * p.y * stretch.y;
    clip.x += out.x * camera.pixels.x * clip.w;
    clip.y += out.y * camera.pixels.y * clip.w;
    let facing = normalize(-center);
    return IceVertex(clip, p, vec4f(ice.shape.x, ice.shape.y * coverage, ice.shape.zw), facing);
}

@fragment
fn sparkle(vertex: IceVertex) -> @location(0) vec4f {
    let p = vertex.point;
    let seed = vertex.phase.x;
    let waking = vertex.phase.z > .5;
    let wet = vertex.phase.w;
    let stellar = camera.sun.w;
    let face = vertex.light;
    let tint = mix(vec3f(.68, .80, .96), vec3f(1., .96, .82), seed);
    let forward = max(0., dot(-face, camera.sun.xyz));
    var opacity = vertex.phase.y;
    var light = vec3f(0.);
    if waking {
        let q = vec2f(p.x, p.y + .16 * sin(7.7 * p.x + 23. * seed));
        let r = dot(q, q);
        let streaks = .69 + .19 * sin(19. * p.y + 5.2 * p.x + 72. * seed) +
            .13 * sin(31. * p.x - 11. * p.y + 47. * seed);
        opacity *= (1. - smoothstep(.20, 1., r)) * streaks * (.13 + .22 * wet);
        let filament = 1. - .43 * smoothstep(-.45, .38, q.y);
        light = tint * (.17 + stellar * (.46 * filament + .29 * pow(forward, 8.)));
    } else {
        let r = dot(p, p);
        let jag = .062 * sin(18. * seed + 9. * p.x) + .075 * cos(13. * p.y + 71. * seed);
        opacity *= (1. - smoothstep(.40, .97, r + jag)) * (.34 + .35 * seed);
        let normal = normalize(vec3f(p, sqrt(max(.045, 1. - r))));
        let lambert = max(0., dot(normal, camera.sun.xyz));
        let glint = pow(max(0., dot(reflect(-camera.sun.xyz, normal), face)), 28.);
        light = tint * (.17 + stellar * (.20 + .61 * lambert + .48 * glint + .31 * pow(forward, 10.)));
    }
    return vec4f(light * opacity, opacity);
}
