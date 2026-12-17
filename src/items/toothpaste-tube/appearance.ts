import * as T from 'three'
import {
  cartoonLightingBlock,
  cartoonSectionVert,
  cartoonSurfaceVert,
  createSolidAppearance,
  shaderNoise,
} from '../common'
import type { ToothpasteTube } from '.'
import density from './density.json'

export function toothpasteTubeAppearance(params: ToothpasteTube) {
  // Crisp high-chroma retro-fresh dental brand palettes: [primary, aquaMint, cherryRed]
  const palettes = [
    [new T.Color('#0c6ce8'), new T.Color('#18dca8'), new T.Color('#f02c42')],
    [new T.Color('#eb2632'), new T.Color('#187ae8'), new T.Color('#22e0b4')],
    [new T.Color('#0ca87a'), new T.Color('#24e5b2'), new T.Color('#0e72e8')],
  ]
  const pick = palettes[Math.floor(params.brandTint * palettes.length) % palettes.length]
  const uniforms = {
    len: { value: params.length },
    rad: { value: params.radius },
    mainCol: { value: pick[0] },
    accentCol: { value: pick[1] },
    popCol: { value: pick[2] },
    pasteId: { value: density.paste.material },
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
      uniform float len, rad;
      uniform vec3 mainCol, accentCol, popCol;
      void main() {
        vec3 N = normalize(n);
        float u = clamp(local.x / len + 0.5, 0.0, 1.0);
        float ang = atan(local.y, local.z);

        // Crisp snow-white glossy laminated tube body (cool sky shadow tint -> ZERO muddy grey!).
        vec3 col = lin(vec3(0.99, 0.99, 1.0));
        vec3 shadowTint = vec3(0.66, 0.76, 0.90);
        bool isCap = u > 0.885;

        if (isCap) {
          // Pure bright-white fluted cylindrical plastic cap with crisp vertical rib grooves!
          float ribs = 0.5 + 0.5 * cos(ang * 24.0);
          col = mix(lin(vec3(0.84, 0.90, 0.96)), lin(vec3(1.0, 1.0, 1.0)), 0.38 + 0.62 * ribs);
          shadowTint = vec3(0.64, 0.74, 0.88);
        } else if (u < 0.058) {
          // Authentic flat embossed crimped metallic-white tail flange!
          float crimp = 0.5 + 0.5 * sin(local.z * 78.0);
          float bar = 1.0 - smoothstep(0.0, 0.009, abs(u - 0.048));
          col = mix(lin(vec3(0.82, 0.89, 0.96)), lin(vec3(0.99, 1.0, 1.0)), 0.4 + 0.6 * crimp);
          col = mix(col, mainCol, 0.65 * bar);
        } else if (u > 0.11 && u < 0.81) {
          // Bold high-chroma retro-fresh wave banner graphics!
          float yNorm = local.y / max(rad, 0.05);
          float zNorm = local.z / max(rad, 0.05);
          float wave = 0.24 * sin((u - 0.12) * 10.5 + zNorm * 0.8);
          float topBanner = smoothstep(wave - 0.025, wave + 0.025, yNorm);
          float aquaBand = 1.0 - smoothstep(0.08, 0.13, abs(yNorm - wave));
          float redPin = 1.0 - smoothstep(0.025, 0.055, abs(yNorm - (wave - 0.16)));
          col = mix(col, mainCol, topBanner);
          col = mix(col, accentCol, aquaBand);
          col = mix(col, popCol, redPin);

          // Crisp sparkling 4-point mint-fresh star emblem on the upper front barrel!
          vec2 sp = vec2((u - 0.56) * 3.6, (yNorm - 0.42) * 1.1);
          if (local.z > 0.0 && length(sp) < 0.42) {
            float star = min(abs(sp.x) + abs(sp.y) * 2.8, abs(sp.y) + abs(sp.x) * 2.8);
            if (star < 0.14) col = lin(vec3(1.0, 1.0, 1.0));
          }
          // Crisp dark-blue brand header bar near the shoulder!
          if (u > 0.76 && u < 0.79) col = mainCol;
        }

        col = toonShade(col, N, shadowTint);
        // Crisp glossy laminated-plastic reflection pill (clean specular, never competes with stripes!)
        col = animeGlint(
          col,
          N,
          vec2(-0.32, 0.56),
          vec2(5.2, 11.4),
          0.14,
          vec2(-0.54, 0.36),
          lin(vec3(0.92, 0.98, 1.0)),
          isCap ? 0.50 : 0.60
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
      uniform vec3 mainCol, accentCol, popCol;
      uniform float pasteId, capId;
      void main() {
        // Crisp bright white tube wall rim!
        vec3 col = lin(vec3(0.96, 0.98, 1.0));
        if (abs(region - pasteId) < 0.1) {
          // Iconic high-chroma glossy tri-color mint toothpaste swirl (peppermint aqua, snow white, cherry red)!
          float r = length(local.yz);
          float a = atan(local.y, local.z) + r * 14.0 + local.x * 5.0;
          float band = fract(a / 6.2831853 + 2.0);
          vec3 aqua = lin(vec3(0.08, 0.90, 0.78));
          vec3 white = lin(vec3(1.0, 1.0, 1.0));
          vec3 cherry = lin(vec3(0.96, 0.16, 0.30));
          col = band < 0.34 ? white : band < 0.67 ? aqua : cherry;
          // Glossy wet gel micro-sheen!
          float gel = 0.5 + 0.5 * sin(r * 28.0);
          col = mix(col, lin(vec3(1.0, 1.0, 1.0)), 0.16 * gel);
        } else if (abs(region - capId) < 0.1) {
          col = lin(vec3(0.88, 0.92, 0.98));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })
  return createSolidAppearance(surface, section, { outlineWidth: 0.014 })
}
