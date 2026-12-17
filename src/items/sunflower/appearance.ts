import * as T from 'three'
import type { Part } from '../../geometry/solid'
import {
  buildCartoonLeaf,
  cartoonLightingBlock,
  cartoonSectionVert,
  cartoonSurfaceVert,
  createGarnishMaterial,
  createSolidAppearance,
  isPointOnPart,
  shaderNoise,
} from '../common'
import type { Sunflower } from '.'
import density from './density.json'

const V = T.Vector3

export function sunflowerAppearance(params: Sunflower) {
  const { headRadius, stemLength, bend, petalLength } = params
  const headX = stemLength * 0.34
  const headHeight = headRadius * 0.86
  const faceTilt = 0.36

  // Warm golden-orange inner crown petals (NO heavy outline so side edges never tangle into black noise!)
  const innerPetalMat = createGarnishMaterial('#ffba0a', {
    shadowHex: '#c45200',
    gloss: 0.42,
    side: T.DoubleSide,
  })

  const uniforms = {
    headR: { value: headRadius },
    headX: { value: headX },
    petalLen: { value: petalLength },
    tiltSlope: { value: Math.sin(faceTilt) * 0.65 },
    phase: { value: params.phase },
    petalId: { value: density.petals.material },
    stemId: { value: density.stem.material },
  }

  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: cartoonSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      `
      varying vec3 local, n, localNormal;
      uniform float headR, headX, petalLen, tiltSlope, phase;
      void main() {
        vec3 N = normalize(n);
        vec2 rel = vec2(local.x - headX, local.z);
        float r = length(rel);
        float ang = atan(rel.y, rel.x);
        // Untilt y into bloom-local height so seed disk & calyx map cleanly onto the tilted bloom face!
        float bloomY = local.y + local.z * tiltSlope;
        vec3 col;
        vec3 shadowTint = vec3(0.45, 0.34, 0.16);
        bool isSeedDisk = false;

        if (local.x < headX - headR * 0.82 && bloomY < -headR * 0.08 && abs(local.z) < headR * 0.75) {
          // Rich painterly emerald-forest green stem matching Carrot & Apple!
          float rib = 0.5 + 0.5 * sin(atan(local.y, local.z) * 14.0);
          col = mix(lin(vec3(0.14, 0.50, 0.07)), lin(vec3(0.36, 0.74, 0.10)), 0.40 + 0.50 * rib);
          shadowTint = vec3(0.20, 0.40, 0.12);
        } else if (r > headR * 0.985) {
          // Lush golden spoon-shaped petals with rich tangerine base & sunlit canary tips!
          float pFrac = clamp((r - headR * 0.98) / max(petalLen, 0.05), 0.0, 1.0);
          float vein = 0.5 + 0.5 * sin(ang * 48.0);
          vec3 baseOrange = lin(vec3(0.98, 0.44, 0.02));
          vec3 midGold = lin(vec3(1.0, 0.78, 0.04));
          vec3 tipSun = lin(vec3(1.0, 0.92, 0.22));
          col = mix(baseOrange, midGold, smoothstep(0.0, 0.42, pFrac));
          col = mix(col, tipSun, smoothstep(0.42, 0.95, pFrac));
          col *= 0.92 + 0.12 * vein;
          shadowTint = vec3(0.72, 0.36, 0.08);
        } else if (bloomY > 0.05) {
          // Iconic dark-chocolate Fibonacci phyllotaxis spiral seed disk + bright golden pollen halo!
          isSeedDisk = true;
          float rr = r / max(headR, 0.05);
          float sp1 = sin(rr * 38.0 - ang * 13.0 + phase);
          float sp2 = sin(rr * 38.0 + ang * 21.0 - phase);
          float seedCell = smoothstep(-0.2, 0.65, sp1 * sp2);
          vec3 darkCore = lin(vec3(0.16, 0.07, 0.025));
          vec3 roastSeed = lin(vec3(0.48, 0.23, 0.05));
          vec3 amberRing = lin(vec3(0.88, 0.50, 0.04));
          col = mix(darkCore, roastSeed, 0.25 + 0.75 * seedCell);
          float pollenRing = smoothstep(0.68, 0.90, rr);
          float florets = 0.5 + 0.5 * sin(ang * 32.0 + rr * 24.0);
          col = mix(col, mix(amberRing, lin(vec3(1.0, 0.78, 0.10)), 0.5 * florets), 0.88 * pollenRing);
          shadowTint = vec3(0.42, 0.22, 0.12);
        } else {
          // Sculpted leafy emerald green calyx sepals cupping the thick floral receptacle!
          float bract = 0.5 + 0.5 * sin(ang * 16.0);
          col = mix(lin(vec3(0.12, 0.44, 0.06)), lin(vec3(0.32, 0.68, 0.10)), 0.35 + 0.55 * bract);
          shadowTint = vec3(0.20, 0.38, 0.12);
        }

        col = toonShade(col, N, shadowTint);
        if (!isSeedDisk) {
          col = animeGlint(
            col,
            N,
            vec2(-0.32, 0.56),
            vec2(5.4, 9.6),
            0.35,
            vec2(-0.52, 0.36),
            lin(vec3(1.0, 0.94, 0.55)),
            0.46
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
      uniform float tiltSlope, petalId, stemId;
      void main() {
        float bloomY = local.y + local.z * tiltSlope;
        // Rich botanical cross-section: thick pale cream-green floral receptacle flesh + emerald calyx underside + dark seed cap!
        vec3 darkSeeds = lin(vec3(0.24, 0.11, 0.03));
        vec3 palePith = lin(vec3(0.92, 0.94, 0.68));
        vec3 greenCalyx = lin(vec3(0.26, 0.66, 0.14));
        vec3 col = mix(greenCalyx, palePith, smoothstep(-0.24, -0.10, bloomY));
        col = mix(col, darkSeeds, smoothstep(0.08, 0.18, bloomY));
        if (abs(region - petalId) < 0.1) {
          col = lin(vec3(1.0, 0.84, 0.12));
        } else if (abs(region - stemId) < 0.1) {
          col = lin(vec3(0.78, 0.94, 0.50));
        }
        col *= 0.94 + 0.08 * hash3(local * 240.0);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })

  function garnish(group: T.Group, part: Part) {
    // 1. Soft staggered inner-ring golden-amber 3D spoon petals (clean soft edges, ZERO noisy outline tangles!)
    const tiltSlope = Math.sin(faceTilt) * 0.65
    for (let p = 0; p < 16; p++) {
      const a = (2 * Math.PI * (p * 2 + 0.5)) / 32
      const ax = headX + Math.cos(a) * headRadius * 0.88
      const az = Math.sin(a) * headRadius * 0.88
      const ay = headHeight * 0.16 - az * tiltSlope
      const anchor = new V(ax, ay, az)
      if (!isPointOnPart(part, anchor, headRadius * 0.34)) continue
      const pLen = petalLength * 0.84
      const pWid = headRadius * 0.16
      const geo = new T.BufferGeometry()
      const pts: number[] = []
      const idx: number[] = []
      const steps = 6
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const w = pWid * Math.sin(Math.PI * Math.pow(t, 0.65))
        const x = t * pLen
        const y = headHeight * (0.10 * Math.sin(Math.PI * t) - 0.01 * t)
        pts.push(x, y - w * 0.10, -w, x, y + w * 0.06, 0, x, y - w * 0.10, w)
        if (i) {
          const b = 3 * (i - 1)
          idx.push(b, b + 1, b + 3, b + 1, b + 4, b + 3, b + 1, b + 2, b + 4, b + 2, b + 5, b + 4)
        }
      }
      geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
      geo.setIndex(idx)
      geo.computeVertexNormals()
      const petal = new T.Mesh(geo, innerPetalMat)
      petal.position.copy(anchor)
      petal.rotation.order = 'YXZ'
      petal.rotation.y = -a
      petal.rotation.z = -Math.sin(a) * faceTilt * 0.65
      petal.castShadow = true
      group.add(petal)
    }

    // 2. Two lush painterly Carrot/Apple-style folded 3D botanical leaves sprouting gracefully from stem nodes!
    const stemStart = headX - headRadius * 0.76 - 0.055
    for (const leafSpec of [
      { t: 0.42, side: 1, yaw: 0.68, roll: 0.25, pitch: 0.18, len: headRadius * 0.82, wid: headRadius * 0.28 },
      { t: 0.68, side: -1, yaw: -0.76, roll: -0.25, pitch: 0.12, len: headRadius * 0.72, wid: headRadius * 0.24 },
    ]) {
      const lx = stemStart - leafSpec.t * stemLength
      const ly = -headHeight * 0.42 + 0.03 * Math.sin(leafSpec.t * Math.PI * 1.4)
      const lz = bend * stemLength * leafSpec.t * leafSpec.t + 0.09 * Math.sin(leafSpec.t * Math.PI)
      const anchor = new V(lx, ly, lz)
      if (!isPointOnPart(part, anchor, headRadius * 0.42)) continue
      const leaf = buildCartoonLeaf(
        leafSpec.len,
        leafSpec.wid,
        headRadius * 0.09,
        leafSpec.roll,
        [0x8fe318, 0x45a308, 0x1b6604],
      )
      leaf.position.set(lx, ly + 0.03, lz + leafSpec.side * headRadius * 0.06)
      leaf.rotation.y = Math.PI + leafSpec.yaw
      leaf.rotation.z = leafSpec.pitch
      group.add(leaf)
    }
  }

  return createSolidAppearance(surface, section, {
    outlineWidth: 0.013,
    garnish,
    partAwareGarnish: true,
    extraDisposables: [innerPetalMat],
  })
}
