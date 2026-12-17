import * as T from 'three'
import {
  cartoonLightingBlock,
  cartoonSectionVert,
  cartoonSurfaceVert,
  createSolidAppearance,
  shaderNoise,
} from '../common'
import { bottleLiquidTopBand, bottleProfile, type DrinkBottle } from '.'
import density from './density.json'

export function drinkBottleAppearance(params: DrinkBottle) {
  // High-contrast vibrant soda flavors that POP crisply against the turquoise ocean & bright clouds!
  // [bottleGlassTint, labelPrimary, capAndAccent, liquidSoda]
  const palette = [
    [new T.Color('#ff7b14'), new T.Color('#1848b8'), new T.Color('#ff3e24'), new T.Color('#ff8c12')], // Tangy Orange Pop (hero!)
    [new T.Color('#ff7b14'), new T.Color('#1848b8'), new T.Color('#ff3e24'), new T.Color('#ff8c12')], // Tangy Orange Pop (seed 42!)
    [new T.Color('#e62856'), new T.Color('#1c2a5e'), new T.Color('#ffd018'), new T.Color('#f22e5c')], // Berry Fizz Soda
  ]
  const pick = palette[Math.floor(params.hue * palette.length) % palette.length]
  const liqTopU = bottleProfile[bottleLiquidTopBand(params.fillLevel) + 1][0] + 0.5
  const uniforms = {
    height: { value: params.height },
    rad: { value: params.radius },
    liqTopU: { value: liqTopU },
    glassCol: { value: pick[0] },
    bodyCol: { value: pick[1] },
    accentCol: { value: pick[2] },
    liqCol: { value: pick[3] },
    liqId: { value: density.liquid.material },
    capId: { value: density.cap.material },
  }
  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: cartoonSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      `
      varying vec3 local, n, localNormal;
      uniform float height, rad, liqTopU;
      uniform vec3 glassCol, bodyCol, accentCol, liqCol;
      void main() {
        vec3 N = normalize(n);
        float u = clamp(local.y / height + 0.5, 0.0, 1.0);
        float r = length(local.xz);
        float angle = atan(local.z, local.x);

        // Clean concave hollow PET plastic neck cavity (pure 2D radial test works cleanly on steeply sloped shoulders!).
        bool isInnerCavity = u > liqTopU - 0.03 && u < 0.905 && (
          dot(local.xz, localNormal.xz) < -0.015 * max(r, 0.01) ||
          (r < rad * 0.84 && localNormal.y > 0.65 && u < liqTopU + 0.03)
        );
        if (isInnerCavity) {
          if (localNormal.y > 0.65 && u < liqTopU + 0.03) {
            // Frothy sparkling soda top meniscus seen inside the open hollow neck!
            vec3 froth = mix(lin(vec3(1.0, 0.88, 0.56)), lin(vec3(1.0, 0.98, 0.92)), 0.55 + 0.35 * smoothNoise(local * 45.0));
            gl_FragColor = vec4(froth, 1.0);
          } else {
            // Clean glassy ice-tinted concave inner PET neck wall with soft specular curve (zero pinch artifacts!).
            float bowl = smoothstep(-0.6, 0.8, dot(N, normalize(vec3(0.45, -0.55, 0.60))));
            vec3 innerCol = mix(lin(vec3(0.46, 0.66, 0.78)), lin(vec3(0.84, 0.94, 0.99)), 0.25 + 0.70 * bowl);
            gl_FragColor = vec4(innerCol, 1.0);
          }
          #include <colorspace_fragment>
          return;
        }

        // Rich glossy translucent PET soda body: deep glowing amber edges + luminous bright core!
        float fresnel = pow(1.0 - max(N.z, 0.0), 1.8);
        vec3 sodaGlass = mix(glassCol * 1.12, glassCol * 0.44 + lin(vec3(0.35, 0.06, 0.01)), 0.58 * fresnel);
        // Clear pale-glass PET tint in the empty upper air headspace above liqTopU!
        float airHead = smoothstep(liqTopU - 0.008, liqTopU + 0.012, u) * (1.0 - smoothstep(0.895, 0.910, u));
        vec3 clearPet = mix(lin(vec3(0.76, 0.90, 0.97)), lin(vec3(0.48, 0.68, 0.80)), 0.55 * fresnel);
        sodaGlass = mix(sodaGlass, clearPet, 0.62 * airHead);
        float moldRing = 1.0 - smoothstep(0.0, 0.012, min(abs(u - 0.14), abs(u - 0.74)));
        sodaGlass *= 1.0 - 0.14 * moldRing;

        // Anti-aliased smooth wrap-around beverage label (ZERO jagged pixel stair-stepping!)
        float labelMask = smoothstep(0.215, 0.224, u) * (1.0 - smoothstep(0.666, 0.675, u));
        float capMask = smoothstep(0.898, 0.908, u);

        float lv = clamp((u - 0.22) / 0.45, 0.0, 1.0);
        float wave1 = 0.54 + 0.13 * sin(angle * 2.0 + 0.5);
        float wave2 = 0.26 + 0.09 * cos(angle * 2.0 - 0.4);
        vec3 labelCol = bodyCol;
        labelCol = mix(labelCol, lin(vec3(0.99, 0.99, 0.97)), smoothstep(wave1 - 0.016, wave1 + 0.016, lv));
        float sash = smoothstep(wave2 - 0.016, wave2 + 0.016, lv) * (1.0 - smoothstep(wave1 - 0.09, wave1 - 0.055, lv));
        labelCol = mix(labelCol, accentCol, sash);
        // Anti-aliased golden citrus starburst badge on the front (+Z)!
        vec2 front = vec2(angle - 1.5708, (lv - 0.54) * 1.45);
        float ed = length(front);
        float badgeWhite = 1.0 - smoothstep(0.325, 0.345, ed);
        float badgeCore = 1.0 - smoothstep(0.255, 0.275, ed);
        float star = min(abs(front.x) + abs(front.y) * 2.6, abs(front.y) + abs(front.x) * 2.6);
        float starMask = (1.0 - smoothstep(0.145, 0.168, star)) * (1.0 - smoothstep(0.215, 0.235, ed));
        labelCol = mix(labelCol, lin(vec3(1.0, 0.97, 0.86)), badgeWhite);
        labelCol = mix(labelCol, accentCol, badgeCore);
        labelCol = mix(labelCol, lin(vec3(1.0, 0.94, 0.38)), starMask);
        // Smooth crisp white top/bottom label trim & subtle dark edge seam
        float trimWhite = (1.0 - smoothstep(0.040, 0.054, lv)) + smoothstep(0.946, 0.960, lv);
        float trimEdge = (1.0 - smoothstep(0.010, 0.022, lv)) + smoothstep(0.978, 0.990, lv);
        labelCol = mix(labelCol, lin(vec3(0.99, 0.99, 1.0)), clamp(trimWhite, 0.0, 1.0));
        labelCol = mix(labelCol, bodyCol * 0.42, clamp(trimEdge, 0.0, 1.0));

        // Crisp ribbed soda bottle cap
        float ribs = 0.5 + 0.5 * sin(angle * 30.0);
        vec3 capCol = mix(accentCol * 0.72, accentCol * 1.15, smoothstep(0.28, 0.72, ribs));
        float collarGroove = smoothstep(0.914, 0.920, u) * (1.0 - smoothstep(0.930, 0.938, u));
        capCol = mix(capCol, accentCol * 0.46, collarGroove);

        vec3 col = mix(sodaGlass, labelCol, labelMask);
        col = mix(col, capCol, capMask);

        vec3 glassShadow = mix(vec3(0.58, 0.24, 0.08), vec3(0.42, 0.58, 0.72), airHead);
        vec3 shadowTint = mix(glassShadow, vec3(0.38, 0.44, 0.62), labelMask);
        shadowTint = mix(shadowTint, vec3(0.44, 0.14, 0.12), capMask);
        col = toonShade(col, N, shadowTint);

        // Crisp glossy PET vertical reflection bar + upper-left shoulder specular pill!
        col = animeGlint(
          col,
          N,
          vec2(-0.36, 0.44),
          vec2(6.6, 3.5),
          0.14,
          vec2(-0.54, 0.26),
          lin(vec3(1.0, 0.98, 0.90)),
          mix(0.96, 0.82, capMask)
        );
        float barX = 1.0 - smoothstep(0.055, 0.088, abs(N.x + 0.52));
        float barMask = barX * smoothstep(-0.35, 0.55, N.z) * (1.0 - capMask) * mix(0.80, 0.28, labelMask);
        col = mix(col, lin(vec3(1.0, 0.99, 0.94)), barMask);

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
      uniform vec3 glassCol, bodyCol, accentCol, liqCol;
      uniform float height, rad, liqTopU, liqId, capId;
      void main() {
        float u = clamp(local.y / height + 0.5, 0.0, 1.0);
        float r = length(local.xz) / max(rad, 0.05);
        // Translucent glassy ice-cyan PET plastic wall rim (NEVER opaque white Styrofoam!)
        vec3 glassInner = lin(vec3(0.56, 0.80, 0.92));
        vec3 glassOuter = lin(vec3(0.86, 0.96, 1.0));
        vec3 col = mix(glassInner, glassOuter, smoothstep(0.80, 0.98, r));
        if (abs(region - liqId) < 0.1) {
          // Rich saturated sparkling orange/berry soda cross-section + frothy white fizz head + 2D cut-invariant bubbles!
          float liqFrac = clamp((u - 0.04) / max(liqTopU - 0.04, 0.1), 0.0, 1.0);
          vec3 deepSoda = liqCol * 0.48 + lin(vec3(0.18, 0.02, 0.0));
          vec3 brightSoda = mix(liqCol, lin(vec3(1.0, 0.95, 0.42)), 0.45);
          col = mix(deepSoda, brightSoda, smoothstep(0.0, 0.92, liqFrac));
          // Crisp bright edge rim along the liquid-plastic boundary for juicy translucent depth!
          col = mix(col, lin(vec3(1.0, 0.88, 0.48)), 0.24 * smoothstep(0.70, 0.90, r));
          // Lush frothy white/cream soda fizz head right at the EXACT top of the liquid (liqTopU)!
          float waveTop = 0.015 * sin((local.z + local.x) * 26.0);
          float foamBand = smoothstep(liqTopU - 0.068 + waveTop, liqTopU - 0.018 + waveTop, u);
          col = mix(col, lin(vec3(1.0, 0.97, 0.88)), 0.88 * foamBand);

          // 2D cut-plane-invariant sparkling carbonation bubbles: crisp, chunky stylized arcade bubbles (not stippled!).
          vec2 bp = vec2(local.z * 0.86 + local.x * 0.51, local.y);
          // Layer 1: Bold chunky hero fizz bubbles with crisp glossy ring + specular dot
          vec2 c1 = floor(bp * 8.2);
          vec2 f1 = fract(bp * 8.2) - 0.5;
          float h1 = hash2(c1 + vec2(3.1, 7.7));
          if (h1 > 0.44) {
            vec2 jitter = (vec2(fract(h1 * 13.7), fract(h1 * 29.3)) - 0.5) * 0.24;
            vec2 d1v = f1 - jitter;
            float br = mix(0.18, 0.30, fract(h1 * 17.3));
            float bd = length(d1v);
            float fill = 1.0 - smoothstep(br - 0.05, br + 0.02, bd);
            float ring = smoothstep(br - 0.08, br - 0.01, bd) * (1.0 - smoothstep(br - 0.01, br + 0.05, bd));
            float dotH = 1.0 - smoothstep(0.035, 0.095, length(d1v - vec2(-br * 0.34, br * 0.34)));
            col = mix(col, lin(vec3(1.0, 0.98, 0.86)), clamp(0.22 * fill + 0.84 * ring + 0.96 * dotH, 0.0, 1.0));
          }
          // Layer 2: Clean medium rising bubbles (sparser near bottom so zero stippling!)
          vec2 c2 = floor(bp * 15.0 + vec2(5.2, 1.9));
          vec2 f2 = fract(bp * 15.0 + vec2(5.2, 1.9)) - 0.5;
          float h2 = hash2(c2);
          if (h2 > 0.72) {
            float br2 = mix(0.14, 0.22, fract(h2 * 19.1));
            float bd2 = length(f2);
            float b2Mask = 1.0 - smoothstep(br2 - 0.05, br2 + 0.03, bd2);
            col = mix(col, lin(vec3(1.0, 0.99, 0.92)), 0.72 * b2Mask);
          }
        } else if (abs(region - capId) < 0.1) {
          col = accentCol * 0.92;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })
  return createSolidAppearance(surface, section, { outlineWidth: 0.015 })
}
