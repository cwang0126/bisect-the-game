import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { item, section, type Watermelon } from './items/watermelon'

import { outline } from './ink'

const V = T.Vector3
const texture = (file: string) => {
  const t = new T.TextureLoader().load(import.meta.env.BASE_URL + file.replace(/^\//, ''))
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 4
  return t
}
let rind: T.Texture | undefined
const wood = texture('/wood.jpg')
// A delayed image load must invalidate a sleeping scene.
export const textureVersion = () => (rind?.version ?? 0) + wood.version
const skinMaterial = new T.ShaderMaterial({
  uniforms: { rind: { value: null }, outer: { value: new V() }, pattern: { value: 0 } },
  vertexShader: `
    varying vec3 unit;
    varying vec3 n;
    uniform vec3 outer;
    void main(){
      unit=position/outer;
      n=normalMatrix*normal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader: `
    varying vec3 unit;
    varying vec3 n;
    uniform sampler2D rind;
    uniform float pattern;
    float randPatina(vec2 pt){
      vec2 brush=floor(vec2(pt.x+.12*pt.y,pt.y)*vec2(790.,48.));
      return fract(sin(dot(brush,vec2(11.2,26.8)))*21345.);
    }
    void main(){
      vec3 N=normalize(n);
      float s=dot(N,normalize(vec3(-.46,.8,.52)));
      float band=.22+.22*smoothstep(-.28,-.23,s)+.26*smoothstep(.14,.19,s)+.25*smoothstep(.52,.56,s);
      vec3 p=normalize(unit);
      vec2 st=vec2(atan(p.z,p.y)/6.2831853+pattern,acos(clamp(p.x,-1.,1.))/3.14159265);
      vec2 coord=vec2(st.x+.12*st.y,st.y);
      vec2 dx=dFdx(coord),dy=dFdy(coord);
      dx.x-=round(dx.x);
      dy.x-=round(dy.x);
      vec3 color=textureGrad(rind,coord,dx,dy).rgb * vec3(.68+pattern*.19,.89,.93);
      float brush=randPatina(st);
      color*=.9+.15*brush;
      color=mix(color,vec3(.02,.16,.024),.14);
      color*=band;
      float rim=1.-smoothstep(.09,.24,N.z);
      color=mix(color,vec3(.013,.021,.003),.64*rim);
      vec2 uv=N.xy-vec2(-.32,.55);
      float sheen=length(vec2(uv.x-.48*uv.y,2.65*(uv.y-.4*uv.x)));
      float fleck=length(N.xy-vec2(-.54,.405));
      color=mix(color,vec3(1.,.99,.68),.85*(1.-smoothstep(.137,.15,sheen))+.78*(1.-smoothstep(.03,.039,fleck)));
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`,
})
const stemMaterial = new T.MeshStandardMaterial({ color: 0x789221 })
export const faceMaterial = new T.ShaderMaterial({
  uniforms: {
    offset: { value: new V() },
    size: { value: new V() },
    outer: { value: new V() },
    pattern: { value: 0 },
  },
  vertexShader: `
    varying vec3 local;
    varying vec2 st;
    void main(){
      local=position; st=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader: `
    varying vec3 local;
    varying vec2 st;
    uniform vec3 offset,size,outer;
    uniform float pattern;
    float rand(vec2 p){return fract(sin(dot(p,vec2(43.2,83.11)))*43758.54);}
    void main(){
      float r=length((local-offset)/size);
      float d=length(local/outer);
      float grain=rand(floor(local.xy*385.+local.z*120.));
      vec3 red=vec3(1.,.025,.045)*(.85+.12*grain+.05*step(.4,sin(r*35.)));
      vec3 pale=vec3(.93,.93,.57);
      vec3 col=mix(red,pale,smoothstep(.97,1.005,r));
      col=mix(col,vec3(.25,.52,.06),smoothstep(.968,.995,d));
      vec2 q=st*11.+pattern*7.;
      float f=rand(floor(q));
      vec2 p=fract(q)-.5;
      p.x+=p.y*(f-.68)*2.;
      if(r>.34 && r<.84 && f>.56){
        col=mix(vec3(.028,.009,.006),col,smoothstep(.85,1.,length(p*vec2(8.,3.7))));
      }
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
})

export function board() {
  const group = new T.Group()
  const mat = new T.MeshStandardMaterial({ map: wood, roughness: 0.91 })
  // Keep the grain but map its tones to light maple.
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #include <map_fragment>
      float grain=smoothstep(0.19,0.97,diffuseColor.r);
      diffuseColor.rgb=mix(vec3(.81,.36,.12),vec3(1.,.69,.38),grain);
    `,
    )
  }
  function layer(w: number, h: number, d: number, y: number, r: number, material = mat) {
    const shape = new RoundedBoxGeometry(w, h, d, 5, r)
    const mesh = new T.Mesh(shape, material)
    mesh.position.y = y
    mesh.receiveShadow = true

    group.add(mesh)
  }
  layer(4.94, 0.29, 2.81, -0.18, 0.123)
  layer(4.67, 0.049, 2.55, -0.038, 0.024, new T.MeshStandardMaterial({ color: 0xf4ac63 }))
  layer(4.54, 0.11, 2.41, -0.055, 0.05)
  const shade = new T.Mesh(
    new T.PlaneGeometry(5.65, 3.64),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;void main(){
      vec2 p=abs((v-.5)*vec2(5.65,3.64))-vec2(2.26,1.19);
      gl_FragColor=vec4(.18,.055,.012,.56*(1.-smoothstep(.10,.45,length(max(p,0.)))));}`,
    }),
  )
  shade.rotation.x = -Math.PI / 2
  shade.position.set(0.04, -0.335, 0.015)
  group.add(shade)
  return group
}

// A spherical cap in normalized fruit coordinates becomes the exact
// ellipsoid segment after rescaling. The lid shares its boundary.
export function melon(fruit: Watermelon, plane?: T.Plane) {
  const { radii, inner, core, pattern } = fruit
  rind ??= texture(item.rind)
  skinMaterial.uniforms.rind.value = rind
  skinMaterial.uniforms.outer.value.copy(radii)
  skinMaterial.uniforms.pattern.value = pattern
  faceMaterial.uniforms.outer.value.copy(radii)
  faceMaterial.uniforms.size.value.copy(inner)
  faceMaterial.uniforms.offset.value.copy(core)
  faceMaterial.uniforms.pattern.value = pattern
  const group = new T.Group()
  const { axis, k } = plane ? section(plane, radii) : { axis: new V(0, 1, 0), k: -1 }
  const angle = Math.acos(k)
  const rotate = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), axis)
  const shape = new T.SphereGeometry(1, 96, 52, 0, 2 * Math.PI, 0, angle)
    .applyQuaternion(rotate)
    .scale(radii.x, radii.y, radii.z)
  const skin = new T.Mesh(shape, skinMaterial)
  outline(skin)
  skin.castShadow = true
  group.add(skin)
  if (plane) {
    const lid = new T.CircleGeometry(Math.sin(angle), 96)
    lid
      .rotateX(Math.PI / 2)
      .translate(0, k, 0)
      .applyQuaternion(rotate)
      .scale(radii.x, radii.y, radii.z)
    // Use a common in-plane basis for seeds on the two opposing faces.
    const basis = plane.normal.clone()
    if ((basis.x || basis.y || basis.z) < 0) basis.negate()
    const a = new V(0, 1, 0)
    if (Math.abs(basis.y) > 0.9) a.set(1, 0, 0)
    a.cross(basis).normalize()
    const b = new V().crossVectors(a, basis)
    const p = new V()
    for (let i = 0; i < lid.attributes.position.count; i++) {
      p.fromBufferAttribute(lid.attributes.position, i)
      lid.attributes.uv.setXY(i, p.dot(a) * 0.5 + 0.5, p.dot(b) * 0.5 + 0.5)
    }
    const cap = new T.Mesh(lid, faceMaterial)
    cap.castShadow = true
    group.add(cap)
  }
  if (!plane || plane.distanceToPoint(new V(radii.x, 0, 0)) > 0) {
    const curve = new T.CatmullRomCurve3([
      new V(1.23, 0, 0),
      new V(1.32, 0.09, 0),
      new V(1.36, 0.23, 0.018),
      new V(1.5, 0.28, 0.03),
      new V(1.54, 0.16, 0.045),
      new V(1.46, 0.13, 0.05),
      new V(1.44, 0.18, 0.05),
    ])
    const stem = new T.Mesh(new T.TubeGeometry(curve, 34, 0.032, 10, false), stemMaterial)
    stem.position.x = radii.x - item.radii[0]
    outline(stem)
    group.add(stem)
  }
  return { group, skin }
}

export function hull(radii: T.Vector3, plane?: T.Plane) {
  const { axis, k } = plane ? section(plane, radii) : { axis: new V(0, 1, 0), k: -1 }
  const rotation = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), axis)
  const shape = new T.SphereGeometry(1, 28, 32, 0, 2 * Math.PI, 0, Math.acos(k))
    .rotateX(plane ? 0 : Math.PI / 64)
    .applyQuaternion(rotation)
    .scale(radii.x, radii.y, radii.z)
  const points = new Float32Array(shape.attributes.position.array)
  shape.dispose()
  return points
}
export function disposeGeometry(object: T.Object3D) {
  object.traverse((child) => {
    if (child instanceof T.Mesh && child.name !== 'ink') child.geometry.dispose()
  })
}
