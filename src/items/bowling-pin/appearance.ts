import * as T from 'three'
import {
  cartoonLightingBlock,
  cartoonSectionVert,
  cartoonSurfaceVert,
  createSolidAppearance,
  shaderNoise,
} from '../common'
import type { BowlingPin } from '.'
import density from './density.json'

export function bowlingPinAppearance(params: BowlingPin) {
  const uniforms = {
    height: { value: params.height },
    rad: { value: params.radius },
    mapleId: { value: density.maple.material },
    baseId: { value: density.baseWeight.material },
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
      void main() {
        vec3 N = normalize(n);
        float u = clamp(local.y / height + 0.5, 0.0, 1.0);
        float ang = atan(local.z, local.x);

        // Slightly warmer ivory midtone so the crisp pure-white vertical Surlyn lacquer gloss streak POPS!
        vec3 col = lin(vec3(0.95, 0.93, 0.88));
        vec3 shadowTint = vec3(0.64, 0.70, 0.84);
        vec3 crimson = lin(vec3(0.92, 0.05, 0.09));
        vec3 gold = lin(vec3(0.98, 0.76, 0.14));

        // Iconic twin bold lacquered ruby-crimson neck bands + crisp thin gold pinstripes!
        float stripe1 = 1.0 - smoothstep(0.020, 0.025, abs(u - 0.745));
        float stripe2 = 1.0 - smoothstep(0.020, 0.025, abs(u - 0.808));
        float goldTrim = 1.0 - smoothstep(0.004, 0.008, abs(u - 0.776));
        float isStripe = max(stripe1, stripe2);
        col = mix(col, crimson, isStripe);
        col = mix(col, gold, 0.85 * goldTrim);
        shadowTint = mix(shadowTint, vec3(0.46, 0.12, 0.18), isStripe);

        // Classic vintage bowling-alley crimson & gold star emblem on the front belly (+Z)!
        vec2 bp = vec2((ang - 1.5708) * 1.15, (u - 0.34) * 3.8);
        float bd = length(bp);
        if (bd < 0.34) {
          float ring = 1.0 - smoothstep(0.02, 0.05, abs(bd - 0.28));
          col = mix(col, crimson, 0.90 * ring);
          // Crisp 5-point-inspired retro bowling star!
          float ba = atan(bp.y, bp.x) + 1.5708;
          float starR = 0.13 + 0.09 * cos(ba * 5.0);
          if (bd < starR) {
            col = crimson;
            if (bd < starR * 0.45) col = gold;
          }
        }

        // Crisp dark charcoal-rubber base bumper ring!
        if (u < 0.032) {
          col = lin(vec3(0.14, 0.16, 0.20));
          shadowTint = vec3(0.35, 0.38, 0.45);
        }

        col = toonShade(col, N, shadowTint);
        // Punchy continuous vertical glossy lacquer highlight streak + crisp head gloss dot!
        col = animeGlint(
          col,
          N,
          vec2(-0.34, 0.44),
          vec2(6.8, 3.6),
          0.18,
          vec2(-0.54, 0.28),
          lin(vec3(0.95, 0.98, 1.0)),
          0.95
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
      uniform float mapleId, baseId;
      void main() {
        // Pure crisp bright-white Surlyn enamel shell border!
        vec3 col = lin(vec3(0.99, 0.98, 0.95));
        if (abs(region - mapleId) < 0.1) {
          // Warm appetizing laminated honey-maple hardwood grain!
          float xPlank = floor((local.x + 0.5) * 14.0);
          float plankShift = hash2(vec2(xPlank, 3.7));
          float grain = 0.5 + 0.5 * sin(local.x * 78.0 + local.z * 52.0 + smoothNoise(local * 14.0) * 3.8 + plankShift * 6.0);
          vec3 paleMaple = lin(vec3(0.96, 0.80, 0.50));
          vec3 amberMaple = lin(vec3(0.76, 0.48, 0.18));
          col = mix(amberMaple, paleMaple, 0.35 + 0.55 * grain + 0.12 * (plankShift - 0.5));
        } else if (abs(region - baseId) < 0.1) {
          // Dense dark machined-steel weighted base plug!
          float sheen = 0.5 + 0.5 * sin(local.x * 38.0 + local.z * 38.0);
          col = mix(lin(vec3(0.20, 0.23, 0.29)), lin(vec3(0.42, 0.47, 0.55)), 0.38 + 0.35 * sheen);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })
  return createSolidAppearance(surface, section, { outlineWidth: 0.015 })
}
