import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { section } from '../items/watermelon'
import { layers, shells, type ReviewData } from './data'
import type { Reference } from './reference'

export type Visibility = { structure: boolean; heat: boolean; analysis: boolean }

export function createReview(
  canvas: HTMLCanvasElement,
  data: ReviewData,
  onContextLost?: (lost: boolean) => void,
) {
  const { solid, fruit, plane } = data
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 40)
  // Start close to the player's view, tilted enough to see the cut surface.
  const facing = plane.normal.clone().applyQuaternion(data.rotation)
  if (facing.z < 0) facing.negate()
  camera.position.set(0, 0, 6).addScaledVector(facing, 2.45)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minZoom = 0.58
  controls.maxZoom = 4
  controls.update()
  controls.saveState()

  const model = new T.Group()
  model.quaternion.copy(data.rotation)
  scene.add(model)
  const key = new T.DirectionalLight(0xfff4da, 2)
  key.position.set(-3, 4, 5)
  scene.add(key, new T.HemisphereLight(0xffffff, 0xc4d9ff, 1.95))

  const tissues = layers(data, false)
  const shellEntries = fruit
    ? [fruit.radii, fruit.inner].map((r, i) => {
        const geo = new T.SphereGeometry(1, 80, 48).scale(r.x, r.y, r.z)
        if (i) geo.translate(fruit.core.x, fruit.core.y, fruit.core.z)
        return { id: i, geometry: geo }
      })
    : shells(solid!).map(([id, indices]) => {
        const geo = new T.BufferGeometry().setFromPoints(solid!.vertices)
        geo.setIndex(indices)
        geo.computeVertexNormals()
        return { id, geometry: geo }
      })
  const shapes = shellEntries.map((entry) => entry.geometry)
  const meshes = shellEntries.map(({ id, geometry }, i) => {
    const material = new T.MeshPhongMaterial({
      transparent: true, depthWrite: false, shininess: 32, specular: 0x262626,
    })
    // Keep the silhouette legible without obscuring the inner tissues.
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `diffuseColor.a += (1.0 - diffuseColor.a) * pow(1.0 - abs(normal.z), 2.0);
         #include <opaque_fragment>`,
      )
    }
    const mesh = new T.Mesh(geometry, material)
    mesh.renderOrder = 5 - i
    mesh.userData.tissueId = id
    model.add(mesh)
    return mesh
  })
  const box = new T.Box3().setFromObject(model, true)
  const center = box.getCenter(new T.Vector3())
  model.position.copy(center).negate()
  const size = box.getSize(new T.Vector3())
  const radius = Math.max(size.x, size.y, size.z) * 0.5

  const diagram = new T.Group()
  model.add(diagram)
  const caps = new T.Group()
  model.add(caps)
  const sections: { mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>; ids: number[] }[] = []
  function addSection(geo: T.BufferGeometry, material = 0) {
    const ids = Array.from({ length: geo.attributes.position.count }, (_, i) =>
      geo.attributes.tissue?.getX(i) ?? material)
    geo.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(ids.length * 3), 3))
    const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({
      vertexColors: true, side: T.DoubleSide, transparent: true, depthWrite: false,
    }))
    mesh.renderOrder = 8 + material
    caps.add(mesh)
    sections.push({ mesh, ids })
  }
  if (fruit) {
    const { axis, k } = section(plane, fruit.inner, fruit.core)
    if (Math.abs(k) < 1) {
      addSection(new T.CircleGeometry(Math.sqrt(1 - k * k), 96)
        .translate(0, 0, k)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), axis))
        .scale(fruit.inner.x, fruit.inner.y, fruit.inner.z)
        .translate(fruit.core.x, fruit.core.y, fruit.core.z), 1)
    }
  }
  const actual = '#42edff'
  const ideal = '#ffcf4e'
  // Copy the cut contours from the same caps that appear on the scales.
  // Opposing caps share a boundary. Only draw one side of each cut.
  for (const cap of data.faces) {
    const n = new T.Vector3().fromBufferAttribute(cap.attributes.normal, 0)
    if (n.dot(plane.normal) < 0) continue
    addSection(cap.clone())
    const stroke = new T.LineSegments(
      new T.EdgesGeometry(cap, 90),
      new T.LineBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false }),
    )
    stroke.renderOrder = 10
    caps.add(stroke)
  }

  // Align the rectangle with the original stroke, not the random resting
  // rotation. Fit both parallel planes to the same tissue bounds.
  const inverse = model.quaternion.clone().invert()
  const depth = new T.Vector3(0, 0, 1).applyQuaternion(inverse)
  const tangent = new T.Vector3().crossVectors(depth, plane.normal)
  if (tangent.lengthSq() < 1e-8) tangent.set(1, 0, 0).applyQuaternion(inverse)
  tangent.normalize()
  const across = new T.Vector3().crossVectors(plane.normal, tangent).normalize()
  const basis = new T.Matrix4().makeBasis(tangent, across, plane.normal)
  const bounds = new T.Box3()
  const point = new T.Vector3()
  const positions = shapes[0].attributes.position
  const toPlane = basis.clone().transpose()
  for (let i = 0; i < positions.count; i++) {
    bounds.expandByPoint(point.fromBufferAttribute(positions, i).applyMatrix4(toPlane))
  }
  const localCenter = bounds.getCenter(new T.Vector3()).applyMatrix4(basis)
  const span = bounds.getSize(new T.Vector3()).addScalar(radius * 0.27)
  function marker(color: string, dashed: boolean) {
    const group = new T.Group()
    group.quaternion.setFromRotationMatrix(basis)
    const square = new T.PlaneGeometry(span.x, span.y)
    const sheet = new T.Mesh(square, new T.MeshBasicMaterial({
      color, transparent: true, opacity: dashed ? 0.095 : 0.22, side: T.DoubleSide, depthWrite: false,
    }))
    sheet.renderOrder = 6
    const line = new T.LineSegments(new T.EdgesGeometry(square), new T.LineDashedMaterial({
      color, transparent: true, depthTest: false,
      dashSize: radius * (dashed ? 0.075 : 3), gapSize: dashed ? radius * 0.047 : 0,
    }))
    line.computeLineDistances()
    line.renderOrder = 7
    group.add(sheet, line)
    diagram.add(group)
    return group
  }
  const cut = marker(actual, false)
  plane.projectPoint(localCenter, cut.position)
  const guide = marker(ideal, true)
  const dot = new T.Mesh(new T.SphereGeometry(radius * 0.047, 24, 16),
    new T.MeshBasicMaterial({ color: 0xff3c61, transparent: true, depthTest: false }))
  dot.position.copy(data.center)
  dot.renderOrder = 11
  const halo = new T.Mesh(new T.SphereGeometry(radius * 0.065, 24, 16),
    new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false }))
  halo.position.copy(data.center)
  halo.renderOrder = 10
  diagram.add(halo, dot)

  // Reserve room for the gesture hint even on short landscape screens.
  const extent = new T.Box3().setFromObject(model, true)
  const halfWidth = Math.max(-extent.min.x, extent.max.x)
  const halfHeight = Math.max(-extent.min.y, extent.max.y)
  const render = () => renderer.render(scene, camera)
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    const half = Math.max(radius * 0.92, halfWidth * h / w * 1.2, halfHeight * h / Math.max(1, h - 58))
    camera.top = half
    camera.bottom = -half
    camera.left = -half * w / h
    camera.right = half * w / h
    camera.updateProjectionMatrix()
    render()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  controls.addEventListener('change', render)
  const onLost = (e: Event) => {
    e.preventDefault()
    onContextLost?.(true)
  }
  const onRestored = () => {
    resize()
    onContextLost?.(false)
  }
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  resize()
  return {
    show({ structure, heat, analysis }: Visibility, reference: Reference | null | undefined) {
      const uniform = typeof solid?.density === 'number'
      const nested = structure && !(heat && uniform)
      caps.visible = structure || heat
      const colors = tissues.map((t) => new T.Color(heat ? t.heat : t.color))
      for (const { mesh, ids } of sections) {
        const attribute = mesh.geometry.attributes.color
        ids.forEach((id, i) => {
          const { r, g, b } = colors[id] ?? colors[0]
          attribute.setXYZ(i, r, g, b)
        })
        attribute.needsUpdate = true
        mesh.material.opacity = heat ? 0.97 : 0.65
      }
      meshes.forEach((mesh, i) => {
        const tissue = tissues[mesh.userData.tissueId as number] ?? tissues[0]
        mesh.visible = i === 0 || nested
        mesh.material.color.set(heat ? tissue.heat : tissue.color)
        mesh.material.opacity = !nested
          ? heat && !uniform ? 0.25 : analysis ? 0.7 : 1
          : i === meshes.length - 1 ? 0.97 : i === 0 ? 0.22 : 0.32
      })
      diagram.visible = analysis
      guide.visible = !!reference && Math.abs(reference.constant - plane.constant) > 1e-6
      if (reference) guide.position.copy(cut.position).addScaledVector(plane.normal, plane.constant - reference.constant)
      render()
    },
    reset: () => controls.reset(),
    dispose() {
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      controls.removeEventListener('change', render)
      controls.dispose()
      model.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.LineSegments) {
          obj.geometry.dispose()
          obj.material.dispose()
        }
      })
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
