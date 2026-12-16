import * as T from 'three'
import { fruitLighting, outline } from '../../ink'
import type { Part } from '../../geometry/solid'
import { carrotSpine, type Carrot } from '.'
import density from './density.json'

const V = T.Vector3
const leafMaterial = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })
const veinMaterial = new T.MeshBasicMaterial({ color: 0xd8ef68 })

type LeafSpec = {
  end: [number, number, number]
  arch: number
  width: number
  roll: number
}

// Unified folded leaf matching the apple's leaf construction (no separate stalk).
function buildLeaf(spec: LeafSpec) {
  const leafGroup = new T.Group()
  const geo = new T.BufferGeometry()
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    veins: T.Vector3[] = []
  const start = new V(-0.1, 0, 0)
  const tip = new V(...spec.end)
  const dir = tip.clone().sub(start).normalize()
  // Build a stable leaf plane rotated by roll so the broad face catches light cleanly.
  const ref = Math.abs(dir.y) > 0.9 ? new V(0, 0, 1) : new V(0, 1, 0)
  const rawSide = new V().crossVectors(dir, ref).normalize()
  const rawUp = new V().crossVectors(rawSide, dir).normalize()
  const cos = Math.cos(spec.roll),
    sin = Math.sin(spec.roll)
  const sideAxis = rawSide.clone().multiplyScalar(cos).addScaledVector(rawUp, sin).normalize()
  const upAxis = rawUp.clone().multiplyScalar(cos).addScaledVector(rawSide, -sin).normalize()
  const steps = 16
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    // Smooth integrated profile from crown socket to pointed tip (Apple-like plump contour).
    const profile = Math.sin(Math.PI * Math.pow(t, 0.72))
    const width = spec.width * profile
    const mid = start
      .clone()
      .lerp(tip, t)
      .addScaledVector(upAxis, spec.arch * Math.sin(t * Math.PI))
    veins.push(mid.clone().addScaledVector(upAxis, 0.014))
    for (const side of [-1, 0, 1]) {
      const fold = 0.28 * Math.abs(side) + 0.16 * side
      const p = mid
        .clone()
        .addScaledVector(sideAxis, side * width)
        .addScaledVector(upAxis, -width * fold)
      points.push(p.x, p.y, p.z)
      colors.push(...new T.Color(side < 0 ? 0xc2f729 : side > 0 ? 0x319402 : 0x78c500).toArray())
    }
    if (i) for (const k of [3 * i - 3, 3 * i - 2]) indices.push(k, k + 1, k + 3, k + 1, k + 4, k + 3)
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  leafGroup.add(
    new T.Mesh(geo, leafMaterial),
    new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(veins), 16, 0.012, 6), veinMaterial),
  )
  return leafGroup
}

function garnish(group: T.Group, params: Carrot) {
  const { center, tangent, binormal } = carrotSpine(params, 0)
  const tuft = new T.Group()
  tuft.position.copy(center)
  // Align +X of the tuft with the outward crown tangent using a right-handed basis.
  const outward = tangent.clone().negate()
  const up = new V(0, 1, 0)
  const side = binormal.clone().negate()
  const basis = new T.Matrix4().makeBasis(outward, up, side)
  tuft.quaternion.setFromRotationMatrix(basis)
  const scale = params.radius * 1.28
  tuft.scale.setScalar(scale)
  // Four unified Apple-style folded leaves fanning directly out of the crown socket.
  const leaves: LeafSpec[] = [
    { end: [1.14, 0.92, -0.08], arch: 0.14, width: 0.34, roll: 0.65 },
    { end: [1.36, 0.26, -0.26], arch: 0.12, width: 0.31, roll: 0.44 },
    { end: [1.06, -0.34, -0.2], arch: 0.09, width: 0.27, roll: 0.22 },
    { end: [1.04, 0.72, 0.44], arch: 0.13, width: 0.3, roll: -0.46 },
  ]
  for (const spec of leaves) tuft.add(buildLeaf(spec))
  group.add(tuft)
}

const common = `
  varying vec3 local;
  uniform float len;
  uniform float rad;
  uniform float bend;
  uniform float skew;
  uniform float phase;
  float hash(vec3 p) {
    return fract(sin(dot(floor(p), vec3(39.23, 17.47, 53.61))) * 43758.55);
  }
  float spineZ(float s) {
    float d = s - 0.45;
    return len * (bend * (d * d - 0.086) + skew * (s - 0.5) * (s - 0.15) * (s - 0.85));
  }
`

// Shared across the intact carrot, detached pieces and both scale portraits.
export function carrotAppearance(params: Carrot) {
  const uniforms = {
    len: { value: params.length },
    rad: { value: params.radius },
    bend: { value: params.bend },
    skew: { value: params.skew },
    phase: { value: params.phase },
    skinId: { value: density.skin.material },
    coreId: { value: density.core.material },
  }
  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 local, n;
      void main() {
        local = position;
        n = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader:
      common +
      `
      ${fruitLighting}
      varying vec3 n;
      void main() {
        float s = clamp(local.x / len + .5, 0., 1.);
        float a = atan(local.y, local.z - spineZ(s));
        vec3 N = normalize(n);

        // Tapered pairs of dark and light strokes follow the curve of the root.
        float row = s * 15. + .16 * sin(2. * a + phase);
        float band = floor(row);
        float arc = a * (4. / 6.2831853) + hash(vec3(band, phase, 2.));
        float seed = hash(vec3(band, mod(floor(arc), 4.), 1.));
        float across = (fract(arc) - .5) * mix(5.8, 2.8, seed);
        float along = (fract(row) - .32 - .28 * seed + .055 * across * across) * 12.;
        float visible = smoothstep(.04, .16, s) * (1. - smoothstep(.86, .97, s));
        float crease = visible * (1. - smoothstep(.45, 1., length(vec2(across, along))));
        float lip = visible * (1. - smoothstep(.42, 1., length(vec2(across, along - .95))));

        float grain = .5 + .5 * sin(24. * a + 4. * s + sin(5. * a + phase));
        vec3 col = mix(vec3(.93, .088, .004), vec3(1., .32, .012), .16 * grain + .68 * s);
        float collar = (1. - smoothstep(.0, .076, s)) * (.6 + .35 * cos(5. * a + phase));
        col = mix(col, vec3(.34, .61, .016), collar);
        col = mix(col, vec3(1., .56, .08), .62 * lip);
        col = mix(col, vec3(.46, .032, .002), .78 * crease);
        vec3 cells = local * 27. + .18 * sin(local.yzx * 35. + phase);
        float spot = step(.73, hash(cells)) * (1. - smoothstep(.08, .17, length(fract(cells) - .5)));
        col = mix(col, vec3(1., .71, .23), .7 * spot);
        col *= fruitShade(N);

        // A short brush of light along the shoulder, with a separate glint.
        vec2 glint = vec2((s - .24) * 10., (N.y - .56) * 8.);
        glint.y += .26 * glint.x;
        float dotDistance = length(vec2(2.8 * (s - .11), N.y - .41));
        col = fruitGlint(col, glint, dotDistance, vec3(1., .55, .16));
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  })
  const section = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute float tissue;
      varying float region;
      varying vec3 local;
      void main() {
        region = tissue;
        local = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader:
      common +
      `
      varying float region;
      uniform float skinId, coreId;
      void main() {
        float s = clamp(local.x / len + 0.5, 0., 1.);
        float zc = spineZ(s);
        vec2 radial = vec2(local.z - zc, local.y);
        float dist = length(radial) / max(rad, 0.05);
        float a = atan(radial.y, radial.x);
        float fibers = sin(a * 24.0 + s * 8.0 + phase) * 0.5 + 0.5;
        float rings = sin(dist * 34.0) * 0.5 + 0.5;

        // Inner cortex: bright, juicy, saturated tangerine-orange with crisp radial fibers.
        vec3 col = mix(vec3(1.0, 0.21, 0.005), vec3(1.0, 0.36, 0.02), 0.38 * fibers + 0.22 * rings);

        // Outer skin rim: deep vivid vermilion-orange border.
        if (abs(region - skinId) < 0.1) {
          col = mix(vec3(0.90, 0.085, 0.003), vec3(0.98, 0.16, 0.006), 0.35 * fibers);
        }

        // Central vascular core: luminous golden-honey cylinder with bright cambium ring.
        if (abs(region - coreId) < 0.1) {
          vec3 coreInner = mix(vec3(1.0, 0.58, 0.055), vec3(1.0, 0.74, 0.16), 0.45 * fibers);
          float cambium = smoothstep(0.22, 0.42, dist / max(0.22, 1.0 - 0.72 * s));
          col = mix(coreInner, vec3(1.0, 0.88, 0.40), 0.48 * cambium);
        }

        gl_FragColor = vec4(col * (0.93 + 0.07 * hash(local * 340.0)), 1.);
        #include <colorspace_fragment>
      }`,
  })
  function model(part: Part, crown: boolean) {
    const group = new T.Group()
    const shape = new T.BufferGeometry()
    shape.setAttribute('position', new T.BufferAttribute(part.vertices, 3))
    shape.setIndex(new T.BufferAttribute(part.exterior, 1))
    shape.computeVertexNormals()
    const skin = new T.Mesh(shape, surface)
    outline(skin, 0.011)
    skin.castShadow = true
    group.add(skin)
    if (part.caps.length) {
      const lid = new T.BufferGeometry()
      const positions = new Float32Array(part.caps.length * 3)
      const tissue = new Float32Array(part.caps.length)
      part.caps.forEach((id, i) => {
        positions.set(part.vertices.subarray(id * 3, id * 3 + 3), i * 3)
        tissue[i] = part.materials[Math.floor(i / 3)]
      })
      lid.setAttribute('position', new T.BufferAttribute(positions, 3))
      lid.setAttribute('tissue', new T.BufferAttribute(tissue, 1))
      lid.computeVertexNormals()
      const cap = new T.Mesh(lid, section)
      cap.castShadow = true
      group.add(cap)
    }
    if (crown) garnish(group, params)
    return { group, skin }
  }
  return {
    model,
    section,
    dispose() {
      surface.dispose()
      section.dispose()
    },
  }
}
