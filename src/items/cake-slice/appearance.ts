import * as T from 'three'
import { outline } from '../../ink'
import type { Part } from '../../geometry/solid'
import {
  buildCartoonLeaf,
  cartoonLightingBlock,
  cartoonSectionVert,
  cartoonSurfaceVert,
  createSolidAppearance,
  isPointOnPart,
  shaderNoise,
} from '../common'
import type { CakeSlice } from '.'
import density from './density.json'

const V = T.Vector3

export function cakeSliceAppearance(params: CakeSlice) {
  const { length, width, height, berryShift } = params
  const cakeH = height * 0.84

  // Sculpted whipped-cream rosette material with crisp warm-peach fluted star-tip piping ridge shading!
  const creamMat = new T.ShaderMaterial({
    vertexShader: cartoonSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      `
      varying vec3 local, n, localNormal;
      void main() {
        vec3 N = normalize(n);
        float ang = atan(local.z, local.x);
        float ridge = 0.5 + 0.5 * sin(ang * 8.0 + local.y * 22.0);
        vec3 peakCol = lin(vec3(1.0, 0.995, 0.98));
        vec3 grooveCol = lin(vec3(0.98, 0.92, 0.84));
        vec3 col = mix(grooveCol, peakCol, smoothstep(0.18, 0.78, ridge));
        col = toonShade(col, N, vec3(0.91, 0.82, 0.74));
        col = animeGlint(col, N, vec2(-0.34, 0.54), vec2(5.2, 9.5), 0.3, vec2(-0.54, 0.34), vec3(1.0), 0.48);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })
  const berryMat = new T.ShaderMaterial({
    vertexShader: cartoonSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      `
      varying vec3 local, n, localNormal;
      void main() {
        vec3 N = normalize(n);
        float a = atan(local.z, local.x);
        float h = local.y;
        vec3 col = mix(lin(vec3(0.96, 0.08, 0.13)), lin(vec3(0.72, 0.02, 0.06)), 1.0 - smoothstep(-0.10, 0.10, h));
        vec2 sg = vec2(a * 3.8, h * 36.0);
        sg.x += 0.5 * mod(floor(sg.y), 2.0);
        vec2 sf = fract(sg) - 0.5;
        float dimple = 1.0 - smoothstep(0.16, 0.28, length(sf * vec2(1.0, 1.35)));
        float seed = 1.0 - smoothstep(0.06, 0.14, length(sf * vec2(1.1, 1.6)));
        col *= 1.0 - 0.28 * dimple;
        col = mix(col, lin(vec3(1.0, 0.86, 0.28)), 0.92 * seed);
        col = toonShade(col, N, vec3(0.42, 0.12, 0.16));
        col = animeGlint(
          col,
          N,
          vec2(-0.34, 0.52),
          vec2(4.6, 8.8),
          0.35,
          vec2(-0.52, 0.34),
          lin(vec3(1.0, 0.62, 0.58)),
          0.95
        );
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })

  const uniforms = {
    len: { value: length },
    wid: { value: width },
    cakeH: { value: cakeH },
    crustId: { value: density.crust.material },
    creamId: { value: density.cream.material },
    berryId: { value: density.strawberry.material },
  }

  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: cartoonSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      `
      varying vec3 local, n, localNormal;
      uniform float len, wid, cakeH;
      void main() {
        vec3 N = normalize(n);
        float v = clamp(local.y / cakeH + 0.5, 0.0, 1.0);
        float u = clamp(local.x / len + 0.5, 0.0, 1.0);
        vec3 col;
        vec3 shadowTint = vec3(0.74, 0.54, 0.42);
        bool isCream = false;

        // Top whipped-cream blanket + smooth frosted curved back edge with warm sculpted piping shading (NEVER blown-out flat white!)
        if (localNormal.y > 0.58 || (localNormal.x > 0.52 && u > 0.85)) {
          isCream = true;
          float wave = 0.5 + 0.5 * sin(local.z * 24.0 + local.x * 12.0 + sin(local.x * 8.0) * 1.2);
          float edgeShade = smoothstep(0.10, 0.92, u);
          vec3 creamWarm = lin(vec3(0.95, 0.86, 0.74));
          vec3 creamBright = lin(vec3(1.0, 0.97, 0.90));
          col = mix(creamWarm, creamBright, 0.42 + 0.46 * wave + 0.12 * edgeShade);
          shadowTint = vec3(0.84, 0.66, 0.52);
        } else if (v > 0.845) {
          isCream = true;
          col = lin(vec3(0.99, 0.95, 0.87));
          shadowTint = vec3(0.84, 0.66, 0.52);
        } else if (v < 0.145) {
          float crumb = hash3(local * 160.0);
          col = mix(lin(vec3(0.64, 0.30, 0.08)), lin(vec3(0.84, 0.48, 0.16)), 0.45 + 0.45 * crumb);
          shadowTint = vec3(0.44, 0.22, 0.10);
        } else if (v > 0.37 && v < 0.62) {
          isCream = true;
          col = lin(vec3(0.99, 0.95, 0.87));
          shadowTint = vec3(0.86, 0.68, 0.54);
          float jamLine = smoothstep(0.38, 0.41, v) * (1.0 - smoothstep(0.43, 0.46, v));
          col = mix(col, lin(vec3(0.90, 0.09, 0.20)), 0.85 * jamLine);
          // 3 explicit, neatly centered sliced strawberry hearts along the flank (ZERO stray clipped sliver at far-left tip!).
          float bv = (v - 0.515) / 0.086;
          float bTaper = mix(1.85, 2.55, clamp(bv * 0.5 + 0.5, 0.0, 1.0));
          float minD = 9.0;
          float bestBu = 0.0;
          float c0 = (u - 0.33) / 0.18;
          float c1 = (u - 0.56) / 0.18;
          float c2 = (u - 0.79) / 0.18;
          float d0 = length(vec2(c0 * bTaper * 0.55, bv));
          float d1 = length(vec2(c1 * bTaper * 0.55, bv));
          float d2 = length(vec2(c2 * bTaper * 0.55, bv));
          if (d0 < minD) { minD = d0; bestBu = c0; }
          if (d1 < minD) { minD = d1; bestBu = c1; }
          if (d2 < minD) { minD = d2; bestBu = c2; }
          if (minD < 1.0) {
            vec3 berryOuter = lin(vec3(0.94, 0.07, 0.14));
            vec3 berryHeart = lin(vec3(1.0, 0.78, 0.76));
            float vein = 0.5 + 0.5 * sin(atan(bv, bestBu) * 8.0);
            col = mix(berryHeart, berryOuter, smoothstep(0.22, 0.74, minD));
            col = mix(col, lin(vec3(1.0, 0.92, 0.90)), 0.22 * vein * (1.0 - smoothstep(0.3, 0.75, minD)));
            shadowTint = vec3(0.55, 0.14, 0.18);
          }
        } else {
          // Soft warm butter-vanilla chiffon sponge flank!
          float pore = smoothstep(0.62, 0.86, smoothNoise(local * 78.0));
          col = mix(lin(vec3(0.98, 0.82, 0.36)), lin(vec3(0.88, 0.64, 0.20)), 0.38 * pore);
          shadowTint = vec3(0.68, 0.42, 0.16);
        }

        col = toonShade(col, N, shadowTint);
        if (isCream) {
          col = animeGlint(
            col,
            N,
            vec2(-0.34, 0.54),
            vec2(5.2, 9.6),
            0.35,
            vec2(-0.54, 0.34),
            lin(vec3(1.0, 0.98, 0.92)),
            0.48
          );
          // Soft glossy sheen across the top whipped cream dome so top surface reads rich and 3D!
          if (localNormal.y > 0.60) {
            float topGloss = 1.0 - smoothstep(0.08, 0.26, length(vec2(u - 0.36, local.z / max(wid, 0.1) + 0.08)));
            col = mix(col, lin(vec3(1.0, 0.995, 0.97)), 0.42 * topGloss);
          }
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
      uniform float len, wid, cakeH, crustId, creamId, berryId;
      void main() {
        float v = clamp(local.y / cakeH + 0.5, 0.0, 1.0);
        float u = clamp(local.x / len + 0.5, 0.0, 1.0);
        float halfW = wid * 0.5 * (0.068 + 0.932 * u);
        float edgeDist = halfW - abs(local.z);
        // Vivid, moist, high-contrast freshly cut sponge cake interior (richer & warmer than exterior!)
        float pore = smoothstep(0.56, 0.84, smoothNoise(local * 76.0));
        vec3 col = mix(lin(vec3(1.0, 0.80, 0.22)), lin(vec3(0.84, 0.52, 0.08)), 0.52 * pore);
        // Subtle toasted-sponge border line where sponge meets cream for sharp layer separation!
        float seamShade = (1.0 - smoothstep(0.0, 0.028, abs(v - 0.37))) + (1.0 - smoothstep(0.0, 0.028, abs(v - 0.62)));
        col *= 1.0 - 0.22 * clamp(seamShade, 0.0, 1.0);

        if (abs(region - crustId) < 0.1) {
          col = lin(vec3(0.58, 0.24, 0.06)) * (0.88 + 0.18 * hash3(local * 170.0));
        } else if (abs(region - creamId) < 0.1 || abs(region - berryId) < 0.1) {
          // Pure crisp snowy whipped-cream contrast band!
          col = lin(vec3(1.0, 0.985, 0.94)) * (0.97 + 0.03 * smoothNoise(local * 45.0));
          if (v > 0.36 && v < 0.64) {
            // Vivid ruby-crimson strawberry jam ribbon soaking subtly into the cream!
            float jamLine = smoothstep(0.375, 0.405, v) * (1.0 - smoothstep(0.435, 0.470, v));
            col = mix(col, lin(vec3(0.94, 0.06, 0.16)), 0.92 * jamLine);
            // Cleanly spaced interior sliced strawberries strictly inset from outer corners (ZERO corner-seam butterfly pinch!).
            if (edgeDist > 0.065) {
              float nz = local.z / max(halfW - 0.05, 0.08);
              float bv = (v - 0.52) / 0.088;
              float bTaper = mix(1.75, 2.35, clamp(bv * 0.5 + 0.5, 0.0, 1.0));
              float minD = 9.0;
              float bestBu = 0.0;
              // 2 symmetric berries on wide cuts, 1 centered berry on narrow front cuts!
              if (halfW > wid * 0.26) {
                float bL = (nz + 0.44) / 0.42;
                float bR = (nz - 0.44) / 0.42;
                float dL = length(vec2(bL * bTaper * 0.58, bv));
                float dR = length(vec2(bR * bTaper * 0.58, bv));
                if (dL < minD) { minD = dL; bestBu = bL; }
                if (dR < minD) { minD = dR; bestBu = bR; }
              } else {
                float bC = nz / 0.52;
                minD = length(vec2(bC * bTaper * 0.58, bv));
                bestBu = bC;
              }
              if (minD < 1.0) {
                vec3 berryOuter = lin(vec3(0.94, 0.05, 0.12));
                vec3 berryHeart = lin(vec3(1.0, 0.84, 0.82));
                float vein = 0.5 + 0.5 * sin(atan(bv, bestBu) * 8.0);
                col = mix(berryHeart, berryOuter, smoothstep(0.22, 0.74, minD));
                col = mix(col, lin(vec3(1.0, 0.95, 0.93)), 0.28 * vein * (1.0 - smoothstep(0.25, 0.75, minD)));
              }
            }
          }
        }
        // Crisp dark inner-cut perimeter bevel tint so newly cut interior pops decisively from exterior flanks!
        float cutFrame = 1.0 - smoothstep(0.0, 0.045, edgeDist);
        col *= 1.0 - 0.12 * cutFrame;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })

  function buildFlutedRosette(r: number) {
    const pts: T.Vector2[] = [
      new T.Vector2(0.01, 0),
      new T.Vector2(r * 1.08, 0.01),
      new T.Vector2(r * 0.94, r * 0.34),
      new T.Vector2(r * 0.68, r * 0.62),
      new T.Vector2(r * 0.36, r * 0.82),
      new T.Vector2(0.01, r * 0.94),
    ]
    const geo = new T.LatheGeometry(pts, 24)
    const posAttr = geo.attributes.position
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i),
        py = posAttr.getY(i),
        pz = posAttr.getZ(i)
      const rad = Math.hypot(px, pz)
      if (rad > 0.015) {
        const a = Math.atan2(pz, px)
        const flute = 1 + 0.20 * Math.sin(a * 8 + py * 20)
        posAttr.setXYZ(i, px * flute, py, pz * flute)
      }
    }
    geo.computeVertexNormals()
    return geo
  }

  function garnish(group: T.Group, part: Part) {
    // 1. Fluted 3D piped whipped-cream rosette + plump glossy 3D strawberry + arched folded cartoon calyx leaves!
    const topY = cakeH * 0.5 + height * 0.022
    const berryX = length * 0.19
    const berryZ = berryShift * width * 0.55
    const crownAnchor = new V(berryX, topY, berryZ)
    if (isPointOnPart(part, crownAnchor, length * 0.25)) {
      const crown = new T.Group()
      crown.position.copy(crownAnchor)

      const swirlR = width * 0.17
      const swirl = new T.Mesh(buildFlutedRosette(swirlR), creamMat)
      outline(swirl, 0.008)
      swirl.castShadow = true
      crown.add(swirl)

      const bScale = width * 0.195
      const berryPts: T.Vector2[] = [
        new T.Vector2(0.004, -0.78 * bScale),
        new T.Vector2(0.55 * bScale, -0.72 * bScale),
        new T.Vector2(0.88 * bScale, -0.45 * bScale),
        new T.Vector2(0.95 * bScale, -0.05 * bScale),
        new T.Vector2(0.82 * bScale, 0.38 * bScale),
        new T.Vector2(0.54 * bScale, 0.78 * bScale),
        new T.Vector2(0.24 * bScale, 1.02 * bScale),
        new T.Vector2(0.004, 1.10 * bScale),
      ]
      const berryGroup = new T.Group()
      berryGroup.position.set(0, swirlR * 1.24, 0)
      berryGroup.rotation.set(0.16, 0.25, -0.22)
      const berry = new T.Mesh(new T.LatheGeometry(berryPts, 22), berryMat)
      outline(berry, 0.009)
      berry.castShadow = true
      berryGroup.add(berry)

      // 6 lush, gracefully arched folded cartoon calyx leaves hugging the base shoulder of the strawberry!
      for (let s = 0; s < 6; s++) {
        const sa = (2 * Math.PI * s) / 6 + 0.42
        const leafHolder = new T.Group()
        leafHolder.position.set(0, -0.46 * bScale, 0)
        leafHolder.rotation.y = sa
        const leaf = buildCartoonLeaf(bScale * 1.18, bScale * 0.34, bScale * 0.24, 0.08, [
          0x8ff52a,
          0x38c210,
          0x128408,
        ])
        leaf.position.set(bScale * 0.38, 0.02 * bScale, 0)
        leaf.rotation.z = -0.34
        leafHolder.add(leaf)
        berryGroup.add(leafHolder)
      }
      crown.add(berryGroup)
      group.add(crown)
    }

    // 2. Decorative miniature fluted piped cream rosettes tucked neatly inside the curved back top rim!
    for (const frac of [-0.30, 0, 0.30]) {
      const w = frac
      const bx = length * 0.40 + (1 - 4 * w * w) * 0.08 * length
      const bz = w * width * 0.80
      const pAnchor = new V(bx, topY, bz)
      if (!isPointOnPart(part, pAnchor, length * 0.20)) continue
      const puff = new T.Mesh(buildFlutedRosette(width * 0.082), creamMat)
      puff.position.set(bx, topY, bz)
      outline(puff, 0.004)
      group.add(puff)
    }
  }

  return createSolidAppearance(surface, section, {
    outlineWidth: 0.014,
    garnish,
    partAwareGarnish: true,
    extraDisposables: [creamMat, berryMat],
  })
}
