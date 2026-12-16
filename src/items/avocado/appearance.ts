import * as T from 'three'
import { fruitLighting, outline } from '../../ink'
import type { Part } from '../../geometry/solid'
import { avocadoPitAxes, avocadoSpineZ, avocadoStem, type Avocado } from '.'
import density from './density.json'

const V = T.Vector3
const nubMaterial = new T.MeshStandardMaterial({ color: 0x753708 })
const capMaterial = new T.MeshStandardMaterial({ color: 0x4a2004 })
const collarMaterial = new T.MeshStandardMaterial({ color: 0x358208 })

function garnish(group: T.Group, params: Avocado) {
  const tip = avocadoStem(params)
  const prevZ = avocadoSpineZ(params, 0.92)
  const outward = new V(0.08 * params.length, 0, tip.z - prevZ).normalize()
  const up = new V(0, 1, 0)
  const side = new V().crossVectors(outward, up).normalize()
  const orthoUp = new V().crossVectors(side, outward).normalize()

  const button = new T.Group()
  button.position.copy(tip)
  button.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(outward, orthoUp, side))
  const scale = params.radius * 0.2
  button.scale.setScalar(scale)

  // Compact emerald calyx collar sitting flush at the neck tip.
  const collar = new T.Mesh(new T.CylinderGeometry(0.64, 0.9, 0.34, 12), collarMaterial)
  collar.rotation.z = -Math.PI / 2
  collar.position.x = 0.04
  button.add(collar)

  // Woody Hass stem button nub.
  const nub = new T.Mesh(new T.CylinderGeometry(0.42, 0.56, 0.62, 12), nubMaterial)
  nub.rotation.z = -Math.PI / 2
  nub.position.x = 0.34
  outline(nub, 0.01)
  button.add(nub)

  const cap = new T.Mesh(new T.SphereGeometry(0.43, 10, 8), capMaterial)
  cap.scale.set(0.45, 1, 1)
  cap.position.x = 0.64
  button.add(cap)

  group.add(button)
}

const common = `
  varying vec3 local;
  uniform float len;
  uniform float rad;
  uniform float neck;
  uniform float bend;
  uniform float phase;
  uniform vec3 pitCenter;
  uniform vec3 pitAxes;
  float hash(vec3 p) {
    return fract(sin(dot(floor(p), vec3(39.23, 17.47, 53.61))) * 43758.55);
  }
  float spineZ(float u) {
    return bend * len * pow(max(0.0, u - 0.34), 1.65);
  }
  // Smooth approximation of the outer pear radius fraction for flesh shading.
  float pearRadius(float u) {
    float base = sin(clamp(u, 0.0, 1.0) * 3.14159265);
    float belly = pow(max(base, 0.0001), 0.58) * mix(1.06, 0.58, smoothstep(0.32, 0.92, u));
    float nw = clamp((u - 0.4) / 0.48, 0.0, 1.0);
    float sm = nw * nw * (3.0 - 2.0 * nw);
    return rad * belly * (1.0 + (neck - 1.0) * sm);
  }
`

// Shared across the intact avocado, detached pieces and both scale portraits.
export function avocadoAppearance(params: Avocado) {
  const uniforms = {
    len: { value: params.length },
    rad: { value: params.radius },
    neck: { value: params.neck },
    bend: { value: params.bend },
    phase: { value: params.phase },
    pitCenter: { value: new V().fromArray(params.pitOffset) },
    pitAxes: { value: avocadoPitAxes(params) },
    skinId: { value: density.skin.material },
    pitId: { value: density.pit.material },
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
    fragmentShader:
      common +
      `
      ${fruitLighting}
      varying vec3 n;
      // Pairs of offset marks on the same pebble give relief without
      // perturbing the silhouette, lighting bands or specular reflection.
      vec2 pebble(vec3 p) {
        float seed = hash(p);
        vec3 q = fract(p) - .5;
        float r = mix(.19, .39, seed);
        float shade = 1. - smoothstep(.7 * r, r, length(q));
        float sun = 1. - smoothstep(.35 * r, .82 * r, length(q + vec3(.08, -.08, .0)));
        return vec2(shade, sun);
      }
      void main() {
        float u = clamp(local.x / len + .5, 0., 1.);
        vec3 N = normalize(n);
        vec3 p = local / rad;
        vec3 cells = 10. * p + .28 * sin(8. * p.yzx + phase);
        vec2 relief = pebble(cells) + .6 * pebble(1.62 * cells.zxy + .43);
        float mottling = .5 + .5 * sin(4. * p.y + phase + sin(5. * p.x)) * cos(6. * p.z);
        float neckTint = smoothstep(.32, .98, u);
        vec3 col = mix(vec3(.012, .094, .021), vec3(.14, .43, .028), .34 * mottling + .52 * neckTint);
        col = mix(col, vec3(.18, .46, .036), .46 * smoothstep(.16, .85, N.y));
        col *= 1. - .44 * relief.x;
        col += vec3(.067, .132, .009) * relief.y;
        vec3 pores = cells * 2.2;
        float fleck = step(.82, hash(pores)) * (1. - smoothstep(.07, .18, length(fract(pores) - .5)));
        col = mix(col, vec3(.56, .75, .12), .7 * fleck);
        col *= fruitShade(N);

        vec2 glint = N.xy - vec2(-.36, .54);
        glint.y -= .44 * glint.x;
        col = fruitGlint(col, glint * vec2(5.3, 12.), length(N.xy - vec2(-.58, .34)), vec3(.35, .65, .12));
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
    fragmentShader:
      common +
      `
      varying float region;
      uniform float skinId, pitId;
      void main() {
        float u = clamp(local.x / len + 0.5, 0.0, 1.0);
        float zc = spineZ(u);
        vec2 radial = vec2(local.z - zc, local.y);
        float outerR = max(pearRadius(u), 0.05);
        float rRel = clamp(length(radial) / outerR, 0.0, 1.0);
        float a = atan(radial.y, radial.x);

        // Normalized distance inside the slightly egg-shaped pit.
        vec3 relPit = local - pitCenter;
        float relLen = max(length(relPit), 1e-5);
        float egg = 1.0 - 0.07 * (relPit.x / relLen);
        float dPit = length(vec3(relPit.x / pitAxes.x, relPit.y / (pitAxes.y * egg), relPit.z / (pitAxes.z * egg)));

        // Iconic juicy avocado flesh: crisp emerald-lime rim fading to rich butter-gold near pit.
        float rimBand = smoothstep(0.60, 0.97, rRel);
        float pitGlow = 1.0 - smoothstep(1.0, 1.72, dPit);
        float rays = sin(a * 36.0 + u * 10.0 + phase) * 0.5 + 0.5;
        vec3 butter = vec3(1.0, 0.92, 0.24);
        vec3 midFlesh = vec3(0.58, 0.88, 0.055);
        vec3 emeraldRim = vec3(0.14, 0.58, 0.01);
        vec3 col = mix(midFlesh, butter, 0.74 * pitGlow + 0.26 * (1.0 - rimBand));
        col = mix(col, emeraldRim, smoothstep(0.70, 0.98, rRel));

        // Crisp creamy flesh micro-grain & subtle vascular sheen.
        float grain = hash(local * 380.0);
        col *= 0.93 + 0.05 * grain + 0.03 * rays;

        // Outer glossy dark emerald skin border on cut faces.
        if (abs(region - skinId) < 0.1) {
          float innerEdge = smoothstep(0.92, 0.99, rRel);
          col = mix(vec3(0.055, 0.32, 0.008), vec3(0.012, 0.095, 0.004), innerEdge);
        }

        // Large eccentric woody stone pit: crisp mahogany-chestnut coat + fine-grained caramel core.
        if (abs(region - pitId) < 0.1) {
          float coat = smoothstep(0.86, 0.93, dPit);
          float rings = sin(dPit * 32.0 + phase) * 0.5 + 0.5;
          vec3 coreTan = mix(vec3(0.76, 0.38, 0.10), vec3(0.54, 0.21, 0.045), 0.44 * dPit + 0.20 * rings);
          vec3 seedCoat = mix(vec3(0.24, 0.05, 0.006), vec3(0.10, 0.018, 0.003), smoothstep(0.92, 1.0, dPit));
          float seamPlane = abs(relPit.z * cos(phase) - relPit.y * sin(phase)) / max(pitAxes.y, 0.05);
          float cleft = (1.0 - smoothstep(0.012, 0.042, seamPlane)) * (1.0 - smoothstep(0.74, 0.86, dPit));
          coreTan = mix(coreTan, vec3(0.28, 0.08, 0.012), 0.58 * cleft);
          col = mix(coreTan, seedCoat, coat);
          col *= 0.92 + 0.08 * hash(local * 420.0);
        }

        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  })
  function model(part: Part, stem: boolean) {
    const group = new T.Group()
    const shape = new T.BufferGeometry()
    shape.setAttribute('position', new T.BufferAttribute(part.vertices, 3))
    shape.setIndex(new T.BufferAttribute(part.exterior, 1))
    shape.computeVertexNormals()
    const skin = new T.Mesh(shape, surface)
    outline(skin, 0.01)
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
    if (stem) garnish(group, params)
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
