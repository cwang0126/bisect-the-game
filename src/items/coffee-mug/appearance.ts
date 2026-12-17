import * as T from 'three'
import {
  cartoonLightingBlock,
  cartoonSectionVert,
  cartoonSurfaceVert,
  createSolidAppearance,
  shaderNoise,
} from '../common'
import { coffeeTopBand, mugProfile, type CoffeeMug } from '.'
import density from './density.json'

export function coffeeMugAppearance(params: CoffeeMug) {
  // Handcrafted artisanal café glazes: [warmPorcelain, boldAccent, goldTrim]
  const glazes = [
    [new T.Color('#f5ebd6'), new T.Color('#1f6fd4'), new T.Color('#f2b632')], // Coastal Cobalt Café
    [new T.Color('#f6ecda'), new T.Color('#df3b28'), new T.Color('#f5b32e')], // Terracotta Bistro
    [new T.Color('#edf5e4'), new T.Color('#238c5a'), new T.Color('#e8b238')], // Matcha Garden Mug
  ]
  const pick = glazes[Math.floor(params.glaze * glazes.length) % glazes.length]
  const coffeeTopU = mugProfile[coffeeTopBand(params.coffeeFill) + 1][0] + 0.5
  const uniforms = {
    height: { value: params.height },
    rad: { value: params.radius },
    coffeeTopU: { value: coffeeTopU },
    baseCol: { value: pick[0] },
    stripeCol: { value: pick[1] },
    goldCol: { value: pick[2] },
    coffeeId: { value: density.coffee.material },
  }
  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: cartoonSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      `
      varying vec3 local, n, localNormal;
      uniform float height, rad, coffeeTopU;
      uniform vec3 baseCol, stripeCol, goldCol;
      void main() {
        vec3 N = normalize(n);
        float u = clamp(local.y / height + 0.5, 0.0, 1.0);
        float r = length(local.xz);
        float angle = atan(local.z, local.x);

        vec3 col = baseCol;
        bool isHandle = local.x > rad * 1.025;
        bool isFoot = u < 0.055 && !isHandle;
        bool isCoffeeTop = !isHandle && r < rad * 0.845 && u > 0.45 && u < coffeeTopU + 0.045 && localNormal.y > 0.55;
        bool isInnerWall = !isHandle && !isCoffeeTop && r < rad * 0.875 && u > 0.14 && u < 0.972 && dot(local.xz, localNormal.xz) < 0.0;
        bool isRimLip = !isHandle && !isInnerWall && !isCoffeeTop && u > 0.938;

        if (isCoffeeTop) {
          // Glossy, hot recessed liquid coffee sitting visibly INSIDE the open porcelain mug!
          vec2 cp = local.xz / (rad * 0.81);
          float cr = length(cp);
          vec3 espresso = lin(vec3(0.16, 0.055, 0.015));
          vec3 darkCrema = lin(vec3(0.42, 0.18, 0.052));
          vec3 goldenCrema = lin(vec3(0.72, 0.40, 0.13));
          vec3 milkFoam = lin(vec3(1.0, 0.96, 0.89));

          // Rich dark espresso core warming into frothy golden-amber crema around the curved rim!
          float swirl = smoothNoise(vec3(cp * 4.5, 1.2)) - 0.5;
          float rimCrema = smoothstep(0.48, 0.94, cr + 0.08 * swirl);
          col = mix(espresso, darkCrema, smoothstep(0.18, 0.72, cr));
          col = mix(col, goldenCrema, 0.62 * rimCrema);
          // Delicate crema micro-bubbles near the porcelain edge
          float bubbles = smoothstep(0.66, 0.86, hash2(floor(cp * 36.0))) * smoothstep(0.55, 0.92, cr);
          col = mix(col, milkFoam, 0.35 * bubbles);

          // Organic, softly feathered hand-poured latte-art heart floating naturally in the liquid coffee!
          vec2 hp = cp + vec2(0.03 * swirl, 0.025 * sin(cp.x * 5.0));
          vec2 h = vec2(abs(hp.x) * 1.55, -hp.y * 1.55 + 0.36);
          float heartSDF;
          if (h.y + h.x > 1.0) {
            heartSDF = length(h - vec2(0.25, 0.75)) - 0.3535;
          } else {
            float d1 = length(h - vec2(0.0, 1.0));
            float d2 = length(h - 0.5 * max(h.x + h.y, 0.0));
            heartSDF = min(d1, d2) * sign(h.x - h.y);
          }
          float heartFill = 1.0 - smoothstep(-0.045, 0.045, heartSDF);
          float foamHalo = (1.0 - smoothstep(0.02, 0.14, abs(heartSDF))) * 0.24;
          col = mix(col, mix(goldenCrema, milkFoam, 0.88), clamp(0.86 * heartFill + foamHalo, 0.0, 1.0));

          // Soft rim-cast shadow from the overhanging upper-left ceramic wall -> instant 3D hollow-cup depth cue!
          float wallShadow = smoothstep(0.18, 0.94, dot(cp, normalize(vec2(-0.74, 0.52)))) * smoothstep(0.42, 0.98, cr);
          float edgeAO = smoothstep(0.84, 1.0, cr);
          col *= (1.0 - 0.52 * wallShadow) * (1.0 - 0.38 * edgeAO);

          // Unmistakable wet glossy liquid surface specular crescent + twin sparkle dots + wet meniscus catchlight!
          float arcDist = abs(length(cp - vec2(-0.08, -0.02)) - 0.62);
          float arcAngle = dot(normalize(cp - vec2(-0.08, -0.02) + 1e-4), normalize(vec2(-0.28, -0.92)));
          float wetArc = (1.0 - smoothstep(0.035, 0.095, arcDist)) * smoothstep(0.38, 0.78, arcAngle);
          float wetDot1 = 1.0 - smoothstep(0.045, 0.09, length(cp - vec2(0.32, -0.44)));
          float wetDot2 = 1.0 - smoothstep(0.025, 0.055, length(cp - vec2(0.46, -0.30)));
          // Delicate bright meniscus catchlight where the hot coffee curves up against the sunlit back-right inner porcelain wall!
          float meniscus = smoothstep(0.86, 0.96, cr) * smoothstep(-0.15, 0.65, dot(normalize(cp + 1e-4), normalize(vec2(0.55, -0.78))));
          vec3 specCol = lin(vec3(1.0, 0.98, 0.92));
          col = mix(col, specCol, clamp(0.48 * wetArc + 0.72 * wetDot1 + 0.55 * wetDot2 + 0.36 * meniscus, 0.0, 0.84));

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
          return;
        }

        if (isInnerWall) {
          // Clearly visible curved warm-ivory inner porcelain wall descending from the lip down to the recessed coffee!
          col = lin(vec3(0.97, 0.94, 0.88));
          // Authentic concave interior shading: sunlit back-right inner wall vs shadowed overhanging front-left inner wall!
          float innerSun = dot(N, normalize(vec3(-0.45, 0.86, 0.50)));
          float litBand = smoothstep(-0.35, 0.58, innerSun);
          vec3 innerShadow = lin(vec3(0.52, 0.47, 0.45));
          vec3 innerLit = lin(vec3(1.0, 0.98, 0.94));
          col = mix(col * innerShadow, col * innerLit, 0.25 + 0.75 * litBand);
          // Vertical cup-depth ambient occlusion right above the coffee meniscus + warm amber reflection bounce!
          float aboveCoffee = smoothstep(coffeeTopU - 0.005, coffeeTopU + 0.13, u);
          col *= 0.68 + 0.32 * aboveCoffee;
          float coffeeBounce = 1.0 - smoothstep(coffeeTopU, coffeeTopU + 0.055, u);
          col = mix(col, lin(vec3(0.48, 0.24, 0.09)), 0.34 * coffeeBounce);
          // Crisp porcelain inner glaze vertical sheen on the sunlit back wall!
          float innerSheen = (1.0 - smoothstep(0.05, 0.11, abs(N.x - 0.42))) * smoothstep(0.2, 0.85, litBand);
          col = mix(col, lin(vec3(1.0, 0.99, 0.97)), 0.45 * innerSheen);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
          return;
        }

        if (isHandle) {
          col = stripeCol;
        } else if (isRimLip) {
          // Crisp hand-dipped glazed top drinking lip (strictly on rim crest & outer rim, NEVER sealing the cup!)
          col = stripeCol;
        } else if (isFoot) {
          col = lin(vec3(0.80, 0.64, 0.46)) * (0.94 + 0.08 * hash3(local * 180.0));
        } else {
          // Subtle artisanal stoneware micro-speckles on warm cream glaze.
          float speck = step(0.86, hash3(local * 55.0)) * (1.0 - smoothstep(0.08, 0.20, length(fract(local * 55.0) - 0.5)));
          col = mix(col, lin(vec3(0.55, 0.42, 0.30)), 0.35 * speck);
          // Crisp painted diner double band + coffee-bean café emblem on front (+Z)!
          if (abs(u - 0.52) < 0.080) col = stripeCol;
          else if (abs(u - 0.398) < 0.023 || abs(u - 0.642) < 0.020) col = goldCol;
          vec2 crest = vec2(angle - 1.5708, (u - 0.52) * 1.45);
          float cd = length(crest);
          if (cd < 0.24) {
            col = lin(vec3(1.0, 0.97, 0.90));
            if (cd > 0.205) col = goldCol;
            vec2 bp = vec2(crest.x * 0.82 - crest.y * 0.57, crest.x * 0.57 + crest.y * 0.82);
            float bean = length(vec2(bp.x * 1.3, bp.y * 0.95));
            if (bean < 0.13) {
              col = lin(vec3(0.32, 0.14, 0.05));
              if (abs(bp.x - 0.02 * sin(bp.y * 28.0)) < 0.015 && abs(bp.y) < 0.10) {
                col = lin(vec3(0.88, 0.68, 0.42));
              }
            }
          }
        }

        vec3 shadowTint = isFoot ? vec3(0.55, 0.42, 0.32) : vec3(0.56, 0.48, 0.46);
        col = toonShade(col, N, shadowTint);
        // Ultra-glossy porcelain ceramic vertical reflection streak + lip & handle specular dot!
        if (!isFoot) {
          col = animeGlint(
            col,
            N,
            vec2(-0.34, 0.46),
            vec2(5.4, 4.8),
            0.20,
            vec2(-0.54, 0.28),
            lin(vec3(1.0, 0.99, 0.95)),
            0.96
          );
          float vSheen = (1.0 - smoothstep(0.045, 0.082, abs(N.x + 0.50))) * smoothstep(-0.1, 0.65, N.z);
          col = mix(col, lin(vec3(1.0, 0.99, 0.96)), 0.62 * vSheen);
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
      uniform float height, coffeeTopU, coffeeId;
      uniform vec3 stripeCol;
      void main() {
        float u = clamp(local.y / height + 0.5, 0.0, 1.0);
        // Clean glazed cream porcelain U-shell wall rising visibly above the coffee with crisp colored lip tips!
        vec3 col = lin(vec3(0.96, 0.92, 0.86)) * (0.96 + 0.04 * hash3(local * 260.0));
        if (u > 0.940 && abs(region - coffeeId) > 0.1) col = stripeCol;
        if (abs(region - coffeeId) < 0.1) {
          // Appetizing multi-layer café latte cross-section aligned cleanly to coffeeTopU!
          float cf = clamp((u - 0.12) / max(coffeeTopU - 0.12, 0.1), 0.0, 1.0);
          vec3 deepRoast = lin(vec3(0.20, 0.075, 0.020));
          vec3 warmMocha = lin(vec3(0.54, 0.25, 0.080));
          vec3 goldenCrema = lin(vec3(0.86, 0.55, 0.20));
          vec3 milkFoam = lin(vec3(1.0, 0.97, 0.90));
          float swirl = 0.5 + 0.5 * sin(local.x * 22.0 + local.z * 22.0 + smoothNoise(local * 28.0) * 2.5);
          col = mix(deepRoast, warmMocha, smoothstep(0.12, 0.78, cf) * (0.72 + 0.28 * swirl));
          col = mix(col, goldenCrema, smoothstep(0.74, 0.86, cf));
          // Lush creamy white microfoam cap right at the recessed coffee surface!
          float foamBand = smoothstep(0.84, 0.91, cf);
          float microBubble = smoothstep(0.66, 0.88, hash3(local * 110.0));
          col = mix(col, mix(milkFoam, goldenCrema, 0.22 * microBubble), foamBand);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })
  return createSolidAppearance(surface, section, { outlineWidth: 0.013 })
}
