import { preprocess } from '@shaderfrog/glsl-parser/preprocessor/index.js'
import { parseWgsl, translate, validate } from 'naga-wasm'

const identifier = '[A-Za-z_][A-Za-z_0-9]*'
const precision = '(?:(?:lowp|mediump|highp)\\s+)?'
const declaration = new RegExp(
  `(?:\\blayout\\s*\\(([^()]*)\\)\\s*)?(?:\\b((?:(?:flat|smooth|noperspective|centroid|sample)\\s+)+))?\\b(uniform|attribute|in|out|varying)\\s+${precision}(${identifier})\\s+([^;{}]+);`,
  'g'
)
const builtInAttributes = {
  position: 'vec3', normal: 'vec3', uv: 'vec2', uv1: 'vec2', uv2: 'vec2',
  uv3: 'vec2', tangent: 'vec4', color: 'vec3', instanceMatrix: 'mat4',
  instanceColor: 'vec3', skinIndex: 'vec4', skinWeight: 'vec4'
}
const builtInUniforms = {
  modelMatrix: 'mat4', modelViewMatrix: 'mat4', projectionMatrix: 'mat4',
  viewMatrix: 'mat4', normalMatrix: 'mat3', cameraPosition: 'vec3',
  isOrthographic: 'bool'
}
const textureType = /^(i|u)?sampler(2DArray|2D|3D|Cube)$/
const textureCalls = new Set([
  'texture', 'texture2D', 'textureCube', 'textureGrad', 'textureLod', 'textureSize',
  'texelFetch', 'texelFetchOffset', 'textureProj', 'textureOffset', 'textureGradOffset',
  'textureLodOffset', 'textureQueryLevels', 'textureGather', 'textureGatherOffset'
])
const alignTo = (value, alignment) => Math.ceil(value / alignment) * alignment

function preprocessStage(source, defines, includes, stack = []) {
  source = source.replace(/^\s*#\s*include\s+[<"]([^>"]+)[>"]\s*$/gm, (_, name) => {
    if (stack.includes(name)) throw new Error(`Circular GLSL include ${[...stack, name].join(' -> ')}`)
    if (includes[name] === undefined) throw new Error(`Missing GLSL include ${name}`)
    return preprocessStage(includes[name], defines, includes, [...stack, name])
  })
  if (stack.length) return source
  const prefix = Object.entries(defines)
    .filter(([, value]) => value !== false)
    .map(([name, value]) => `#define ${name} ${value === true ? 1 : value}`).join('\n')
  return preprocess(`${prefix}\n${source.replace(/^\s*#\s*(?:version|extension)[^\n]*/gm, '')}\n`)
}

function addDeclaration(map, name, type, count, array = count > 1, qualifiers = '', location = undefined) {
  const preceding = map.get(name)
  if (preceding && (preceding.type !== type || preceding.count !== count || preceding.array !== array)) {
    throw new Error(`Conflicting GLSL declarations for ${name}`)
  }
  map.set(name, { name, type, count, array, qualifiers, location })
}

function readDeclarations(source, stage, overrides) {
  const state = { uniforms: new Map(), textures: new Map(), attributes: new Map(), varyings: new Map(), outputs: new Map() }
  // Restrict declaration matching to global scope, preserving function out/in parameters.
  let braceDepth = 0
  let parenthesisDepth = 0
  let previousOffset = 0
  source = source.replace(declaration, (match, layout, interpolation, qualifier, type, names, index, input) => {
    for (const token of input.slice(previousOffset, index).match(/[{}()]/g) ?? []) {
      if (token === '{') braceDepth++
      if (token === '}') braceDepth--
      if (token === '(') parenthesisDepth++
      if (token === ')') parenthesisDepth--
    }
    previousOffset = index
    if (braceDepth || parenthesisDepth || names.includes(')')) return match
    const kind = qualifier === 'uniform' ? (textureType.test(type) ? 'textures' : 'uniforms')
      : qualifier === 'varying' ? 'varyings'
      : stage === 'vertex' ? (qualifier === 'out' ? 'varyings' : 'attributes')
      : qualifier === 'in' ? 'varyings' : 'outputs'
    for (const part of names.split(',')) {
      const match = part.trim().match(new RegExp(`^(${identifier})(?:\\s*\\[\\s*(\\d+)\\s*\\])?$`))
      if (!match) throw new Error(`Unsupported GLSL declaration ${part.trim()}`)
      const location = /\blocation\s*=\s*(\d+)/.exec(layout ?? '')?.[1]
      addDeclaration(state[kind], match[1], kind === 'attributes' ? overrides[match[1]] ?? type : type,
        Number(match[2] ?? 1), match[2] !== undefined, interpolation?.trim(), location === undefined ? undefined : Number(location))
    }
    return '\n'.repeat(match.split('\n').length - 1)
  })
  for (const [name, type] of Object.entries(builtInUniforms)) {
    if (!state.uniforms.has(name) && new RegExp(`\\b${name}\\b`).test(source)) addDeclaration(state.uniforms, name, type, 1)
  }
  if (stage === 'vertex') {
    for (const [name, type] of Object.entries({ ...builtInAttributes, ...overrides })) {
      if (!state.attributes.has(name) && new RegExp(`\\b${name}\\b`).test(source)) addDeclaration(state.attributes, name, type, 1)
    }
  }
  return { ...state, source }
}

function typeLayout(type) {
  if (['float', 'int', 'uint', 'bool'].includes(type)) {
    return { alignment: 4, size: 4, columns: 1, rows: 1, kind: type }
  }
  const vector = /^([biu]?)vec([234])$/.exec(type)
  if (vector) {
    const rows = Number(vector[2])
    return { alignment: rows === 2 ? 8 : 16, size: rows * 4, columns: 1, rows,
      kind: { '': 'float', b: 'bool', i: 'int', u: 'uint' }[vector[1]] }
  }
  const matrix = /^mat([234])(?:x([234]))?$/.exec(type)
  if (matrix) {
    const columns = Number(matrix[1])
    return { alignment: 16, size: columns * 16, columns, rows: Number(matrix[2] ?? columns), kind: 'float' }
  }
  throw new Error(`Unsupported scalar, vector, or matrix type ${type}`)
}

function vectorType(kind, rows) {
  if (rows === 1) return kind
  return `${{ float: '', int: 'i', uint: 'u', bool: 'b' }[kind]}vec${rows}`
}

function mergeDeclarations(...groups) {
  const merged = new Map()
  for (const group of groups) {
    for (const { name, type, count, array, qualifiers, location } of group.values()) {
      addDeclaration(merged, name, type, count, array, qualifiers, location)
    }
  }
  return merged
}

function planUniforms(vertex, fragment) {
  let byteLength = 0
  const uniforms = [...mergeDeclarations(vertex, fragment).values()].map(({ name, type, count, array }) => {
    const layout = typeLayout(type)
    const alignment = array ? 16 : layout.alignment
    const stride = array ? alignTo(layout.size, 16) : layout.size
    const offset = alignTo(byteLength, alignment)
    byteLength = offset + stride * count
    const { columns, rows, kind } = layout
    return { name, type, count, array, offset, stride, columns, rows, kind }
  })
  return { uniforms, uniformByteLength: alignTo(byteLength, 16) }
}

function uniformStorage(uniform) {
  const { name, type, count, array, columns, rows, kind } = uniform
  const field = `pv_${name}`
  const packedKind = kind === 'bool' ? 'uint' : kind
  const packedArray = array && (columns === 1 || rows === 2)
  const packedMatrix = columns > 1 && rows === 2
  const packedType = packedArray || packedMatrix ? vectorType(packedKind, 4)
    : columns === 1 ? vectorType(packedKind, rows) : type
  const storedCount = packedMatrix ? count * columns : count
  const storedArray = array || packedMatrix
  const declare = `${packedType} ${field}${storedArray ? `[${storedCount}]` : ''};`
  const access = index => `pv_uniforms.${field}${storedArray ? `[${index}]` : ''}`
  const loadElement = index => {
    if (packedMatrix) {
      const columnValues = Array.from({ length: columns }, (_, column) => `${access(index * columns + column)}.xy`)
      return `${type}(${columnValues.join(', ')})`
    }
    const value = access(index) + (packedArray && rows < 4 ? `.${'xyzw'.slice(0, rows)}` : '')
    if (kind !== 'bool') return value
    return rows === 1 ? `${value} != 0u` : `notEqual(${value}, uvec${rows}(0u))`
  }
  const assignments = Array.from({ length: count }, (_, index) =>
    `${name}${array ? `[${index}]` : ''} = ${loadElement(index)};`)
  return { declare, assignments }
}

function findMatching(source, start, opening, closing) {
  let depth = 1
  for (let index = start + 1; index < source.length; index++) {
    if (source[index] === opening) depth++
    if (source[index] === closing && --depth === 0) return index
  }
  throw new Error(`Missing ${closing} in GLSL source at offset ${start}`)
}

function argumentsOf(source, start) {
  let level = 0
  let offset = start + 1
  const args = []
  for (let index = offset; index < source.length; index++) {
    const char = source[index]
    if (char === ',' && !level || char === ')' && !level) {
      args.push({ start: offset, end: index, text: source.slice(offset, index).trim() })
      offset = index + 1
      if (char === ')') return args
    } else if (char === '(' || char === '[') level++
    else if (char === ')' || char === ']') level--
  }
  throw new Error(`Unclosed GLSL call at offset ${start}`)
}

function applyEdits(source, edits) {
  for (const { start, end, text } of edits.sort((a, b) => b.start - a.start)) {
    source = source.slice(0, start) + text + source.slice(end)
  }
  return source
}

function separateTextures(source, textures) {
  const functions = []
  const definitions = new Map()
  const edits = []
  const signature = new RegExp(`\\b${identifier}\\s+(${identifier})\\s*\\(([^(){};]*)\\)\\s*\\{`, 'g')
  const samplerParameter = new RegExp(`^(?:in\\s+)?${precision}(${identifier})\\s+(${identifier})$`)
  for (const match of source.matchAll(signature)) {
    const name = match[1]
    if (['if', 'while', 'switch', 'for'].includes(name)) continue
    const start = match.index + match[0].indexOf('(')
    const args = argumentsOf(source, start)
    const params = new Map()
    args.forEach((arg, index) => {
      const param = samplerParameter.exec(arg.text)
      if (!param || !textureType.test(param[1])) return
      params.set(index, { name: param[2], type: param[1] })
    })
    if (!params.size) continue
    const brace = match.index + match[0].length - 1
    const end = findMatching(source, brace, '{', '}')
    if (definitions.has(name)) throw new Error(`Overloaded GLSL sampler function ${name}`)
    const definition = { start, brace, end, params }
    definitions.set(name, definition)
    functions.push(definition)
    for (const [index, param] of params) {
      const { name, type } = param
      edits.push({ ...args[index], text: `${textureHandle(type)} pv_${name}_texture, sampler pv_${name}_sampler` })
    }
  }
  const call = new RegExp(`\\b(${identifier})\\s*\\(`, 'g')
  for (const match of source.matchAll(call)) {
    const name = match[1]
    const target = definitions.get(name)
    if (!target && !textureCalls.has(name)) continue
    const start = match.index + match[0].length - 1
    if (target?.start === start) continue
    const args = argumentsOf(source, start)
    const parent = functions.find(fn => start > fn.brace && start < fn.end)
    const inScope = arg => [...(parent?.params.values() ?? [])].find(param => param.name === arg) ?? textures.get(arg)
    const bindings = param => `pv_${param.name}_texture, pv_${param.name}_sampler`
    if (target) {
      for (const index of target.params.keys()) {
        const arg = args[index]
        const param = inScope(arg.text)
        if (!param) throw new Error(`Unresolved GLSL sampler argument ${arg.text} in ${name}`)
        edits.push({ ...arg, text: bindings(param) })
      }
    } else {
      const arg = args[0]
      const param = inScope(arg.text)
      if (!param) throw new Error(`Unresolved GLSL texture argument ${arg.text} in ${name}`)
      edits.push({ ...arg, text: `${param.type}(${bindings(param)})` })
      if (name === 'texture2D' || name === 'textureCube') {
        edits.push({ start: match.index, end: match.index + name.length, text: 'texture' })
      }
    }
  }
  return applyEdits(source, edits)
}

function textureHandle(type) {
  const [, prefix = '', dimension] = textureType.exec(type)
  return `${prefix}texture${dimension}`
}

function shaderInterface(vertex, fragment, points) {
  let location = 0
  const attributes = [...vertex.attributes.values()].map(({ name, type, array }) => {
    const { columns, rows } = typeLayout(type)
    if (array) throw new Error(`Unsupported GLSL attribute array ${name}`)
    const attribute = { name, type, size: columns * rows, location, columns }
    location += columns
    return attribute
  })

  if (points) {
    addDeclaration(vertex.varyings, 'pv_pointCoord', 'vec2', 1)
    addDeclaration(fragment.varyings, 'pv_pointCoord', 'vec2', 1)
  }
  for (const varying of fragment.varyings.values()) {
    if (!vertex.varyings.has(varying.name)) throw new Error(`Missing vertex output for GLSL varying ${varying.name}`)
  }
  const varyings = [...mergeDeclarations(vertex.varyings, fragment.varyings).values()].map((varying, location) =>
    ({ ...varying, location }))
  let textureBinding = 1
  const textures = [...mergeDeclarations(vertex.textures, fragment.textures).values()].map(texture => {
    if (texture.array) throw new Error(`Unsupported GLSL sampler array ${texture.name}`)
    return { name: texture.name, type: texture.type, textureBinding: textureBinding++, samplerBinding: textureBinding++ }
  })
  return { attributes, textures, varyings }
}

function lowerStage(state, stage, plan, points) {
  let source = separateTextures(state.source, state.textures)
  const isVertex = stage === 'vertex'
  const header = ['#version 450']
  const before = []
  const after = []
  if (plan.uniforms.length) {
    const members = []
    for (const uniform of plan.uniforms) {
      const { name, type, count, array } = uniform
      const { declare, assignments } = uniformStorage(uniform)
      members.push(declare)
      if (!state.uniforms.has(name)) continue
      header.push(`${type} ${name}${array ? `[${count}]` : ''};`)
      before.push(...assignments)
    }
    header.push(`layout(std140,set=0,binding=0) uniform PeriluneUniforms { ${members.join(' ')} } pv_uniforms;`)
  }
  for (const texture of plan.textures) {
    const { name, type, textureBinding, samplerBinding } = texture
    if (!state.textures.has(name)) continue
    header.push(`layout(set=0,binding=${textureBinding}) uniform ${textureHandle(type)} pv_${name}_texture;`)
    header.push(`layout(set=0,binding=${samplerBinding}) uniform sampler pv_${name}_sampler;`)
  }
  for (const varying of plan.varyings) {
    const { name, type, array, location, qualifiers } = varying
    if (!state.varyings.has(name)) continue
    if (array) throw new Error(`Unsupported GLSL varying array ${name}`)
    const integer = ['int', 'uint', 'bool'].includes(typeLayout(type).kind)
    const interpolation = qualifiers || (integer ? 'flat' : '')
    header.push(`layout(location=${location}) ${interpolation} ${isVertex ? 'out' : 'in'} ${type} ${name};`)
  }
  if (isVertex) {
    for (const attribute of plan.attributes) {
      const { name, type, location, columns } = attribute
      if (columns === 1) {
        header.push(`layout(location=${location}) in ${type} ${name};`)
        continue
      }
      const { rows } = typeLayout(type)
      const names = Array.from({ length: columns }, (_, index) => `pv_${name}_${index}`)
      names.forEach((column, index) => header.push(`layout(location=${location + index}) in vec${rows} ${column};`))
      header.push(`${type} ${name};`)
      before.push(`${name} = ${type}(${names.join(', ')});`)
    }
    source = source.replace(/\bgl_VertexID\b/g, points ? 'gl_InstanceIndex' : 'gl_VertexIndex')
      .replace(/\bgl_InstanceID\b/g, 'gl_InstanceIndex')
    if (points) {
      header.push('float pv_pointSize;')
      before.push('pv_pointSize = 1.0;')
      source = source.replace(/\bgl_PointSize\b/g, 'pv_pointSize')
      after.push(
        'const vec2 corners[6] = vec2[6](vec2(-1., -1.), vec2(1., -1.), vec2(-1., 1.), vec2(-1., 1.), vec2(1., -1.), vec2(1., 1.));',
        'vec2 corner = corners[gl_VertexIndex];',
        'gl_Position.xy += corner * pv_pointSize * gl_Position.w / gpuViewportSize;',
        'pv_pointCoord = vec2(corner.x * .5 + .5, .5 - corner.y * .5);'
      )
    }
    after.push('gl_Position.z = (gl_Position.z + gl_Position.w) * 0.5;')
  } else {
    if (/\bgl_FragColor\b/.test(source)) {
      header.push('layout(location=0) out vec4 pv_fragColor;')
      source = source.replace(/\bgl_FragColor\b/g, 'pv_fragColor')
    }
    let outputLocation = header.includes('layout(location=0) out vec4 pv_fragColor;') ? 1 : 0
    for (const { name, type, location } of state.outputs.values()) {
      const output = location ?? outputLocation
      outputLocation = Math.max(outputLocation, output + 1)
      header.push(`layout(location=${output}) out ${type} ${name};`)
    }
    if (/\bgl_FragCoord\b/.test(source)) {
      header.push('vec4 pv_fragCoord;')
      before.push('pv_fragCoord = vec4(gl_FragCoord.x, gpuViewportSize.y - gl_FragCoord.y, gl_FragCoord.zw);')
      source = source.replace(/\bgl_FragCoord\b/g, 'pv_fragCoord')
    }
    if (points) source = source.replace(/\bgl_PointCoord\b/g, 'pv_pointCoord')
    for (const derivative of ['dFdy', 'dFdyFine', 'dFdyCoarse']) {
      const use = new RegExp(`\\b${derivative}\\s*\\(`, 'g')
      if (!use.test(source)) continue
      source = source.replace(use, `pv_${derivative}(`)
      for (const type of ['float', 'vec2', 'vec3', 'vec4']) {
        header.push(`${type} pv_${derivative}(${type} value) { return -${derivative}(value); }`)
      }
    }
  }
  if (!/\bvoid\s+main\s*\(/.test(source)) throw new Error(`Missing GLSL ${stage} entry point`)
  source = source.replace(/\bvoid\s+main\s*\(/, 'void pv_main(')
  return `${header.join('\n')}\n${source}\nvoid main() {\n${before.join('\n')}\npv_main();\n${after.join('\n')}\n}\n`
}

function compileStage(state, stage, plan, points) {
  const source = lowerStage(state, stage, plan, points)
  try {
    let wgsl = translate({ from: 'glsl', to: 'wgsl', source, parseOptions: { stage } })
    if (stage === 'fragment') {
      wgsl = 'diagnostic(off, derivative_uniformity);\n' + wgsl
    }
    const module = parseWgsl(wgsl)
    try { validate(module).free() } finally { module.free() }
    return wgsl
  } catch (error) {
    const wrapped = new Error(`${stage} translation failed\n${error.formatted ?? error.message}`, { cause: error })
    wrapped.source = source
    throw wrapped
  }
}

// Naga can keep declared resources and helper functions that a specialized
// entry point never calls. WebGPU only needs the resources it can reach.
function activeBindings(wgsl) {
  const functions = new Map()
  for (const match of wgsl.matchAll(/^fn (\w+)\(/gm)) {
    const brace = wgsl.indexOf('{', match.index + match[0].length)
    const end = findMatching(wgsl, brace, '{', '}')
    functions.set(match[1], wgsl.slice(brace, end))
  }
  const reachable = new Set()
  const pending = ['main']
  while (pending.length) {
    const name = pending.pop()
    if (reachable.has(name)) continue
    reachable.add(name)
    for (const match of functions.get(name).matchAll(/\b(\w+)\s*\(/g)) {
      if (functions.has(match[1])) pending.push(match[1])
    }
  }
  const body = [...reachable].map(name => functions.get(name)).join('\n')
  const bindings = new Set()
  for (const match of wgsl.matchAll(/@group\(0\) @binding\((\d+)\)\s+var(?:<[^>]+>)?\s+(\w+):/g)) {
    const [, binding, symbol] = match
    if (new RegExp(`\\b${symbol}\\b`).test(body)) bindings.add(Number(binding))
  }
  return bindings
}

/**
 * Compile the shader pair and describe the exact WebGPU buffer and texture ABI.
 * The sources should contain their final Three.js chunk assembly and defines.
 * @param {{
 *   vertex: string, fragment: string, points?: boolean,
 *   defines?: Record<string, string | number | boolean>,
 *   includes?: Record<string, string>, attributes?: Record<string, string>
 * }} options
 */
export function compile({ vertex, fragment, defines = {}, includes = {}, attributes = {}, points = false }) {
  const vert = readDeclarations(preprocessStage(vertex, defines, includes), 'vertex', attributes)
  const frag = readDeclarations(preprocessStage(fragment, defines, includes), 'fragment', {})
  if (points) addDeclaration(vert.uniforms, 'gpuViewportSize', 'vec2', 1)
  if (/\bgl_FragCoord\b/.test(frag.source)) addDeclaration(frag.uniforms, 'gpuViewportSize', 'vec2', 1)
  const plan = { ...planUniforms(vert.uniforms, frag.uniforms), ...shaderInterface(vert, frag, points) }
  const vertexWgsl = compileStage(vert, 'vertex', plan, points)
  const fragmentWgsl = compileStage(frag, 'fragment', plan, points)
  const vertexBindings = activeBindings(vertexWgsl)
  const fragmentBindings = activeBindings(fragmentWgsl)

  const textures = plan.textures.flatMap(texture => {
    const vertex = vertexBindings.has(texture.textureBinding)
    const fragment = fragmentBindings.has(texture.textureBinding)
    const samplerVertex = vertexBindings.has(texture.samplerBinding)
    const samplerFragment = fragmentBindings.has(texture.samplerBinding)
    if (!vertex && !fragment && !samplerVertex && !samplerFragment) return []
    return [{
      ...texture, vertex, fragment, samplerVertex, samplerFragment,
      samplerBinding: samplerVertex || samplerFragment ? texture.samplerBinding : null
    }]
  })
  return {
    vertex: vertexWgsl, fragment: fragmentWgsl, attributes: plan.attributes,
    uniforms: plan.uniforms, uniformByteLength: plan.uniformByteLength, textures, points
  }
}
