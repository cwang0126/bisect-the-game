import * as T from 'three'
import { fruitLighting, outline } from '../../ink'
import type { Part } from '../../geometry/solid'
import type { Apple } from '.'
import density from './density.json'

const V = T.Vector3
const wood = new T.MeshStandardMaterial({ color: 0x753708 })
const green = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })
const vein = new T.MeshBasicMaterial({ color: 0xd8ef68 })

function garnish(group: T.Group, height: number) {
  const sprig = new T.Group()
  sprig.scale.setScalar(height)
  const branch = new T.CatmullRomCurve3([
    new V(0, 0.59, 0),
    new V(-0.025, 0.9, 0),
    new V(-0.15, 1.17, 0),
  ])
  const stem = new T.Mesh(new T.TubeGeometry(branch, 12, 0.046, 9, false), wood)
  outline(stem)
  sprig.add(stem)
  const leaf = new T.BufferGeometry()
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    veins: T.Vector3[] = []
  for (let i = 0; i <= 14; i++) {
    const t = i / 14
    const width = 0.23 * Math.sin(Math.PI * t)
    const mid = new V(
      -0.055 + t * 0.84,
      0.975 + 0.32 * t + 0.09 * Math.sin(t * Math.PI),
      0.025 + 0.13 * t,
    )
    veins.push(mid.clone().add(new V(0, 0.012, 0.008)))
    for (const side of [-1, 0, 1]) {
      points.push(mid.x, mid.y - width * (0.32 * Math.abs(side) + 0.62 * side), mid.z + side * width)
      colors.push(...new T.Color(side < 0 ? 0xc2f729 : side > 0 ? 0x319402 : 0x78c500).toArray())
    }
    if (i) for (const k of [3 * i - 3, 3 * i - 2]) indices.push(k, k + 1, k + 3, k + 1, k + 4, k + 3)
  }
  leaf.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  leaf.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  leaf.setIndex(indices)
  leaf.computeVertexNormals()
  sprig.add(
    new T.Mesh(leaf, green),
    new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(veins), 14, 0.009, 5), vein),
  )
  group.add(sprig)
}

const common = `
  varying vec3 local;
  uniform vec3 size;
  uniform float phase;
  float hash(vec3 p) {
    return fract(sin(dot(floor(p),vec3(39.23,17.47,53.61)))*43758.55);
  }
`

// Shared across the intact apple, detached pieces and both scale portraits.
export function appleAppearance(params: Apple) {
  const { radius, height, offset, phase } = params
  const uniforms = {
    size: { value: new V(radius, height, radius) },
    phase: { value: phase },
    center: { value: new V().fromArray(offset) },
    peelId: { value: density.peel.material },
    coreId: { value: density.core.material },
  }
  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 local, n;
      void main(){
        local=position;
        n=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:
      common +
      `
      ${fruitLighting}
      varying vec3 n;
      void main(){
        vec3 p=local/size;
        vec3 N=normalize(n);
        float a=atan(p.z,p.x)+phase;
        float stripe=sin(a*31.+3.*p.y+sin(6.*a))*.5+.5;
        float blush=smoothstep(.36,1.,abs(p.y)+.12*stripe+.12*sin(5.*a));
        vec3 col=mix(vec3(.83,.009,.022),vec3(1.,.17,.024),.09*stripe+.78*blush);
        col=mix(col,vec3(1.,.55,.065),.75*(1.-smoothstep(.1,.41,length(p.xz))));
        vec3 cells=p*23.+.27*sin(p.yzx*41.+phase);
        float fleck=length(fract(cells)-.5);
        col=mix(col,vec3(1.,.66,.26),.65*step(.64,hash(cells))*(1.-smoothstep(.09,.155,fleck)));
        col*=fruitShade(N);
        vec2 glint=N.xy-vec2(-.43,.52);
        glint.y-=.58*glint.x;
        col=fruitGlint(col,glint*vec2(4.9,11.),length(N.xy-vec2(-.64,.32)),vec3(1.,.48,.25));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  })
  const section = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute float tissue;
      varying float region;
      varying vec3 local;
      void main(){
        region=tissue;
        local=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:
      common +
      `
      varying float region;
      uniform float peelId,coreId;
      uniform vec3 center;
      void main(){
        vec3 p=(local-center)/size;
        vec3 col=mix(vec3(1.,.91,.57),vec3(1.,.74,.32),.42*length(p));
        if(abs(region-peelId)<.1) col=vec3(.88,.026,.012);
        if(abs(region-coreId)<.1){
          col=vec3(.91,.59,.21);
          // The seed markings are anchored in the same 3D core on both sides.
          for(int i=0;i<5;i++){
            float a=(float(i)*6.2831853-phase)/5.;
            vec2 d=vec2(cos(a),sin(a));
            vec3 q=vec3(dot(d,p.xz)-.15,p.y,d.x*p.z-d.y*p.x);
            q.x-=.15*q.y;
            float chamber=length(q/vec3(.116,.31,.105));
            col=mix(col,vec3(1.,.82,.43),1.-smoothstep(.83,1.,chamber));
            q.y+=.035;
            float seed=length(q/vec3(.065,.15,.055));
            col=mix(col,vec3(.105,.031,.009),1.-smoothstep(.84,1.,seed));
          }
        }
        gl_FragColor=vec4(col*(.93+.07*hash(local*360.)),1.);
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
    outline(skin, true)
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
    if (stem) garnish(group, height)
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
