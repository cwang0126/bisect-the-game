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
import type { Burger } from '.'
import density from './density.json'

const V = T.Vector3

export function burgerAppearance(params: Burger) {
  const sesameMat = createGarnishMaterial('#fff6d6', { shadowHex: '#c99848', gloss: 0.45 })
  const uniforms = {
    height: { value: params.height },
    rad: { value: params.radius },
    phase: { value: params.phase },
    pattyId: { value: density.patty.material },
    topId: { value: density.toppings.material },
  }

  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: cartoonSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      `
      varying vec3 local, n, localNormal;
      uniform float height, rad, phase;
      void main() {
        vec3 N = normalize(n);
        float u = clamp(local.y / height + 0.5, 0.0, 1.0);
        float a = atan(local.z, local.x);
        float corner = max(pow(max(0.0, cos(a * 2.0 + phase * 0.5)), 4.0), pow(max(0.0, sin(a * 2.0 + phase * 0.5)), 4.0));
        float cheeseDrop = 0.042 * corner;
        float letWave = 0.022 * cos(a * 8.0 + phase);

        vec3 col;
        vec3 shadowTint = vec3(0.58, 0.30, 0.12);
        float gloss = 0.0;

        if (u < 0.255) {
          // Warm toasted golden brioche bottom bun!
          float crust = smoothstep(0.05, 0.22, u);
          col = mix(lin(vec3(0.96, 0.72, 0.30)), lin(vec3(0.84, 0.44, 0.10)), crust);
          col *= 0.93 + 0.12 * smoothNoise(local * 45.0);
          shadowTint = vec3(0.60, 0.30, 0.10);
        } else if (u < 0.485 - cheeseDrop) {
          // Juicy seared roasted-mahogany beef patty (rich warm beef tone, never charred black!)
          float sear = smoothNoise(local * 42.0) * 0.6 + hash3(local * 120.0) * 0.4;
          float grill = smoothstep(0.68, 0.92, sin(a * 16.0 + local.y * 20.0));
          col = mix(lin(vec3(0.32, 0.12, 0.05)), lin(vec3(0.54, 0.22, 0.08)), sear);
          col = mix(col, lin(vec3(0.15, 0.05, 0.02)), 0.36 * grill);
          shadowTint = vec3(0.42, 0.20, 0.12);
          gloss = 0.35;
        } else if (u < 0.545 + letWave * 0.35) {
          // Vivid melted golden-orange cheddar cheese draped over the patty!
          col = mix(lin(vec3(1.0, 0.76, 0.02)), lin(vec3(1.0, 0.58, 0.0)), smoothstep(0.45, 0.54, u));
          shadowTint = vec3(0.82, 0.42, 0.04);
          gloss = 0.75;
        } else if (u < 0.605 + letWave) {
          // Vibrant crisp ruffled emerald-to-lime iceberg lettuce!
          float vein = smoothNoise(local * 38.0);
          col = mix(lin(vec3(0.14, 0.68, 0.06)), lin(vec3(0.62, 0.94, 0.12)), 0.35 + 0.65 * vein);
          shadowTint = vec3(0.22, 0.52, 0.10);
          gloss = 0.35;
        } else if (u < 0.685) {
          // Juicy glossy scarlet-red ripe tomato slice!
          col = mix(lin(vec3(0.95, 0.08, 0.06)), lin(vec3(0.76, 0.03, 0.03)), smoothNoise(local * 26.0) * 0.4);
          shadowTint = vec3(0.48, 0.10, 0.08);
          gloss = 0.85;
        } else {
          // Lush glossy egg-washed golden brioche top bun!
          float crown = smoothstep(0.68, 0.96, u);
          float paleSkirt = 1.0 - smoothstep(0.685, 0.745, u);
          col = mix(lin(vec3(0.97, 0.60, 0.12)), lin(vec3(0.78, 0.33, 0.04)), crown);
          col = mix(col, lin(vec3(1.0, 0.86, 0.48)), 0.65 * paleSkirt);
          col *= 0.95 + 0.08 * smoothNoise(local * 40.0);
          shadowTint = vec3(0.64, 0.28, 0.08);
          gloss = 0.88;
        }

        col = toonShade(col, N, shadowTint);
        if (gloss > 0.05) {
          col = animeGlint(
            col,
            N,
            vec2(-0.36, 0.54),
            vec2(5.4, 11.4),
            0.42,
            vec2(-0.56, 0.36),
            lin(vec3(1.0, 0.90, 0.58)),
            gloss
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
      uniform float height, pattyId, topId;
      void main() {
        float u = clamp(local.y / height + 0.5, 0.0, 1.0);
        // Fluffy airy golden-ivory brioche bun crumb!
        float pore = smoothstep(0.60, 0.86, smoothNoise(local * 75.0));
        vec3 col = mix(lin(vec3(0.99, 0.88, 0.54)), lin(vec3(0.88, 0.70, 0.32)), 0.42 * pore);
        if (abs(region - pattyId) < 0.1) {
          // Juicy browned beef interior with crisp seared crust edges!
          float juicy = hash3(local * 140.0);
          col = mix(lin(vec3(0.36, 0.14, 0.06)), lin(vec3(0.56, 0.25, 0.12)), juicy);
        } else if (abs(region - topId) < 0.1) {
          if (u < 0.535) {
            col = lin(vec3(1.0, 0.74, 0.04)); // melted cheddar ribbon
          } else if (u < 0.605) {
            col = mix(lin(vec3(0.28, 0.80, 0.10)), lin(vec3(0.76, 0.96, 0.35)), smoothNoise(local * 45.0));
          } else {
            // Juicy red tomato flesh with tiny pale seed pockets!
            float seed = step(0.82, hash3(local * 95.0));
            col = mix(lin(vec3(0.95, 0.12, 0.10)), lin(vec3(1.0, 0.85, 0.45)), 0.65 * seed);
          }
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })

  // Precompute 26 plump 3D teardrop sesame seeds scattered across the brioche dome!
  const rng = seededRandom((params.seed ^ 0x7b21) >>> 0, 'sesame')
  const seeds: { pos: T.Vector3; quat: T.Quaternion }[] = []
  const ringSpecs = [
    { count: 14, rFrac: 0.76, yFrac: 0.415 },
    { count: 9, rFrac: 0.48, yFrac: 0.472 },
    { count: 3, rFrac: 0.20, yFrac: 0.496 },
  ]
  for (const ring of ringSpecs) {
    for (let i = 0; i < ring.count; i++) {
      const a = (2 * Math.PI * (i + 0.15 + rng.next() * 0.7)) / ring.count + params.phase
      const r = params.radius * ring.rFrac
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const y = params.height * ring.yFrac
      const normal = new V(x / params.radius, 1.05, z / params.radius).normalize()
      const tang = new V(-Math.sin(a), 0, Math.cos(a))
      const spin = rng.next() * Math.PI * 2
      const along = tang.clone().multiplyScalar(Math.cos(spin)).addScaledVector(new V().crossVectors(normal, tang), Math.sin(spin)).normalize()
      const side = new V().crossVectors(normal, along).normalize()
      seeds.push({
        pos: new V(x, y, z),
        quat: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(side, normal, along)),
      })
    }
  }

  function garnish(group: T.Group, part: Part) {
    const sR = params.radius * 0.048
    for (const s of seeds) {
      if (!isPointOnPart(part, s.pos, params.radius * 0.35)) continue
      const seed = new T.Mesh(new T.SphereGeometry(sR, 8, 6), sesameMat)
      seed.scale.set(0.85, 0.36, 1.48)
      seed.position.copy(s.pos)
      seed.quaternion.copy(s.quat)
      outline(seed, 0.004)
      group.add(seed)
    }
  }

  return createSolidAppearance(surface, section, {
    outlineWidth: 0.014,
    garnish,
    partAwareGarnish: true,
    extraDisposables: [sesameMat],
  })
}
