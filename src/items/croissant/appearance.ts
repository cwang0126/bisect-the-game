import * as T from 'three'
import {
  cartoonLightingBlock,
  cartoonSectionVert,
  cartoonSurfaceVert,
  createSolidAppearance,
  shaderNoise,
} from '../common'
import type { Croissant } from '.'
import density from './density.json'

export function croissantAppearance(params: Croissant) {
  const uniforms = {
    arcR: { value: params.arcRadius },
    bend: { value: params.bend },
    offset: { value: params.offset },
    rad: { value: params.radius },
    fillId: { value: density.filling.material },
  }
  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: cartoonSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      `
      varying vec3 local, n, localNormal;
      uniform float arcR, bend, offset, rad;
      void main() {
        vec3 N = normalize(n);
        // Match the forward-curving U-horseshoe spine centered at (0, 0, +offset)!
        float a = atan(local.x, -(local.z - offset));
        float distCenter = clamp(abs(a / max(bend, 0.1)), 0.0, 1.0);

        // Authentic chevron/diamond overlapping flaky French croissant pastry wraps!
        float chevron = distCenter * 2.5 - 0.18 * (local.y / max(rad, 0.05));
        float f = fract(chevron);
        // Crisp stepped flaky flap edge where each dough triangle overlaps the next!
        float flapShadow = 1.0 - smoothstep(0.0, 0.14, min(f, 1.0 - f));
        float flakyLip = smoothstep(0.08, 0.18, f) * (1.0 - smoothstep(0.20, 0.34, f));

        vec3 butterFold = lin(vec3(0.99, 0.86, 0.48)); // pale golden-butter flaky edge
        vec3 goldenBake = lin(vec3(0.89, 0.48, 0.08)); // warm French bakery amber crust
        vec3 caramelTop = lin(vec3(0.56, 0.21, 0.025)); // crisp toasted ridge & pointed horn tips

        float topBake = smoothstep(-rad * 0.16, rad * 0.44, local.y);
        vec3 col = mix(butterFold, goldenBake, 0.36 + 0.56 * topBake);
        float tipToast = smoothstep(0.55, 0.96, distCenter);
        col = mix(col, caramelTop, clamp(0.42 * smoothstep(0.3, 0.85, f) * topBake + 0.52 * tipToast, 0.0, 0.80));
        // Crisp overlap flap seam + bright flaky lifted dough edge!
        col = mix(col, lin(vec3(0.46, 0.19, 0.03)), 0.38 * flapShadow);
        col = mix(col, butterFold, 0.34 * flakyLip * topBake);

        // Subtle crispy puff-pastry flake blister micro-texture!
        float flake = smoothNoise(local * 46.0) * 0.55 + hash3(local * 140.0) * 0.45;
        col *= 0.90 + 0.20 * flake;

        col = toonShade(col, N, vec3(0.58, 0.28, 0.08));
        // Soft satin egg-wash sheen (zero wet plastic stripes!)
        col = animeGlint(
          col,
          N,
          vec2(-0.34, 0.54),
          vec2(4.4, 8.2),
          0.30,
          vec2(-0.54, 0.36),
          lin(vec3(1.0, 0.90, 0.58)),
          0.22 * (1.0 - 0.5 * flapShadow)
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
      uniform float arcR, offset, rad, fillId;
      void main() {
        vec2 crossPt = vec2(length(vec2(local.x, -(local.z - offset))) - arcR, local.y) / max(rad, 0.05);
        float r = length(crossPt);
        // Mouthwatering airy golden-butter French croissant HONEYCOMB cross-section (ZERO dark brown central pipe!)
        // Multi-scale irregular organic alveoli pockets scattered across creamy laminated butter dough!
        vec3 g1 = local * 24.0;
        vec3 c1 = floor(g1);
        vec3 j1 = vec3(hash3(c1) - 0.5, hash3(c1 + 11.3) - 0.5, hash3(c1 + 23.7) - 0.5) * 0.32;
        float d1 = length((fract(g1) - 0.5 - j1) * vec3(1.0, 1.35, 1.0));
        float hole1 = step(0.42, hash3(c1 + 4.1)) * (1.0 - smoothstep(0.16, 0.34, d1));

        vec3 g2 = local * 42.0;
        vec3 c2 = floor(g2);
        float d2 = length((fract(g2) - 0.5) * vec3(1.2, 1.4, 1.2));
        float hole2 = step(0.55, hash3(c2 + 9.2)) * (1.0 - smoothstep(0.14, 0.30, d2));

        float swirl = 0.5 + 0.5 * sin(r * 18.0 + smoothNoise(local * 18.0) * 3.2);
        vec3 paleButter = lin(vec3(1.0, 0.93, 0.62));
        vec3 richButter = lin(vec3(0.92, 0.72, 0.30));
        vec3 pocketAmber = lin(vec3(0.68, 0.42, 0.12));
        vec3 flakyCrust = lin(vec3(0.58, 0.22, 0.03));

        vec3 col = mix(richButter, paleButter, 0.45 + 0.45 * swirl);
        col = mix(col, pocketAmber, clamp(0.62 * hole1 + 0.45 * hole2, 0.0, 0.78));

        // Dense eccentric laminated butter-almond core reads as richer golden-amber buttery honey swirl (NOT a brown mud pipe!)
        if (abs(region - fillId) < 0.1) {
          col = mix(col, lin(vec3(0.96, 0.68, 0.14)), 0.48);
        }
        // Thin crisp caramelized flaky pastry crust framing the outer edge!
        col = mix(col, flakyCrust, smoothstep(0.76, 0.94, r));

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })
  return createSolidAppearance(surface, section, { outlineWidth: 0.014 })
}
