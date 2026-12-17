import * as T from 'three'
import {
  cartoonLightingBlock,
  cartoonSectionVert,
  createSolidAppearance,
  shaderNoise,
} from '../common'
import type { SoccerBall } from '.'
import density from './density.json'

const soccerSurfaceVert = `
  varying vec3 local, n, localNormal;
  varying vec3 vAxisX, vAxisY, vAxisZ;
  void main() {
    local = position;
    localNormal = normalize(normal);
    n = normalMatrix * normal;
    vAxisX = normalMatrix * vec3(1.0, 0.0, 0.0);
    vAxisY = normalMatrix * vec3(0.0, 1.0, 0.0);
    vAxisZ = normalMatrix * vec3(0.0, 0.0, 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

export function soccerBallAppearance(params: SoccerBall) {
  const uniforms = {
    rad: { value: params.radius },
    wall: { value: params.wall },
    valveDir: { value: new T.Vector3().fromArray(params.valveDir).normalize() },
    phase: { value: params.phase },
    valveId: { value: density.valve.material },
  }
  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: soccerSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      `
      varying vec3 local, n, localNormal;
      varying vec3 vAxisX, vAxisY, vAxisZ;
      uniform float rad, wall, phase;
      uniform vec3 valveDir;

      vec3 rotY(vec3 v, float ang) {
        float c = cos(ang), s = sin(ang);
        return vec3(v.x * c - v.z * s, v.y, v.x * s + v.z * c);
      }

      // Exact truncated-icosahedron Telstar soccer pattern:
      // 12 smooth glossy black pentagons + 20 crisp smooth white hexagons + tight recessed stitched seam valleys.
      // Returns vec4(isBlackPentagon, seamGroove, distToEdge, panelPillowHeight).
      vec4 telstarPattern(vec3 d) {
        const float phi = 1.61803398875;
        const float invPhi = 0.61803398875;
        const float invP = 0.52573111212; // 1 / sqrt(1 + phi^2)
        const float invH = 0.57735026919; // 1 / sqrt(3)

        float dpMax = -2.0;
        vec3 p[12];
        p[0] = vec3(0.0, 1.0, phi) * invP;
        p[1] = vec3(0.0, -1.0, phi) * invP;
        p[2] = vec3(0.0, 1.0, -phi) * invP;
        p[3] = vec3(0.0, -1.0, -phi) * invP;
        p[4] = vec3(1.0, phi, 0.0) * invP;
        p[5] = vec3(-1.0, phi, 0.0) * invP;
        p[6] = vec3(1.0, -phi, 0.0) * invP;
        p[7] = vec3(-1.0, -phi, 0.0) * invP;
        p[8] = vec3(phi, 0.0, 1.0) * invP;
        p[9] = vec3(-phi, 0.0, 1.0) * invP;
        p[10] = vec3(phi, 0.0, -1.0) * invP;
        p[11] = vec3(-phi, 0.0, -1.0) * invP;
        for (int i = 0; i < 12; i++) {
          dpMax = max(dpMax, dot(d, p[i]));
        }

        vec3 h[20];
        h[0] = vec3(1.0, 1.0, 1.0) * invH;
        h[1] = vec3(-1.0, 1.0, 1.0) * invH;
        h[2] = vec3(1.0, -1.0, 1.0) * invH;
        h[3] = vec3(-1.0, -1.0, 1.0) * invH;
        h[4] = vec3(1.0, 1.0, -1.0) * invH;
        h[5] = vec3(-1.0, 1.0, -1.0) * invH;
        h[6] = vec3(1.0, -1.0, -1.0) * invH;
        h[7] = vec3(-1.0, -1.0, -1.0) * invH;
        h[8] = vec3(invPhi, 0.0, phi) * invH;
        h[9] = vec3(-invPhi, 0.0, phi) * invH;
        h[10] = vec3(invPhi, 0.0, -phi) * invH;
        h[11] = vec3(-invPhi, 0.0, -phi) * invH;
        h[12] = vec3(0.0, phi, invPhi) * invH;
        h[13] = vec3(0.0, -phi, invPhi) * invH;
        h[14] = vec3(0.0, phi, -invPhi) * invH;
        h[15] = vec3(0.0, -phi, -invPhi) * invH;
        h[16] = vec3(phi, invPhi, 0.0) * invH;
        h[17] = vec3(-phi, invPhi, 0.0) * invH;
        h[18] = vec3(phi, -invPhi, 0.0) * invH;
        h[19] = vec3(-phi, -invPhi, 0.0) * invH;

        float dh1 = -2.0;
        float dh2 = -2.0;
        for (int j = 0; j < 20; j++) {
          float dj = dot(d, h[j]);
          if (dj > dh1) { dh2 = dh1; dh1 = dj; }
          else if (dj > dh2) { dh2 = dj; }
        }

        float pentSD = dpMax / 0.93922 - dh1 / 0.91500;
        float isBlack = smoothstep(-0.0025, 0.0035, pentSD);
        float hexEdge = (dh1 - dh2) * 0.92;
        float dEdge = mix(min(abs(pentSD), hexEdge), abs(pentSD), isBlack);
        // Tight, crisp recessed stitched valley groove (clean hairline shadow on white-to-white seams, never a thick marker line!).
        float seam = 1.0 - smoothstep(0.0018, 0.0115, dEdge);
        // Smooth, plump cushioned panel dome curving cleanly down into each stitched seam valley (zero surface roughness!).
        float bevel = smoothstep(0.0, 0.072, dEdge);
        float pillow = (1.0 - pow(1.0 - bevel, 2.7)) + 0.14 * smoothstep(0.035, 0.24, dEdge) - 0.18 * (1.0 - smoothstep(0.0, 0.010, dEdge));
        return vec4(isBlack, seam, dEdge, pillow);
      }

      void main() {
        vec3 baseN = normalize(n);
        float r = length(local);
        vec3 dir = normalize(local);
        vec3 rd = rotY(dir, phase);

        // Inner hollow bladder cavity wall: clean concave rubber bowl lighting + subtle panel backing seams + valve disc!
        if (r < rad - wall * 0.48) {
          vec4 innerPat = telstarPattern(rd);
          float sunDot = dot(baseN, normalize(vec3(-0.45, 0.86, 0.50)));
          float bowlLight = smoothstep(-0.55, 0.78, sunDot);
          float rimShadow = smoothstep(0.10, 0.82, dot(baseN, normalize(vec3(0.45, -0.78, 0.42))));
          vec3 deepPitch = lin(vec3(0.032, 0.038, 0.052));
          vec3 midBowl = lin(vec3(0.14, 0.155, 0.19));
          vec3 litRubber = lin(vec3(0.32, 0.34, 0.39));
          vec3 innerCol = mix(deepPitch, midBowl, smoothstep(0.08, 0.55, bowlLight));
          innerCol = mix(innerCol, litRubber, smoothstep(0.48, 0.96, bowlLight));
          innerCol *= 0.46 + 0.54 * (1.0 - 0.55 * rimShadow);
          float innerSeam = 1.0 - smoothstep(0.006, 0.026, innerPat.z);
          innerCol *= 1.0 - 0.26 * innerSeam;
          float vDot = dot(dir, valveDir);
          if (vDot > 0.76) {
            float vRing = 1.0 - smoothstep(0.015, 0.04, abs(vDot - 0.84));
            innerCol = mix(innerCol, lin(vec3(0.24, 0.15, 0.10)), 0.62);
            innerCol *= 1.0 + 0.22 * vRing;
          }
          gl_FragColor = vec4(innerCol, 1.0);
          #include <colorspace_fragment>
          return;
        }

        vec4 pat = telstarPattern(rd);
        float isBlack = pat.x;
        float seam = pat.y;
        float dEdge = pat.z;
        float pillow0 = pat.w;

        // Purely smooth panel pillowing normal perturbation (ZERO rough pebble/grain across panel faces!).
        // Gives every pentagon & hexagon plump cushioned volume, recessed stitched edges, and glossy per-panel edge reflections!
        vec3 refUp = abs(dir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 T1 = normalize(cross(refUp, dir));
        vec3 T2 = cross(dir, T1);
        float epsP = 0.0055;
        float pillow1 = telstarPattern(rotY(normalize(dir + T1 * epsP), phase)).w;
        float pillow2 = telstarPattern(rotY(normalize(dir + T2 * epsP), phase)).w;
        float dP1 = (pillow1 - pillow0) / epsP;
        float dP2 = (pillow2 - pillow0) / epsP;

        float pilAmp = 0.046;
        vec3 localN = normalize(dir - T1 * (dP1 * pilAmp) - T2 * (dP2 * pilAmp));
        vec3 N = normalize(vAxisX * localN.x + vAxisY * localN.y + vAxisZ * localN.z);

        // Clean, vibrant smooth synthetic PU leather: pure bright white hexagons & mirror-gloss piano-black pentagons!
        vec3 whitePanel = lin(vec3(0.985, 0.985, 0.975));
        vec3 blackPanel = lin(vec3(0.042, 0.048, 0.068));
        vec3 col = mix(whitePanel, blackPanel, isBlack);

        // Soft recessed cushion AO right inside the tight stitched panel border!
        float creaseAO = smoothstep(0.0, 0.046, dEdge);
        col *= mix(0.86 + 0.14 * creaseAO, 0.80 + 0.20 * creaseAO, isBlack);

        // Clean recessed stitched seam valley (soft cool-grey shadow line between white panels, deep crease around black panels).
        vec3 seamShadow = mix(lin(vec3(0.46, 0.49, 0.55)), lin(vec3(0.02, 0.025, 0.04)), isBlack);
        col = mix(col, seamShadow, mix(0.74, 0.92, isBlack) * seam);

        // Seeded black rubber inflation valve needle hole + subtle recessed collar
        float vAlign = dot(dir, valveDir);
        if (vAlign > 0.994) col = lin(vec3(0.03, 0.04, 0.06));
        else if (vAlign > 0.986) col = lin(vec3(0.36, 0.40, 0.46));

        // Clean 4-band arcade toon shading driven by the smooth pillowed normal N!
        vec3 shadowTint = mix(vec3(0.54, 0.59, 0.70), vec3(0.20, 0.24, 0.34), isBlack);
        col = toonShade(col, N, shadowTint);

        // Smooth glossy PU per-panel bevel reflections (makes every curved black pentagon & white pillow lip gleam like the photo!).
        vec3 sunDir = normalize(vec3(-0.45, 0.86, 0.50));
        vec3 viewDir = vec3(0.0, 0.0, 1.0);
        vec3 halfKey = normalize(sunDir + viewDir);
        vec3 halfRim = normalize(normalize(vec3(0.55, 0.55, 0.62)) + viewDir);
        float specKey = pow(max(dot(N, halfKey), 0.0), mix(36.0, 92.0, isBlack));
        float specRim = pow(max(dot(N, halfRim), 0.0), mix(28.0, 48.0, isBlack));
        float bevelSlope = clamp(length(vec2(dP1, dP2)) * 0.055, 0.0, 1.0);
        float sunFace = smoothstep(0.18, 0.82, dot(N, sunDir));
        // Glossy smooth reflection on each cushioned panel + tight piano-gloss lip catchlight along every black & white bevel!
        col += lin(vec3(1.0, 0.99, 0.97)) * (1.0 - seam) * (
          specKey * mix(0.24, 0.36, isBlack) +
          specRim * mix(0.10, 0.28, isBlack) +
          bevelSlope * sunFace * mix(0.14, 0.28, isBlack)
        );

        // Subtle warm maple board bounce on the white underside only (never muddying black pentagons!)
        float woodBounce = (1.0 - smoothstep(-0.85, 0.15, baseN.y)) * smoothstep(-0.2, 0.6, baseN.x + 0.3);
        col += lin(vec3(0.95, 0.60, 0.25)) * 0.10 * woodBounce * (1.0 - isBlack);

        // Crisp glossy stylized arcade highlight pill + sparkle dot breaking cleanly across the smooth seam valleys!
        // Keep halo dark on black pentagons so the broad halo NEVER washes black leather out to light grey!
        vec3 glintHalo = mix(lin(vec3(1.0, 0.99, 0.96)), lin(vec3(0.10, 0.12, 0.16)), isBlack);
        col = animeGlint(
          col,
          N,
          vec2(-0.34, 0.52),
          vec2(5.2, 10.5),
          0.42,
          vec2(-0.56, 0.34),
          glintHalo,
          mix(0.88, 0.78, isBlack) * (1.0 - 0.95 * seam)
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
      uniform float rad, wall, valveId;
      void main() {
        float r = length(local);
        float layer = clamp((r - (rad - wall)) / max(wall, 0.01), 0.0, 1.0);
        // Ultra-crisp 3-layer ball cross-section: pitch-dark latex bladder -> cream foam cushion -> glossy white PU outer skin!
        // Where the thickened internal valve patch bulges inward (r < rad - wall * 0.72), show dense vulcanized valve rubber
        // while keeping the cream foam + white PU outer shell 100% continuous around the entire cut rim!
        vec3 bladder = lin(vec3(0.10, 0.12, 0.16));
        float foamPore = smoothstep(0.52, 0.84, smoothNoise(local * 95.0));
        vec3 foam = mix(lin(vec3(0.90, 0.83, 0.70)), lin(vec3(0.74, 0.64, 0.50)), 0.36 * foamPore);
        vec3 leather = lin(vec3(0.99, 0.99, 0.98));
        vec3 col = mix(bladder, foam, smoothstep(0.18, 0.27, layer));
        col = mix(col, leather, smoothstep(0.68, 0.78, layer));
        if (abs(region - valveId) < 0.1 && layer < 0.34) {
          col = mix(lin(vec3(0.08, 0.10, 0.14)), lin(vec3(0.26, 0.20, 0.15)), smoothstep(0.0, 0.30, layer));
        }
        col *= 0.96 + 0.04 * hash3(local * 260.0);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })
  return createSolidAppearance(surface, section, { outlineWidth: 0.015 })
}
