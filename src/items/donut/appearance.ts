import * as T from 'three'
import { outline } from '../../ink'
import type { Part } from '../../geometry/solid'
import {
  cartoonLightingBlock,
  cartoonSectionVert,
  cartoonSurfaceVert,
  createGarnishMaterial,
  createSolidAppearance,
  isPointOnPart,
  shaderNoise,
} from '../common'
import { seededRandom } from '../../geometry/mesh'
import type { Donut } from '.'
import density from './density.json'

const V = T.Vector3

export function donutAppearance(params: Donut) {
  // Mouthwatering patisserie glaze styles: [glazeHex, glazeShadowTint]
  const glazes: [string, [number, number, number]][] = [
    ['#ff5494', [0.68, 0.22, 0.42]], // Glossy Strawberry Pink
    ['#461e0c', [0.35, 0.18, 0.12]], // Rich Dark Chocolate
    ['#54b838', [0.28, 0.52, 0.16]], // Ceremonial Matcha Glaze
  ]
  const pick = glazes[Math.floor(params.glazeStyle * glazes.length) % glazes.length]
  const glazeCol = new T.Color(pick[0])

  const sprinkleSpecs = [
    ['#ffe330', '#b88200'], // sunny yellow
    ['#ffffff', '#c8c4dc'], // crisp white
    ['#26d0ff', '#0a6ba8'], // sky cyan
    ['#ff3b5c', '#9c1028'], // berry red
    ['#4ce67a', '#187c3c'], // fresh mint
    ['#ff8826', '#a84404'], // tangerine
  ] as const
  const sprinkleMats = sprinkleSpecs.map(([c, s]) =>
    createGarnishMaterial(c, { shadowHex: s, gloss: 0.75 }),
  )

  const uniforms = {
    majorR: { value: params.majorRadius },
    minorR: { value: params.minorRadius },
    glazeCol: { value: glazeCol },
    glazeShadow: { value: new V(...pick[1]) },
    frostId: { value: density.frosting.material },
    jamId: { value: density.jam.material },
  }

  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: cartoonSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      `
      varying vec3 local, n, localNormal;
      uniform float majorR, minorR;
      uniform vec3 glazeCol, glazeShadow;
      void main() {
        vec3 N = normalize(n);
        float ang = atan(local.z, local.x);
        // Smooth organic rounded melted glaze lobes (zero sharp sawtooths!).
        float dripWave = 0.08 + 0.14 * sin(ang * 7.0 + 0.6) + 0.08 * cos(ang * 11.0 - 0.3);
        float dripY = minorR * dripWave;
        float isGlaze = smoothstep(dripY - 0.012, dripY + 0.012, local.y);
        float dripRim = (1.0 - smoothstep(0.0, 0.028, abs(local.y - dripY))) * 0.45;

        // Warm golden-amber fried brioche dough with creamy pale equatorial "fry line"!
        float eq = 1.0 - smoothstep(0.0, minorR * 0.28, abs(local.y + minorR * 0.05));
        vec3 goldenDough = lin(vec3(0.88, 0.50, 0.14));
        vec3 fryLine = lin(vec3(0.99, 0.89, 0.60));
        vec3 dough = mix(goldenDough, fryLine, 0.56 * eq);
        float crumb = smoothNoise(local * 44.0) * 0.65 + hash3(local * 140.0) * 0.35;
        dough *= 0.90 + 0.18 * crumb;

        // Subtle shadow directly underneath the thick raised icing drip lip!
        float underLip = smoothstep(dripY - 0.045, dripY, local.y) * (1.0 - isGlaze);
        dough *= 1.0 - 0.24 * underLip;

        vec3 glaze = glazeCol * (1.0 + 0.08 * smoothNoise(local * 26.0));
        // Subtle lighter sugar-rim sheen right along the plump icing lip.
        glaze = mix(glaze, glaze * 1.18 + vec3(0.04), dripRim * isGlaze);

        vec3 col = mix(dough, glaze, isGlaze);
        vec3 shadowTint = mix(vec3(0.66, 0.36, 0.14), glazeShadow, isGlaze);
        col = toonShade(col, N, shadowTint);

        // Crisp sweeping wet sugar-glaze anime specular arc + gloss dot!
        if (isGlaze > 0.35) {
          col = animeGlint(
            col,
            N,
            vec2(-0.32, 0.54),
            vec2(4.4, 9.2),
            0.38,
            vec2(-0.54, 0.36),
            mix(glazeCol, vec3(1.0), 0.55),
            0.92 * isGlaze
          );
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })

  const section = new T.ShaderMaterial({
    uniforms,
    vertexShader: cartoonSectionVert,
    fragmentShader:
      shaderNoise +
      `
      varying float region;
      varying vec3 local;
      uniform float majorR, minorR;
      uniform vec3 glazeCol;
      uniform float frostId, jamId;
      void main() {
        float radialD = length(vec2(length(local.xz) - majorR, local.y)) / max(minorR, 0.05);
        // Airy butter-yellow brioche crumb with delicate baked micro-pores & golden fried crust rim!
        float pore = smoothstep(0.68, 0.88, smoothNoise(local * 85.0));
        vec3 crumb = mix(lin(vec3(0.99, 0.88, 0.52)), lin(vec3(0.90, 0.72, 0.32)), 0.45 * pore);
        vec3 crust = lin(vec3(0.82, 0.42, 0.10));
        vec3 col = mix(crumb, crust, smoothstep(0.82, 0.96, radialD));

        if (abs(region - frostId) < 0.1) {
          col = glazeCol;
        } else if (abs(region - jamId) < 0.1) {
          // Glossy glistening ruby-red raspberry/strawberry jam pocket!
          float seed = step(0.82, hash3(local * 110.0));
          col = mix(lin(vec3(0.76, 0.05, 0.16)), lin(vec3(1.0, 0.26, 0.36)), 0.45 + 0.35 * smoothNoise(local * 55.0));
          col = mix(col, lin(vec3(1.0, 0.86, 0.62)), 0.55 * seed);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })

  // Precompute 44 evenly spaced chunky 3D candy sprinkles filling the ENTIRE visible top frosting crown!
  const rng = seededRandom((params.seed ^ 0x51a3) >>> 0, 'sprinkles')
  const sprinkles: { pos: T.Vector3; quat: T.Quaternion; matIdx: number }[] = []
  const count = 44
  for (let i = 0; i < count; i++) {
    // Evenly sweep around all 360° while alternating across 3 crown latitudes (outer shoulder, top crest, inner shoulder)
    // so there are ZERO bare pink gaps anywhere on the front-left or front-right crown!
    const theta = (2 * Math.PI * (i + 0.25 + (rng.next() - 0.5) * 0.45)) / count
    const lane = i % 3
    const basePhi = lane === 0 ? 1.12 : lane === 1 ? 1.56 : 1.98
    const phi = basePhi + (rng.next() - 0.5) * 0.26
    const cosT = Math.cos(theta),
      sinT = Math.sin(theta)
    const cosP = Math.cos(phi),
      sinP = Math.sin(phi)
    const r = params.minorRadius * 1.084
    const x = (params.majorRadius + r * cosP) * cosT
    const z = (params.majorRadius + r * cosP) * sinT
    const y = r * 0.94 * sinP
    const normal = new V(cosP * cosT, sinP / 0.94, cosP * sinT).normalize()
    const tangA = new V(-sinT, 0, cosT)
    const tangB = new V().crossVectors(normal, tangA).normalize()
    const spin = rng.next() * Math.PI * 2
    const along = tangA.clone().multiplyScalar(Math.cos(spin)).addScaledVector(tangB, Math.sin(spin))
    const side = new V().crossVectors(normal, along).normalize()
    const basis = new T.Matrix4().makeBasis(side, along, normal)
    sprinkles.push({
      pos: new V(x, y, z),
      quat: new T.Quaternion().setFromRotationMatrix(basis),
      matIdx: i % sprinkleMats.length,
    })
  }

  function garnish(group: T.Group, part: Part) {
    const spR = params.minorRadius * 0.086
    const spLen = params.minorRadius * 0.23
    for (const sp of sprinkles) {
      if (!isPointOnPart(part, sp.pos, params.minorRadius * 0.42)) continue
      const mesh = new T.Mesh(
        new T.CapsuleGeometry(spR, spLen, 4, 8),
        sprinkleMats[sp.matIdx],
      )
      mesh.position.copy(sp.pos)
      mesh.quaternion.copy(sp.quat)
      outline(mesh, 0.005)
      group.add(mesh)
    }
  }

  return createSolidAppearance(surface, section, {
    outlineWidth: 0.013,
    garnish,
    partAwareGarnish: true,
    extraDisposables: sprinkleMats,
  })
}
