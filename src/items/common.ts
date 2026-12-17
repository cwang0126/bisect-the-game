import * as T from 'three'
import { fruitLighting, outline } from '../ink'
import type { Part } from '../geometry/solid'

export type Appearance = {
  model: (part: Part, garnishFlag: boolean) => { group: T.Group; skin: T.Mesh }
  section: T.Material
  dispose: () => void
}

export const shaderNoise = `
  vec3 lin(vec3 srgb) {
    return pow(max(srgb, vec3(0.0)), vec3(2.2));
  }
  float hash3(vec3 p) {
    return fract(sin(dot(floor(p), vec3(39.23, 17.47, 53.61))) * 43758.55);
  }
  float hash2(vec2 p) {
    return fract(sin(dot(floor(p), vec2(39.23, 17.47))) * 43758.55);
  }
  float smoothNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash3(i);
    float n100 = hash3(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash3(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash3(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash3(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash3(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash3(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash3(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }
`

export const cartoonSurfaceVert = `
  varying vec3 local, n, localNormal;
  void main() {
    local = position;
    localNormal = normalize(normal);
    n = normalMatrix * normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

export const cartoonSectionVert = `
  attribute float tissue;
  varying float region;
  varying vec3 local;
  void main() {
    region = tissue;
    local = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

export const cartoonLightingBlock =
  fruitLighting +
  `
  // Rich 4-band anime toon shading in linear space with warm/hue-shifted shadows
  // (avoids muddy grey/olive on whites, creams, and yellows) plus crisp watermelon-style rim depth.
  vec3 toonShade(vec3 col, vec3 N, vec3 shadowTint) {
    float light = dot(N, normalize(vec3(-0.45, 0.86, 0.5)));
    float b1 = smoothstep(-0.27, -0.21, light);
    float b2 = smoothstep(0.13, 0.19, light);
    float b3 = smoothstep(0.55, 0.61, light);
    float band = 0.28 * b1 + 0.44 * b2 + 0.28 * b3;
    vec3 shaded = mix(col * shadowTint, col * 1.05, band);
    float rim = 1.0 - smoothstep(0.09, 0.25, max(N.z, 0.0));
    shaded = mix(shaded, shaded * mix(shadowTint, vec3(0.42), 0.32), 0.34 * rim);
    return shaded;
  }
  vec3 animeGlint(vec3 col, vec3 N, vec2 center, vec2 scale, float tilt, vec2 dotCenter, vec3 halo, float strength) {
    vec2 g = N.xy - center;
    g.y -= tilt * g.x;
    vec3 lit = fruitGlint(col, g * scale, length(N.xy - dotCenter), halo);
    return mix(col, lit, strength);
  }
`

// Determines whether a local-space anchor point belongs to this Part (handles both intact and sliced parts).
// Uses the cut cap plane's outward normal + nearest vertex proximity so garnishes never float or duplicate.
export function isPointOnPart(part: Part, anchor: T.Vector3, maxAttachDist = 0.34): boolean {
  if (!part.caps.length) return true
  const verts = part.vertices
  const caps = part.caps
  const v0 = new T.Vector3()
  const v1 = new T.Vector3()
  const v2 = new T.Vector3()
  const e1 = new T.Vector3()
  const e2 = new T.Vector3()
  const capN = new T.Vector3()
  let found = false
  for (let i = 0; i < caps.length; i += 3) {
    v0.fromArray(verts, caps[i] * 3)
    v1.fromArray(verts, caps[i + 1] * 3)
    v2.fromArray(verts, caps[i + 2] * 3)
    e1.subVectors(v1, v0)
    e2.subVectors(v2, v0)
    capN.crossVectors(e1, e2)
    if (capN.lengthSq() > 1e-10) {
      capN.normalize()
      found = true
      break
    }
  }
  if (found) {
    const signed = e1.subVectors(anchor, v0).dot(capN)
    if (signed > 0.004) return false
    if (signed >= -0.004 && part.side < 0) return false
  }
  const maxSq = maxAttachDist * maxAttachDist
  for (let i = 0; i < verts.length; i += 3) {
    const dx = verts[i] - anchor.x
    const dy = verts[i + 1] - anchor.y
    const dz = verts[i + 2] - anchor.z
    if (dx * dx + dy * dy + dz * dz <= maxSq) return true
  }
  return false
}

// Reusable glossy anime toon material for 3D garnish meshes (eyes, bows, berries, bells, sprinkles, seeds).
export function createGarnishMaterial(
  colorHex: string | number,
  options?: {
    shadowHex?: string | number
    gloss?: number
    rimStrength?: number
    side?: T.Side
  },
) {
  const base = new T.Color(colorHex)
  const shadow = options?.shadowHex
    ? new T.Color(options.shadowHex)
    : base.clone().multiplyScalar(0.38)
  const gloss = options?.gloss ?? 0.65
  const rimStrength = options?.rimStrength ?? 0.25
  return new T.ShaderMaterial({
    side: options?.side ?? T.FrontSide,
    uniforms: {
      baseCol: { value: base },
      shadowCol: { value: shadow },
      gloss: { value: gloss },
      rimStrength: { value: rimStrength },
    },
    vertexShader: `
      varying vec3 n;
      void main() {
        n = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader:
      fruitLighting +
      `
      varying vec3 n;
      uniform vec3 baseCol, shadowCol;
      uniform float gloss, rimStrength;
      void main() {
        vec3 N = normalize(n);
        float light = dot(N, normalize(vec3(-0.45, 0.86, 0.5)));
        float band = 0.28 * smoothstep(-0.26, -0.20, light)
                   + 0.44 * smoothstep(0.13, 0.19, light)
                   + 0.28 * smoothstep(0.55, 0.61, light);
        vec3 col = mix(shadowCol, baseCol * 1.05, band);
        float rim = 1.0 - smoothstep(0.09, 0.25, max(N.z, 0.0));
        col = mix(col, shadowCol * 0.72, rimStrength * rim);
        if (gloss > 0.01) {
          vec2 g = N.xy - vec2(-0.34, 0.52);
          g.y -= 0.42 * g.x;
          vec3 lit = fruitGlint(col, g * vec2(5.0, 9.5), length(N.xy - vec2(-0.56, 0.34)), mix(baseCol, vec3(1.0), 0.45));
          col = mix(col, lit, gloss);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
}

const sharedLeafMat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })
const sharedVeinMat = new T.MeshBasicMaterial({ color: 0xd8ef68 })

// Reusable folded cartoon leaf matching Apple & Carrot's signature green leaf + bright central vein.
export function buildCartoonLeaf(
  length: number,
  width: number,
  arch: number,
  roll = 0,
  colorsHex: [number, number, number] = [0xc2f729, 0x78c500, 0x319402],
) {
  const leafGroup = new T.Group()
  const geo = new T.BufferGeometry()
  const points: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const veins: T.Vector3[] = []
  const steps = 14
  const cL = new T.Color(colorsHex[0]).toArray()
  const cM = new T.Color(colorsHex[1]).toArray()
  const cR = new T.Color(colorsHex[2]).toArray()
  const cos = Math.cos(roll)
  const sin = Math.sin(roll)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const w = width * Math.sin(Math.PI * Math.pow(t, 0.72))
    const x = t * length
    const y = arch * Math.sin(Math.PI * t)
    veins.push(new T.Vector3(x, y + 0.01 * length, 0))
    for (const side of [-1, 0, 1]) {
      const sy = -w * (0.28 * Math.abs(side) + 0.16 * side)
      const sz = side * w
      const ry = sy * cos - sz * sin
      const rz = sy * sin + sz * cos
      points.push(x, y + ry, rz)
      colors.push(...(side < 0 ? cL : side > 0 ? cR : cM))
    }
    if (i) {
      for (const k of [3 * i - 3, 3 * i - 2]) {
        indices.push(k, k + 1, k + 3, k + 1, k + 4, k + 3)
      }
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, sharedLeafMat)
  mesh.castShadow = true
  const veinMesh = new T.Mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3(veins), 12, Math.max(0.005, length * 0.012), 5),
    sharedVeinMat,
  )
  leafGroup.add(mesh, veinMesh)
  return leafGroup
}

export function createSolidAppearance(
  surface: T.Material,
  section: T.Material,
  options?: {
    outlineWidth?: number
    garnish?: (group: T.Group, part: Part) => void
    partAwareGarnish?: boolean
    extraDisposables?: T.Material[]
  },
): Appearance {
  const width = options?.outlineWidth ?? 0.012
  function model(part: Part, showGarnish = true) {
    const group = new T.Group()
    const shape = new T.BufferGeometry()
    shape.setAttribute('position', new T.BufferAttribute(part.vertices, 3))
    shape.setIndex(new T.BufferAttribute(part.exterior, 1))
    shape.computeVertexNormals()
    const skin = new T.Mesh(shape, surface)
    outline(skin, width)
    skin.castShadow = true
    group.add(skin)
    if (part.caps.length) {
      const lid = new T.BufferGeometry()
      const positions = new Float32Array(part.caps.length * 3)
      const tissue = new Float32Array(part.caps.length)
      for (let i = 0; i < part.caps.length; i++) {
        const id = part.caps[i]
        positions.set(part.vertices.subarray(id * 3, id * 3 + 3), i * 3)
        tissue[i] = part.materials[Math.floor(i / 3)]
      }
      lid.setAttribute('position', new T.BufferAttribute(positions, 3))
      lid.setAttribute('tissue', new T.BufferAttribute(tissue, 1))
      lid.computeVertexNormals()
      const cap = new T.Mesh(lid, section)
      cap.castShadow = true
      group.add(cap)
    }
    if (options?.garnish && (showGarnish || options.partAwareGarnish)) {
      options.garnish(group, part)
    }
    return { group, skin }
  }
  return {
    model,
    section,
    dispose() {
      surface.dispose()
      section.dispose()
      if (options?.extraDisposables) {
        for (const m of options.extraDisposables) m.dispose()
      }
    },
  }
}
