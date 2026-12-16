import * as T from 'three'
import { fruitLighting, outline } from '../../ink'
import type { Part } from '../../geometry/solid'
import type { Banana } from '.'
import density from './density.json'

// Recover the position along the original arc even after a piece has moved.
const common = `
  varying vec3 local;
  uniform float bend, arcRadius, offset, phase, radius;
  vec2 crossSection() {
    return vec2(length(vec2(local.x, local.z + offset)) - arcRadius, local.y);
  }
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(39.23, 17.47)) + phase) * 43758.55);
  }
`

export function bananaAppearance(params: Banana) {
  const uniforms = {
    bend: { value: params.bend },
    arcRadius: { value: params.arcRadius },
    offset: { value: params.offset },
    radius: { value: params.radius },
    phase: { value: params.phase },
    peel: { value: density.peel.material },
  }
  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 local, n;
      void main() {
        local = position;
        n = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: common + fruitLighting + `
      varying vec3 n;
      void main() {
        float a = atan(local.x, local.z + offset);
        float u = a / bend;
        vec2 p = crossSection();
        float v = atan(p.y, p.x);
        float rib = .5 + .5 * cos(5. * v + phase);
        float fiber = sin(63. * v + 2. * sin(a * 3. + phase));
        vec3 col = mix(vec3(1., .51, .012), vec3(1., .87, .055), .18 + .56 * rib + .03 * fiber);
        col = mix(col, vec3(1., .95, .39), .46 * smoothstep(.9, 1., rib));
        float ends = smoothstep(.68, 1.04, abs(u) + .04 * rib);
        col = mix(col, vec3(.39, .64, .02), ends * .85);
        // Wrapped rows of sparse freckles and a dark blossom scar.
        vec2 grid = vec2(a * 14., v * (16. / 6.2831853));
        vec2 cell = vec2(floor(grid.x), mod(floor(grid.y), 16.));
        float h = hash(cell);
        vec2 delta = fract(grid) - .22 - .56 * vec2(fract(h * 47.), fract(h * 73.));
        float spot = step(.86, h) * (1. - smoothstep(.055, .15, length(delta)));
        col = mix(col, vec3(.32, .094, .012), .8 * spot);
        float cap = max(1. - smoothstep(-.034, -.014, a + bend),
                        smoothstep(.251, .284, a - bend + .012 * fiber));
        col = mix(col, vec3(.18, .055, .014), cap);
        vec3 N = normalize(n);
        col *= fruitShade(N);
        vec2 glint = vec2((u + .38) * 6., (N.y - .59) * 9.);
        float dotDistance = length(vec2(1.8 * (u + .62), N.y - .53));
        col = fruitGlint(col, glint, dotDistance, vec3(1., .85, .25));
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  })
  const section = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute float tissue;
      varying float region;
      varying vec3 local;
      void main() {
        region = tissue;
        local = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: common + `
      varying float region;
      uniform float peel;
      void main() {
        vec2 p = crossSection() / radius;
        float r = length(p);
        float theta = atan(p.y, p.x);
        float lobe = .5 + .5 * cos(3. * theta + phase);
        vec3 col = mix(vec3(1., .91, .61), vec3(1., .68, .32), .35 * r + .21 * lobe);
        float seam = smoothstep(.945, .995, lobe) * (1. - smoothstep(.15, .57, r));
        col = mix(col, vec3(.82, .45, .16), .44 * seam);
        float pip = length(vec2(r - .17, (1. - lobe) * .32));
        col = mix(col, vec3(.39, .17, .052), .84 * (1. - smoothstep(.02, .055, pip)));
        if (abs(region - peel) < .1) col = vec3(1., .64, .045);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  })
  function model(part: Part) {
    const group = new T.Group()
    const shape = new T.BufferGeometry()
    shape.setAttribute('position', new T.BufferAttribute(part.vertices, 3))
    shape.setIndex(new T.BufferAttribute(part.exterior, 1))
    shape.computeVertexNormals()
    const skin = new T.Mesh(shape, surface)
    outline(skin, 0.011)
    skin.castShadow = true
    group.add(skin)
    if (part.caps.length) {
      const lid = new T.BufferGeometry()
      const positions = new Float32Array(part.caps.length * 3)
      const tissue = new Float32Array(part.caps.length)
      part.caps.forEach((id, i) => {
        positions.set(part.vertices.subarray(id * 3, id * 3 + 3), i * 3)
        tissue[i] = part.materials[Math.floor(i / 3)]
      })
      lid.setAttribute('position', new T.BufferAttribute(positions, 3))
      lid.setAttribute('tissue', new T.BufferAttribute(tissue, 1))
      lid.computeVertexNormals()
      const cap = new T.Mesh(lid, section)
      cap.castShadow = true
      group.add(cap)
    }
    return { group, skin }
  }
  return {
    model,
    section,
    dispose() {
      surface.dispose()
      section.dispose()
    },
  }
}
