import * as T from 'three'
import {
  cartoonLightingBlock,
  cartoonSectionVert,
  cartoonSurfaceVert,
  createSolidAppearance,
  shaderNoise,
} from '../common'
import type { DarumaTumbler } from '.'
import density from './density.json'

export function darumaTumblerAppearance(params: DarumaTumbler) {
  // Traditional lacquered Japanese Daruma palettes (vermilion crimson red prioritized for maximum contrast!):
  // [bodyHex, shadowTint]
  const bodies: [string, [number, number, number]][] = [
    ['#dd1920', [0.46, 0.08, 0.10]], // Iconic Vermilion Red Lacquer (classic Takasaki Daruma!)
    ['#dd1920', [0.46, 0.08, 0.10]], // Vermilion Red (high-contrast hero default on seed 42 too!)
    ['#1854c4', [0.16, 0.24, 0.56]], // Regal Indigo Lacquer
  ]
  const pick = bodies[Math.floor(params.lacquerStyle * bodies.length) % bodies.length]
  const bodyCol = new T.Color(pick[0])
  const uniforms = {
    height: { value: params.height },
    rad: { value: params.radius },
    bodyCol: { value: bodyCol },
    bodyShadow: { value: new T.Vector3(...pick[1]) },
    ballastId: { value: density.ballast.material },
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
      uniform vec3 bodyCol, bodyShadow;
      void main() {
        vec3 N = normalize(n);
        float u = clamp(local.y / height + 0.5, 0.0, 1.0);
        float r = length(local.xz);

        // Warm natural kraft papier-mâché hollow interior lining (with neat rounded cast-iron floor at bottom!).
        if (u > 0.15 && u < 0.92 && dot(normalize(vec3(local.x, 0.0, local.z) + 1e-5), localNormal) < -0.18) {
          vec3 innerCol = lin(vec3(0.84, 0.72, 0.54)) * (0.94 + 0.10 * smoothNoise(local * 45.0));
          if (localNormal.y > 0.65 && u < 0.34) {
            // Smooth dark burnished cast-iron ballast cap resting cleanly at the bottom of the hollow dome!
            float ring = 0.5 + 0.5 * sin(r * 36.0);
            innerCol = mix(lin(vec3(0.22, 0.25, 0.30)), lin(vec3(0.38, 0.42, 0.49)), 0.4 + 0.3 * ring);
          }
          innerCol = toonShade(innerCol, N, vec3(0.54, 0.42, 0.32));
          gl_FragColor = vec4(innerCol, 1.0);
          #include <colorspace_fragment>
          return;
        }

        vec3 col = bodyCol;
        vec3 gold = lin(vec3(0.99, 0.78, 0.14));
        vec3 ink = lin(vec3(0.06, 0.05, 0.07));
        vec3 shadowTint = bodyShadow;
        bool isFace = false;

        // Ornate metallic gold belly robe stripes + central fortune diamond medallion on front (+Z)!
        if (local.z > 0.0 && u > 0.12 && u < 0.44) {
          float ax = local.x / rad;
          // Graceful sweeping gold sash curves framing the belly
          float sashCurve = abs(u - (0.37 - 0.10 * ax * ax));
          float goldTrim = 1.0 - smoothstep(0.014, 0.022, sashCurve);
          float ribs = smoothstep(0.55, 0.76, cos(ax * 22.0)) * smoothstep(0.14, 0.20, u) * (1.0 - smoothstep(0.33, 0.38, u));
          col = mix(col, gold, clamp(0.92 * goldTrim + 0.85 * ribs, 0.0, 1.0));
          // Central gold-rimmed lucky medallion crest on the belly!
          vec2 mp = vec2(ax / 0.24, (u - 0.25) / 0.10);
          float md = length(mp);
          if (md < 1.0) {
            col = lin(vec3(0.14, 0.07, 0.06));
            if (md > 0.82) col = gold;
            // Stylized golden brush kanji stroke motif inside medallion
            float k1 = step(abs(mp.x), 0.12) * step(abs(mp.y), 0.56);
            float k2 = step(abs(mp.y - 0.18), 0.11) * step(abs(mp.x), 0.48);
            float k3 = step(abs(mp.y + 0.22), 0.11) * step(abs(mp.x), 0.38);
            if (max(k1, max(k2, k3)) > 0.5 && md < 0.76) col = gold;
          }
        }

        // Authentic hand-painted Japanese Daruma face medallion on upper front (+Z)!
        if (local.z > rad * 0.22) {
          vec2 f = vec2(local.x / (rad * 0.56), (u - 0.655) / 0.195);
          // Slightly scalloped top brow arch + rounded jaw!
          float fd = length(vec2(f.x, f.y * (f.y > 0.0 ? 1.08 : 0.96)));
          if (fd < 1.06) {
            isFace = true;
            // Crisp dark-ink + metallic gold framing border around the ivory face!
            if (fd > 0.98) {
              col = ink;
            } else if (fd > 0.88) {
              col = gold;
            } else {
              // Warm handmade washi-ivory face!
              col = lin(vec3(0.99, 0.93, 0.81));
              shadowTint = vec3(0.76, 0.56, 0.44);

              // Soft warm rosy vermilion cheek blush ovals!
              float chL = length(vec2((f.x - 0.54) / 0.24, (f.y + 0.14) / 0.18));
              float chR = length(vec2((f.x + 0.54) / 0.24, (f.y + 0.14) / 0.18));
              col = mix(col, lin(vec3(0.98, 0.46, 0.38)), 0.34 * (1.0 - smoothstep(0.35, 1.0, min(chL, chR))));

              // Expressive big bold traditional Daruma eyes (crisp ink ring + white sclera + dark pupil + white catchlight!)
              vec2 eL = vec2(f.x - 0.34, f.y - 0.03);
              vec2 eR = vec2(f.x + 0.34, f.y - 0.03);
              float dL = length(eL * vec2(1.0, 1.08));
              float dR = length(eR * vec2(1.0, 1.08));
              float eyeD = min(dL, dR);
              vec2 nearE = dL < dR ? eL : eR;
              if (eyeD < 0.25) {
                col = ink;
                if (eyeD < 0.21) col = lin(vec3(1.0, 1.0, 1.0));
                if (eyeD < 0.135) col = ink;
                // Crisp anime eye sparkle catchlight!
                if (length(nearE - vec2(-0.045, 0.055)) < 0.042) col = lin(vec3(1.0, 1.0, 1.0));
              }

              // Sweeping calligraphic arched crane-wing eyebrows!
              float sx = abs(f.x);
              float browY = 0.34 + 0.24 * sin(clamp((sx - 0.08) / 0.65, 0.0, 1.0) * 2.35);
              float browThick = 0.085 * (1.0 - 0.45 * sx) * smoothstep(0.06, 0.16, sx) * (1.0 - smoothstep(0.68, 0.78, sx));
              if (abs(f.y - browY) < browThick) col = ink;
              // Thin golden crane-accent highlight tucked right above the eyebrow arch!
              if (abs(f.y - (browY + browThick + 0.032)) < 0.022 && sx > 0.14 && sx < 0.68) col = gold;

              // Cute bold stylized Daruma nose + determined firm red-trimmed mouth!
              float nose = length(vec2(f.x / 0.09, (f.y + 0.14) / 0.07));
              if (nose < 1.0) col = mix(lin(vec3(0.86, 0.54, 0.34)), ink, smoothstep(0.62, 0.92, nose));
              if (abs(f.y + 0.33) < 0.036 && sx < 0.22) col = lin(vec3(0.76, 0.12, 0.14));

              // Sweeping calligraphic turtle-tail mustache curling proudly outward!
              float stacheY = -0.34 - 0.16 * pow(clamp((sx - 0.12) / 0.60, 0.0, 1.0), 1.3) + 0.09 * sin(sx * 7.5);
              float stacheThick = 0.068 * smoothstep(0.10, 0.22, sx) * (1.0 - smoothstep(0.66, 0.78, sx));
              if (abs(f.y - stacheY) < stacheThick) col = ink;
              // Crisp little goatee chin whisker strokes.
              float beard = smoothstep(0.55, 0.78, cos(f.x * 36.0)) * smoothstep(-0.82, -0.58, f.y) * (1.0 - smoothstep(-0.56, -0.48, f.y));
              if (sx < 0.48 && f.y < -0.50) col = mix(col, ink, 0.85 * beard);
            }
          }
        }

        col = toonShade(col, N, shadowTint);
        // Glossy Urushi Japanese lacquer specular arc + bright sparkle dot!
        col = animeGlint(
          col,
          N,
          vec2(-0.34, 0.54),
          vec2(4.4, 8.8),
          0.42,
          vec2(-0.55, 0.34),
          isFace ? lin(vec3(1.0, 0.96, 0.88)) : lin(vec3(1.0, 0.64, 0.55)),
          isFace ? 0.42 : 0.92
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
      uniform float rad, ballastId;
      void main() {
        // Warm handmade layered papier-mâché shell wall with crisp outer lacquer rim!
        float r = length(local.xz) / max(rad, 0.05);
        vec3 col = mix(lin(vec3(0.88, 0.78, 0.60)), lin(vec3(0.76, 0.10, 0.14)), smoothstep(0.88, 0.96, r));
        col *= 0.94 + 0.08 * hash3(local * 240.0);
        if (abs(region - ballastId) < 0.1) {
          // Burnished metallic cast-iron / antique-steel weighted ballast hemisphere!
          float sheen = 0.5 + 0.5 * sin(local.x * 32.0 + local.y * 24.0);
          float ring = 0.5 + 0.5 * cos(length(local.xz) * 48.0);
          col = mix(lin(vec3(0.18, 0.21, 0.27)), lin(vec3(0.46, 0.52, 0.60)), 0.38 + 0.38 * sheen + 0.16 * ring);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })

  return createSolidAppearance(surface, section, { outlineWidth: 0.014 })
}
