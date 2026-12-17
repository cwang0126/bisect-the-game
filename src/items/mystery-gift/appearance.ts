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
import type { MysteryGift } from '.'
import density from './density.json'

const V = T.Vector3

export function mysteryGiftAppearance(params: MysteryGift) {
  // Festive foil-wrap + satin ribbon palettes: [wrapHex, ribbonHex, ribbonShadow, wrapShadow]
  const wraps: [string, string, string, [number, number, number]][] = [
    ['#e62a42', '#ffcf33', '#b87608', [0.46, 0.10, 0.18]], // Classic Festive Ruby + Gold Satin
    ['#1d72e8', '#ff4d84', '#9e1646', [0.16, 0.28, 0.56]], // Coastal Sapphire + Berry Ribbon
    ['#7a34d6', '#3ee6b5', '#10886b', [0.34, 0.14, 0.56]], // Royal Amethyst + Mint Foil
  ]
  const pick = wraps[Math.floor(params.wrapStyle * wraps.length) % wraps.length]
  const wrapCol = new T.Color(pick[0])
  const ribbonCol = new T.Color(pick[1])
  const ribbonMat = createGarnishMaterial(pick[1], { shadowHex: pick[2], gloss: 0.78 })
  const tagMat = createGarnishMaterial('#fff7e0', { shadowHex: '#d6b482', gloss: 0.25 })

  const halfSize = new V(params.sx * 0.5, params.sy * 0.5, params.sz * 0.5)
  const uniforms = {
    halfSize: { value: halfSize },
    wrapCol: { value: wrapCol },
    ribbonCol: { value: ribbonCol },
    wrapShadow: { value: new V(...pick[3]) },
    foamId: { value: density.foam.material },
    treasureId: { value: density.treasure.material },
  }

  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: cartoonSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      `
      varying vec3 local, n, localNormal;
      uniform vec3 halfSize, wrapCol, ribbonCol, wrapShadow;
      void main() {
        vec3 N = normalize(n);
        vec3 rel = local / halfSize;
        // Kraft cardboard hollow interior walls when sliced!
        if (max(max(abs(rel.x), abs(rel.y)), abs(rel.z)) < 0.86) {
          vec3 kraft = lin(vec3(0.76, 0.58, 0.36)) * (0.94 + 0.08 * hash3(local * 140.0));
          kraft = toonShade(kraft, N, vec3(0.55, 0.40, 0.28));
          gl_FragColor = vec4(kraft, 1.0);
          #include <colorspace_fragment>
          return;
        }

        // Festive foil gift-wrap pattern with crisp twinkling golden polka dots + subtle diagonal sheen!
        vec2 uvFace = abs(localNormal.y) > 0.5 ? rel.xz : abs(localNormal.x) > 0.5 ? rel.zy : rel.xy;
        vec2 dg = uvFace * 4.5;
        dg.x += 0.5 * mod(floor(dg.y), 2.0);
        vec2 df = fract(dg) - 0.5;
        float polka = 1.0 - smoothstep(0.14, 0.20, length(df));
        float star = 1.0 - smoothstep(0.08, 0.16, min(abs(df.x) + abs(df.y) * 2.2, abs(df.y) + abs(df.x) * 2.2));
        float diagShimmer = 0.5 + 0.5 * sin((uvFace.x + uvFace.y) * 14.0);
        vec3 col = mix(wrapCol, wrapCol * 1.18, 0.22 * diagShimmer);
        col = mix(col, mix(ribbonCol, lin(vec3(1.0, 0.98, 0.88)), 0.45), 0.72 * max(polka * 0.5, star));

        // Crisp dark contact shadow line directly underneath the overhanging box lid (rel.y ~ 0.68..0.75)!
        float lidSeam = 1.0 - smoothstep(0.0, 0.065, abs(rel.y - 0.72));
        if (abs(localNormal.y) < 0.5) {
          col *= 1.0 - 0.45 * lidSeam;
        }

        // Bold symmetric satin cross-ribbon bands with crisp golden edge trim!
        float ribX = 1.0 - smoothstep(0.145, 0.165, abs(rel.x));
        float ribZ = 1.0 - smoothstep(0.145, 0.165, abs(rel.z));
        float edgeX = 1.0 - smoothstep(0.008, 0.022, abs(abs(rel.x) - 0.135));
        float edgeZ = 1.0 - smoothstep(0.008, 0.022, abs(abs(rel.z) - 0.135));
        float rib = max(ribX, ribZ);
        float ribEdge = max(edgeX * step(abs(rel.x), 0.17), edgeZ * step(abs(rel.z), 0.17));
        vec3 satin = mix(ribbonCol, lin(vec3(1.0, 0.98, 0.90)), 0.25 * ribEdge);
        col = mix(col, satin, rib);

        col = toonShade(col, N, mix(wrapShadow, vec3(0.55, 0.48, 0.42), rib));
        // Glossy metallic foil gift-wrap specular glint!
        col = animeGlint(
          col,
          N,
          vec2(-0.34, 0.52),
          vec2(5.2, 8.8),
          0.35,
          vec2(-0.54, 0.34),
          lin(vec3(1.0, 0.96, 0.86)),
          mix(0.62, 0.85, rib)
        );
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
      uniform float foamId, treasureId;
      void main() {
        // Warm corrugated cardboard wall rim.
        vec3 col = lin(vec3(0.76, 0.54, 0.30)) * (0.92 + 0.10 * hash3(local * 180.0));
        if (abs(region - foamId) < 0.1) {
          // Rich deep royal-velvet gift box interior packed with bright rectangular confetti streamers & gold stars!
          // (Deep velvet contrast completely banishes any "Funfetti cake" confusion!)
          vec3 velvetDeep = lin(vec3(0.15, 0.08, 0.28));
          vec3 velvetMid = lin(vec3(0.26, 0.15, 0.46));
          col = mix(velvetDeep, velvetMid, 0.40 + 0.45 * smoothNoise(local * 24.0));
          vec3 g = local * 16.0;
          vec3 cell = floor(g);
          vec3 f = fract(g) - 0.5;
          float h = hash3(cell + 5.7);
          if (h > 0.44) {
            // Rotated crisp confetti strip / diamond ribbon!
            float ang = h * 6.283185;
            float ca = cos(ang), sa = sin(ang);
            vec2 q = vec2(f.x * ca - f.y * sa + f.z * 0.3, f.x * sa + f.y * ca);
            bool isStrip = abs(q.x) < 0.34 && abs(q.y) < 0.11;
            bool isStar = (abs(q.x) + abs(q.y) * 2.4 < 0.24) || (abs(q.y) + abs(q.x) * 2.4 < 0.24);
            if (isStrip || (h > 0.78 && isStar)) {
              col = h > 0.84
                ? lin(vec3(1.0, 0.86, 0.18)) // gleaming gold star
                : h > 0.70
                  ? lin(vec3(1.0, 0.24, 0.54)) // bright magenta ribbon
                  : h > 0.57
                    ? lin(vec3(0.18, 0.88, 1.0)) // bright cyan ribbon
                    : lin(vec3(0.36, 0.95, 0.52)); // mint ribbon
            }
          }
        } else if (abs(region - treasureId) < 0.1) {
          // Chunky dark-bronze-outlined beveled solid gold bullion ingots with clean anime specular shine streaks!
          float row = fract(local.y * 12.0);
          float colGrid = fract((local.x + local.z) * 7.5 + 0.5 * floor(local.y * 12.0));
          float border = step(row, 0.12) + step(0.88, row) + step(colGrid, 0.08) + step(0.92, colGrid);
          float diagShine = 1.0 - smoothstep(0.08, 0.22, abs(fract((local.x + local.y * 1.4 + local.z) * 4.5) - 0.5));
          vec3 goldBase = mix(lin(vec3(0.90, 0.58, 0.04)), lin(vec3(1.0, 0.86, 0.20)), smoothstep(0.15, 0.85, row));
          col = mix(goldBase, lin(vec3(1.0, 0.99, 0.82)), 0.78 * diagShine);
          if (border > 0.5) col = lin(vec3(0.42, 0.22, 0.03));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })

  function garnish(group: T.Group, part: Part) {
    const lidY = params.sy * 0.5
    const s = Math.min(params.sx, params.sz)

    // 1. Plush central 3D satin bow knot (only on intact box so slicing never straddles a floating knot over the cut!)
    if (!part.caps.length) {
      const knot = new T.Mesh(new T.SphereGeometry(s * 0.095, 14, 12), ribbonMat)
      knot.position.set(0, lidY + s * 0.055, 0)
      knot.scale.set(1.05, 0.78, 1.05)
      outline(knot, 0.008)
      knot.castShadow = true
      group.add(knot)
    }

    // 2. Four plush puffed 3D satin ribbon bow loops with tight outer-tip anchors so each half keeps ONLY its own loops!
    const loopAngles = [Math.PI * 0.22, Math.PI * 0.78, -Math.PI * 0.22, -Math.PI * 0.78]
    for (const ang of loopAngles) {
      const tipAnchor = new V(Math.cos(ang) * s * 0.25, lidY + s * 0.04, Math.sin(ang) * s * 0.25)
      if (!isPointOnPart(part, tipAnchor, s * 0.16)) continue
      const loopGroup = new T.Group()
      loopGroup.position.set(0, lidY + s * 0.035, 0)
      loopGroup.rotation.y = -ang
      const torus = new T.Mesh(new T.TorusGeometry(s * 0.135, s * 0.044, 10, 20), ribbonMat)
      torus.position.set(s * 0.145, s * 0.09, 0)
      torus.scale.set(1.20, 0.74, 1.44)
      torus.rotation.z = 0.28
      outline(torus, 0.008)
      torus.castShadow = true
      loopGroup.add(torus)
      group.add(loopGroup)
    }

    // 3. Two playful curving 3D satin ribbon tails resting cleanly across the lid!
    for (const tailAng of [Math.PI * 0.5, -Math.PI * 0.5]) {
      const anchor = new V(Math.cos(tailAng) * s * 0.28, lidY + s * 0.015, Math.sin(tailAng) * s * 0.28)
      if (!isPointOnPart(part, anchor, s * 0.14)) continue
      const tail = new T.Mesh(new T.BoxGeometry(s * 0.24, s * 0.024, s * 0.10), ribbonMat)
      tail.position.set(Math.cos(tailAng) * s * 0.24, lidY + s * 0.014, Math.sin(tailAng) * s * 0.24)
      tail.rotation.y = -tailAng + 0.18
      outline(tail, 0.006)
      group.add(tail)
    }

    // 4. Crisp cream gift-tag card placed cleanly in the OPEN front-right lid corner (zero overlap with bow loops!)
    const tagPos = new V(s * 0.34, lidY + s * 0.022, s * 0.33)
    if (isPointOnPart(part, tagPos, s * 0.18)) {
      const tag = new T.Mesh(new T.BoxGeometry(s * 0.20, s * 0.016, s * 0.135), tagMat)
      tag.position.copy(tagPos)
      tag.rotation.y = 0.42
      outline(tag, 0.006)
      group.add(tag)
      // Tiny ribbon eyelet dot on the tag corner
      const dot = new T.Mesh(new T.SphereGeometry(s * 0.018, 8, 6), ribbonMat)
      dot.position.set(tagPos.x - s * 0.055, tagPos.y + s * 0.01, tagPos.z - s * 0.03)
      group.add(dot)
    }
  }

  return createSolidAppearance(surface, section, {
    outlineWidth: 0.015,
    garnish,
    partAwareGarnish: true,
    extraDisposables: [ribbonMat, tagMat],
  })
}
