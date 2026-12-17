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
import type { RubberDuck } from '.'
import density from './density.json'

const V = T.Vector3

export function rubberDuckAppearance(params: RubberDuck) {
  const { length, radius } = params
  // Estimate the sculpted head center in local space (matching duckBodyProfile[7..8] + headStations[2]).
  const headX = length * 0.235 + radius * 0.16
  const headY = radius * 0.96 + radius * 0.64
  const headR = radius * 0.64

  const billMat = createGarnishMaterial('#ff620a', { shadowHex: '#b82a00', gloss: 0.85 })
  const billLipMat = createGarnishMaterial('#c42a00', { shadowHex: '#701200', gloss: 0.3 })
  const eyeMat = createGarnishMaterial('#101014', { shadowHex: '#040406', gloss: 0.96 })
  const catchlightMat = new T.MeshBasicMaterial({ color: 0xffffff })
  const cheekMat = createGarnishMaterial('#ff887a', { shadowHex: '#d95448', gloss: 0.2 })
  const tuftMat = createGarnishMaterial('#ffd812', { shadowHex: '#c87200', gloss: 0.8 })

  const uniforms = {
    len: { value: length },
    rad: { value: radius },
    keelId: { value: density.keel.material },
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
      void main() {
        vec3 N = normalize(n);
        // Inner hollow vinyl cavity: deep warm sunlit amber shadow + unmistakable gleaming bronze-brass keel plate on bottom floor!
        if (local.y < rad * 0.82 && dot(normalize(vec3(0.0, local.y, local.z) + 1e-5), localNormal) < -0.22) {
          float bowlLight = smoothstep(-0.55, 0.75, dot(N, normalize(vec3(-0.45, 0.86, 0.50))));
          vec3 innerCol = mix(lin(vec3(0.62, 0.34, 0.02)), lin(vec3(1.0, 0.84, 0.26)), 0.22 + 0.78 * bowlLight);
          // Gleaming polished metallic bronze-brass keel weight slab nestled cleanly on the BOTTOM interior floor (localNormal.y > 0.45)!
          if (localNormal.y > 0.42 && local.y < -rad * 0.32 && abs(local.x) < len * 0.38) {
            float metalBand = 0.5 + 0.5 * sin(local.x * 26.0 + local.z * 22.0);
            float glint = 1.0 - smoothstep(0.08, 0.22, abs(fract(local.x * 3.5 + local.z * 2.0) - 0.5));
            innerCol = mix(lin(vec3(0.46, 0.28, 0.06)), lin(vec3(0.98, 0.80, 0.26)), 0.32 + 0.52 * metalBand);
            innerCol = mix(innerCol, lin(vec3(1.0, 0.98, 0.84)), 0.65 * glint);
          }
          gl_FragColor = vec4(innerCol, 1.0);
          #include <colorspace_fragment>
          return;
        }

        // Joyful sunny canary-yellow bath-toy vinyl shading into warm marigold-orange shadows!
        vec3 canary = lin(vec3(1.0, 0.86, 0.05));
        vec3 marigold = lin(vec3(1.0, 0.68, 0.02));
        vec3 col = mix(marigold, canary, smoothstep(-rad * 0.65, rad * 0.55, local.y));

        // Crisp sculpted mid-flank cartoon side wing (centered forward at +0.03*len, +0.10*rad) with clean fine ink contour!
        float wingInk = 0.0;
        float wingUnder = 0.0;
        if (local.y > -rad * 0.40 && local.y < rad * 0.68 && abs(local.z) > rad * 0.58) {
          vec2 wp = vec2((local.x - len * 0.03) / (len * 0.28), (local.y - rad * 0.10) / (rad * 0.42));
          float wa = atan(wp.y, wp.x);
          // 3 cute scalloped wingtip feathers along the trailing rear edge (-X)!
          float featherScallop = wp.x < -0.15 ? 0.09 * sin(wa * 9.0) : 0.0;
          float wd = length(wp) - featherScallop;
          // Crisp lower/rear wing ink outline + subtle upper shoulder fold!
          float lowerRear = 1.0 - smoothstep(0.18, 0.68, wp.y);
          float upperArc = (1.0 - smoothstep(0.03, 0.072, abs(wd - 0.86))) * smoothstep(0.15, 0.55, wp.y) * step(wp.x, 0.15);
          wingInk = max((1.0 - smoothstep(0.028, 0.068, abs(wd - 0.86))) * lowerRear, 0.55 * upperArc);
          // Crisp inner scalloped feather ticks at trailing edge
          float fNotch1 = (1.0 - smoothstep(0.022, 0.052, abs(wp.y + 0.14))) * step(wp.x, -0.44) * step(-0.84, wp.x);
          float fNotch2 = (1.0 - smoothstep(0.022, 0.052, abs(wp.y - 0.10))) * step(wp.x, -0.48) * step(-0.86, wp.x);
          wingInk = max(wingInk, 0.72 * max(fNotch1, fNotch2));
          // Warm deep-marigold shadow tucked cleanly beneath the raised wing!
          wingUnder = smoothstep(0.84, 1.08, wd) * (1.0 - smoothstep(1.08, 1.40, wd)) * (1.0 - smoothstep(-0.42, 0.14, wp.y));
          col = mix(col, lin(vec3(0.94, 0.44, 0.01)), 0.72 * wingUnder);
        }

        // Warm marigold shadow tint completely banishes any greenish-olive cast!
        col = toonShade(col, N, vec3(0.84, 0.44, 0.06));
        // Glossy wet-vinyl anime specular highlight crescent + bright sparkle dot!
        col = animeGlint(
          col,
          N,
          vec2(-0.34, 0.54),
          vec2(4.4, 8.8),
          0.38,
          vec2(-0.55, 0.35),
          lin(vec3(1.0, 0.96, 0.62)),
          0.92 * (1.0 - wingInk)
        );
        // Apply crisp dark-espresso cartoon ink wing outline AFTER lighting & glint (matches ink.ts!)
        col = mix(col, lin(vec3(0.18, 0.075, 0.018)), 0.94 * wingInk);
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
      uniform float keelId;
      void main() {
        vec3 col = lin(vec3(1.0, 0.88, 0.22)) * (0.96 + 0.04 * hash3(local * 220.0));
        if (abs(region - keelId) < 0.1) {
          // Bright burnished gold-brass keel ballast cross-section with crisp dark rim & bright specular highlight!
          float sheen = 0.5 + 0.5 * sin(local.x * 28.0 + local.z * 28.0);
          float glint = 1.0 - smoothstep(0.08, 0.22, abs(fract(local.z * 5.0 + local.y * 3.0) - 0.5));
          col = mix(lin(vec3(0.46, 0.28, 0.06)), lin(vec3(0.98, 0.80, 0.26)), 0.35 + 0.55 * sheen);
          col = mix(col, lin(vec3(1.0, 0.98, 0.86)), 0.65 * glint);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })

  function garnish(group: T.Group, part: Part) {
    // 1. Plump, softly rounded glossy orange 3D duck bill (upper + lower smiling bill)!
    const billAnchor = new V(headX + headR * 0.95, headY - headR * 0.08, 0)
    if (isPointOnPart(part, billAnchor, headR * 0.85)) {
      const bill = new T.Group()
      bill.position.set(headX + headR * 0.84, headY - headR * 0.08, 0)
      // Wider classic plump spoon-shaped rubber duck bill!
      const upper = new T.Mesh(new T.SphereGeometry(headR * 0.44, 18, 14), billMat)
      upper.position.set(headR * 0.26, headR * 0.05, 0)
      upper.scale.set(1.24, 0.44, 1.24)
      upper.rotation.z = -0.10
      outline(upper, 0.008)
      upper.castShadow = true
      bill.add(upper)
      const lower = new T.Mesh(new T.SphereGeometry(headR * 0.36, 16, 12), billMat)
      lower.position.set(headR * 0.22, -headR * 0.11, 0)
      lower.scale.set(1.10, 0.34, 1.08)
      lower.rotation.z = 0.06
      outline(lower, 0.007)
      bill.add(lower)
      // Cute subtle smiling lip groove between upper & lower bill
      const seam = new T.Mesh(new T.TorusGeometry(headR * 0.32, headR * 0.028, 6, 16, Math.PI), billLipMat)
      seam.position.set(headR * 0.18, -headR * 0.03, 0)
      seam.rotation.x = Math.PI / 2
      seam.rotation.z = -Math.PI / 2
      bill.add(seam)
      group.add(bill)
    }

    // 2. Two glossy 3D domed cartoon black eyes with crisp white anime catchlights + rosy cheeks!
    for (const side of [-1, 1]) {
      const eyePos = new V(headX + headR * 0.56, headY + headR * 0.26, side * headR * 0.78)
      if (isPointOnPart(part, eyePos, headR * 0.75)) {
        const eyeR = headR * 0.21
        const eye = new T.Mesh(new T.SphereGeometry(eyeR, 14, 12), eyeMat)
        eye.position.copy(eyePos)
        eye.scale.set(0.88, 1.04, 0.65)
        eye.rotation.y = side * 0.45
        outline(eye, 0.005)
        group.add(eye)
        const spec = new T.Mesh(new T.SphereGeometry(eyeR * 0.36, 8, 8), catchlightMat)
        spec.position.set(
          eyePos.x + eyeR * 0.25,
          eyePos.y + eyeR * 0.34,
          eyePos.z + side * eyeR * 0.56,
        )
        group.add(spec)
        // Soft coral-pink rosy cheek blush!
        const blush = new T.Mesh(new T.SphereGeometry(headR * 0.16, 10, 8), cheekMat)
        blush.position.set(headX + headR * 0.42, headY - headR * 0.06, side * headR * 0.88)
        blush.scale.set(1.15, 0.72, 0.35)
        group.add(blush)
      }
    }

    // 3. Cute plump 2-curl bath-toy feather crest rooted smoothly into the duck's crown!
    const tuftPos = new V(headX - headR * 0.04, headY + headR * 0.88, 0)
    if (isPointOnPart(part, tuftPos, headR * 0.72)) {
      const c1 = new T.CatmullRomCurve3([
        new V(0, 0, 0),
        new V(-headR * 0.10, headR * 0.26, 0),
        new V(-headR * 0.32, headR * 0.32, 0),
      ])
      const t1 = new T.Mesh(new T.TubeGeometry(c1, 10, headR * 0.11, 8, false), tuftMat)
      t1.position.copy(tuftPos)
      outline(t1, 0.007)
      group.add(t1)
      const c2 = new T.CatmullRomCurve3([
        new V(headR * 0.06, 0, 0),
        new V(headR * 0.04, headR * 0.20, 0),
        new V(-headR * 0.12, headR * 0.26, 0),
      ])
      const t2 = new T.Mesh(new T.TubeGeometry(c2, 8, headR * 0.085, 8, false), tuftMat)
      t2.position.copy(tuftPos)
      outline(t2, 0.006)
      group.add(t2)
    }
  }

  return createSolidAppearance(surface, section, {
    outlineWidth: 0.013,
    garnish,
    partAwareGarnish: true,
    extraDisposables: [billMat, billLipMat, eyeMat, catchlightMat, cheekMat, tuftMat],
  })
}
