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
import type { PlushBear } from '.'
import density from './density.json'

const V = T.Vector3

export function plushBearAppearance(params: PlushBear) {
  const furs = [
    [new T.Color('#c27a3e'), new T.Color('#f7dfc0'), '#e0333f', '#78101c'], // Honey Caramel + Crimson Bow
    [new T.Color('#a46234'), new T.Color('#f4dbb6'), '#1ea896', '#0c524a'], // Cocoa Teddy + Mint Ribbon
    [new T.Color('#d8a066'), new T.Color('#fff2dc'), '#e84a7f', '#7a163b'], // Cream Latte + Berry Bow
  ] as const
  const pick = furs[Math.floor(params.furTone * furs.length) % furs.length]

  const eyeMat = createGarnishMaterial('#120e12', { shadowHex: '#050406', gloss: 0.95 })
  const catchlightMat = new T.MeshBasicMaterial({ color: 0xffffff })
  const bowMat = createGarnishMaterial(pick[2], { shadowHex: pick[3], gloss: 0.65 })
  const earFurMat = createGarnishMaterial('#' + pick[0].getHexString(), {
    shadowHex: '#' + pick[0].clone().multiplyScalar(0.42).getHexString(),
    gloss: 0.15,
  })
  const innerEarMat = createGarnishMaterial('#' + pick[1].getHexString(), {
    shadowHex: '#c48e66',
    gloss: 0.1,
  })

  const { height, radius } = params
  const uniforms = {
    height: { value: height },
    rad: { value: radius },
    furCol: { value: pick[0] },
    bellyCol: { value: pick[1] },
    cottonId: { value: density.cotton.material },
    pelletId: { value: density.pellets.material },
  }

  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: cartoonSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      `
      varying vec3 local, n, localNormal;
      uniform float height, rad;
      uniform vec3 furCol, bellyCol;
      void main() {
        vec3 N = normalize(n);
        float u = clamp(local.y / height + 0.5, 0.0, 1.0);

        // Cozy tactile teddy plush fleece weave texture.
        float tuft = smoothNoise(local * 46.0) * 0.55 + smoothNoise(local * 95.0) * 0.30 + hash3(local * 180.0) * 0.15;
        vec3 col = furCol * (0.90 + 0.22 * tuft);
        bool isGlossyNose = false;

        // Soft cream oval belly patch on front torso (+Z) with crisp stitched edge!
        if (local.z > rad * 0.22 && u > 0.12 && u < 0.48 && abs(local.x) < rad * 0.58) {
          float bd = length(vec2(local.x / (rad * 0.45), (u - 0.30) / 0.155));
          float patchMask = 1.0 - smoothstep(0.92, 1.02, bd);
          col = mix(col, bellyCol * (0.95 + 0.08 * tuft), patchMask);
          float stitchRing = 1.0 - smoothstep(0.024, 0.052, abs(bd - 0.87));
          float dash = step(0.45, fract(atan(local.y + 0.2 * height, local.x) * 4.5));
          col = mix(col, furCol * 0.40, 0.58 * stitchRing * dash);
        }

        // Plump cream muzzle + crisp slice-clean glossy brown nose + cute stitched inverted-Y smile!
        if (local.z > rad * 0.62 && u > 0.63 && u < 0.82 && abs(local.x) < rad * 0.48) {
          float md = length(vec2(local.x / (rad * 0.36), (u - 0.725) / 0.072));
          float mMask = 1.0 - smoothstep(0.84, 1.04, md);
          col = mix(col, bellyCol * (0.96 + 0.06 * tuft), mMask);

          // Glossy dark-chocolate rounded button nose (painted flush on the sculpted muzzle -> slices cleanly!)
          vec2 np = vec2(local.x / (rad * 0.145), (u - 0.748) / 0.032);
          float nd = length(np);
          if (nd < 1.0) {
            isGlossyNose = true;
            col = lin(vec3(0.18, 0.08, 0.04));
            // Crisp white anime highlight dot on the glossy button nose!
            if (length(np - vec2(-0.34, 0.34)) < 0.26) col = lin(vec3(1.0, 0.96, 0.92));
          }

          // Adorable dark-brown embroidered inverted-Y teddy smile directly below the nose!
          float philtrum = (1.0 - smoothstep(0.008, 0.016, abs(local.x))) * step(0.692, u) * step(u, 0.722);
          float smileX = abs(local.x / rad);
          float smileTargetY = 0.688 + 0.055 * pow(max(0.0, smileX - 0.03), 1.6);
          float smileCurve = (1.0 - smoothstep(0.005, 0.011, abs(u - smileTargetY))) * step(smileX, 0.175);
          float mouth = max(philtrum, smileCurve);
          if (mMask > 0.4) {
            col = mix(col, lin(vec3(0.16, 0.07, 0.03)), 0.92 * mouth);
          }
        }

        // Soft warm rosy cheek blush painted neatly INSIDE the head face (zero silhouette overhang!)
        if (local.z > rad * 0.42 && u > 0.70 && u < 0.84) {
          vec2 ch = vec2((abs(local.x) - rad * 0.44) / (rad * 0.16), (u - 0.765) / 0.038);
          float chMask = 1.0 - smoothstep(0.35, 1.0, length(ch));
          col = mix(col, lin(vec3(1.0, 0.48, 0.56)), 0.42 * chMask);
        }

        // Soft cream/blush inner ear hollows centered neatly inside both round ears!
        if (u > 0.85 && abs(local.x) > rad * 0.62 && local.z > 0.01) {
          vec2 earC = vec2((abs(local.x) - rad * 0.84) / (rad * 0.20), (u - 0.935) / 0.062);
          float ed = length(earC);
          col = mix(col, mix(bellyCol, lin(vec3(1.0, 0.74, 0.72)), 0.30), 1.0 - smoothstep(0.50, 0.80, ed));
        }

        // Adorable cream paw-pad ovals on the front soles of the seated feet!
        if (u < 0.28 && local.z > rad * 1.10) {
          vec2 pawP = vec2((abs(local.x) - rad * 0.62) / (rad * 0.23), (u - 0.15) / 0.092);
          float pd = length(pawP);
          col = mix(col, bellyCol, 1.0 - smoothstep(0.65, 0.86, pd));
        }

        // Warm plush velvet shading + soft golden backlit rim fuzz!
        col = toonShade(col, N, vec3(0.44, 0.25, 0.17));
        float fuzzRim = pow(1.0 - max(N.z, 0.0), 2.5) * smoothstep(-0.2, 0.65, N.y);
        col += furCol * 0.24 * fuzzRim;
        if (isGlossyNose) {
          col = animeGlint(col, N, vec2(-0.34, 0.52), vec2(5.2, 9.5), 0.3, vec2(-0.54, 0.34), vec3(1.0), 0.65);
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
      uniform float height, rad;
      uniform vec3 furCol;
      uniform float cottonId, pelletId;
      void main() {
        // Warm cocoa felt outer skin border!
        vec3 col = furCol * 0.72;
        if (abs(region - cottonId) < 0.1) {
          // Warm cozy quilted cream cotton stuffing (rich warm tan-cream clouds -> NEVER blows out to blinding flat white!)
          float puff1 = smoothNoise(local * 18.0);
          float puff2 = smoothNoise(local * 44.0);
          float cloud = sin(local.y * 24.0 + puff1 * 4.5) * cos(local.z * 24.0 - puff2 * 4.0);
          vec3 warmCream = lin(vec3(0.95, 0.88, 0.76));
          vec3 tuftShade = lin(vec3(0.76, 0.62, 0.46));
          col = mix(tuftShade, warmCream, 0.45 + 0.35 * puff2 + 0.20 * (cloud * 0.5 + 0.5));
          // Crisp unmistakable stitched plush crimson heart using exact 2D heart SDF (deep top V-cleft + sharp tip!)
          vec2 hp = vec2(abs(local.z) / (rad * 0.36), (local.y + height * 0.04) / (rad * 0.36) + 0.42);
          float hSDF;
          if (hp.y + hp.x > 1.0) {
            hSDF = length(hp - vec2(0.25, 0.75)) - 0.3535;
          } else {
            float d1 = length(hp - vec2(0.0, 1.0));
            float d2 = length(hp - 0.5 * max(hp.x + hp.y, 0.0));
            hSDF = min(d1, d2) * sign(hp.x - hp.y);
          }
          if (hSDF < 0.04 && abs(local.x) < rad * 0.34) {
            vec3 heartCol = mix(lin(vec3(0.94, 0.10, 0.22)), lin(vec3(1.0, 0.44, 0.50)), 0.35 * puff2);
            if (hSDF > -0.045) heartCol = lin(vec3(0.56, 0.06, 0.12));
            col = heartCol;
          }
          // Soft organic curved bottom beanbag pouch basin spanning the lower seat smoothly (ZERO hard 90° box!)
          float pouchArcY = -height * 0.32 + 0.045 * cos(local.z * 3.8);
          bool inSoftPouch = local.y < pouchArcY;
          if (inSoftPouch) {
            vec3 g = local * 18.0;
            g.z += 0.5 * mod(floor(g.y), 2.0);
            g.x += 0.5 * mod(floor(g.z), 2.0);
            vec3 cell = floor(g);
            vec3 jitter = vec3(hash3(cell) - 0.5, hash3(cell + 13.7) - 0.5, hash3(cell + 29.1) - 0.5) * 0.26;
            vec3 f = fract(g) - 0.5 - jitter;
            float h = hash3(cell + 7.3);
            float d = length(f);
            float bead = 1.0 - smoothstep(0.28, 0.36, d);
            float beadRim = (1.0 - smoothstep(0.32, 0.42, d)) * (1.0 - bead);
            float shine = 1.0 - smoothstep(0.05, 0.14, length(f - vec3(-0.09, 0.09, 0.0)));
            vec3 pouchBg = lin(vec3(0.68, 0.54, 0.38));
            vec3 beadCol = mix(lin(vec3(0.90, 0.54, 0.12)), lin(vec3(1.0, 0.78, 0.28)), h);
            beadCol = mix(beadCol, lin(vec3(1.0, 0.97, 0.86)), 0.60 * shine);
            vec3 pouchCol = mix(pouchBg, lin(vec3(0.40, 0.25, 0.10)), 0.70 * beadRim);
            pouchCol = mix(pouchCol, beadCol, bead);
            // Crisp stitched fabric seam curve along top of pouch!
            if (abs(local.y - pouchArcY) < 0.016) pouchCol = lin(vec3(0.42, 0.26, 0.14));
            col = pouchCol;
          }
        } else if (abs(region - pelletId) < 0.1) {
          // Soft organic stitched burlap pouch filled with staggered smooth glossy amber pellets (ZERO grid waffle!)
          vec3 g = local * 18.0;
          g.z += 0.5 * mod(floor(g.y), 2.0);
          g.x += 0.5 * mod(floor(g.z), 2.0);
          vec3 cell = floor(g);
          vec3 jitter = vec3(hash3(cell) - 0.5, hash3(cell + 13.7) - 0.5, hash3(cell + 29.1) - 0.5) * 0.26;
          vec3 f = fract(g) - 0.5 - jitter;
          float h = hash3(cell + 7.3);
          float d = length(f);
          float bead = 1.0 - smoothstep(0.28, 0.36, d);
          float beadRim = (1.0 - smoothstep(0.32, 0.42, d)) * (1.0 - bead);
          float shine = 1.0 - smoothstep(0.05, 0.14, length(f - vec3(-0.09, 0.09, 0.0)));
          vec3 pouchBg = lin(vec3(0.66, 0.52, 0.36));
          vec3 beadCol = mix(lin(vec3(0.88, 0.52, 0.12)), lin(vec3(1.0, 0.78, 0.28)), h);
          beadCol = mix(beadCol, lin(vec3(1.0, 0.97, 0.86)), 0.60 * shine);
          col = mix(pouchBg, lin(vec3(0.38, 0.24, 0.10)), 0.72 * beadRim);
          col = mix(col, beadCol, bead);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })

  function garnish(group: T.Group, part: Part) {
    // 0. Two plump, wide-based circular 3D teddy ears deeply embedded into upper-left & upper-right skull (ZERO stalk pinch!)
    for (const side of [-1, 1]) {
      const earAnchor = new V(side * radius * 0.62, height * 0.425, 0)
      if (!isPointOnPart(part, earAnchor, radius * 0.42)) continue
      const earGroup = new T.Group()
      earGroup.position.copy(earAnchor)
      earGroup.rotation.z = -side * 0.38
      const earOuter = new T.Mesh(new T.SphereGeometry(radius * 0.32, 18, 14), earFurMat)
      earOuter.scale.set(1.0, 1.0, 0.56)
      outline(earOuter, 0.011)
      earOuter.castShadow = true
      earGroup.add(earOuter)
      const earInner = new T.Mesh(new T.SphereGeometry(radius * 0.19, 14, 10), innerEarMat)
      earInner.position.set(0, -radius * 0.01, radius * 0.12)
      earInner.scale.set(1.0, 1.0, 0.42)
      earGroup.add(earInner)
      group.add(earGroup)
    }

    // 1. Two adorable glossy 3D jet-black button eyes with white anime catchlights (well off x=0 so cuts split them cleanly!)
    const eyeY = height * 0.328
    const eyeZ = radius * 0.81
    const eyeX = radius * 0.30
    const eyeR = radius * 0.102
    for (const side of [-1, 1]) {
      const pos = new V(side * eyeX, eyeY, eyeZ)
      if (!isPointOnPart(part, pos, radius * 0.24)) continue
      const eye = new T.Mesh(new T.SphereGeometry(eyeR, 14, 12), eyeMat)
      eye.position.copy(pos)
      eye.scale.set(1, 1.08, 0.72)
      outline(eye, 0.005)
      group.add(eye)
      const spec = new T.Mesh(new T.SphereGeometry(eyeR * 0.35, 8, 8), catchlightMat)
      spec.position.set(pos.x - eyeR * 0.26, pos.y + eyeR * 0.32, pos.z + eyeR * 0.62)
      group.add(spec)
    }

    // 2. Part-aware 3D satin bow tie split cleanly into left wing, right wing, and intact center knot!
    // Left wing attaches ONLY to left half, right wing ONLY to right half -> zero floating propeller bow on slice!
    const bowY = height * 0.078
    const bowZ = radius * 0.58
    if (!part.caps.length) {
      const knot = new T.Mesh(new T.SphereGeometry(radius * 0.09, 12, 10), bowMat)
      knot.position.set(0, bowY, bowZ)
      knot.scale.set(1.0, 0.86, 0.76)
      outline(knot, 0.006)
      group.add(knot)
    }
    for (const side of [-1, 1]) {
      const wingPos = new V(side * radius * 0.18, bowY, bowZ - radius * 0.02)
      if (!isPointOnPart(part, wingPos, radius * 0.16)) continue
      const wing = new T.Mesh(new T.SphereGeometry(radius * 0.16, 14, 10), bowMat)
      wing.position.copy(wingPos)
      wing.scale.set(1.22, 0.82, 0.48)
      wing.rotation.z = side * 0.22
      wing.rotation.y = -side * 0.28
      outline(wing, 0.006)
      group.add(wing)
    }
  }

  return createSolidAppearance(surface, section, {
    outlineWidth: 0.013,
    garnish,
    partAwareGarnish: true,
    extraDisposables: [eyeMat, catchlightMat, bowMat, earFurMat, innerEarMat],
  })
}
