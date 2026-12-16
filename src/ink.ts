import * as T from 'three'

// Expand back faces along their normals. The shared geometry follows each rigid body.
const ink = new T.ShaderMaterial({
  side: T.BackSide,
  uniforms: { width: { value: 0.016 } },
  vertexShader: `
    uniform float width;
    void main(){
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position+width*normal,1.);
    }
  `,
  fragmentShader: 'void main(){gl_FragColor=vec4(.072,.039,.018,1.);}',
})
const fine = ink.clone()
fine.uniforms.width.value = 0.006
const custom = new Map<number, T.ShaderMaterial>()
export function outline(mesh: T.Mesh, thin: boolean | number = false) {
  let material = thin === true ? fine : ink
  if (typeof thin === 'number') {
    material = custom.get(thin) ?? (() => {
      const m = ink.clone()
      m.uniforms.width.value = thin
      custom.set(thin, m)
      return m
    })()
  }
  const contour = new T.Mesh(mesh.geometry, material)
  contour.name = 'ink'
  mesh.add(contour)
}

// Shared linear-light bands and a clean two-part reflection, independent of skin detail.
export const fruitLighting = `
  float fruitShade(vec3 N) {
    float light = dot(N, normalize(vec3(-.45, .86, .5)));
    return .33 + .24 * smoothstep(-.27, -.22, light)
               + .28 * smoothstep(.13, .19, light)
               + .15 * smoothstep(.55, .61, light);
  }
  vec3 fruitGlint(vec3 col, vec2 glint, float dotDistance, vec3 halo) {
    float shine = length(glint);
    col = mix(col, halo, .29 * (1. - smoothstep(.9, 1.85, shine)));
    col = mix(col, vec3(1., .96, .8), .9 * (1. - smoothstep(.83, 1., shine)));
    return mix(col, vec3(1., .91, .65), .95 * (1. - smoothstep(.04, .05, dotDistance)));
  }
`
