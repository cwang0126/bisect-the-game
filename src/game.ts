import * as T from 'three'
import { observation, supportModel } from './observation'
import type { Tool } from './tools'
import type { ReviewData } from './review/data'
import { drawTrail } from './trail'
import { strike, slashPath, type SlashPath } from './slash'
import R from '@dimforge/rapier3d-compat'
import { board, disposeGeometry, faceMaterial, hull, melon, textureVersion } from './art'
import { generate, specimenParameters, type Specimen } from './geometry/specimen'
import { loadAppearance } from './items/appearance'
import { carrotCrown } from './items/carrot'
import { avocadoStem } from './items/avocado'
import { prepare, type Part } from './geometry/solid'
import { cutter } from './geometry/worker'
import { items, type Scenario } from './scenario'
import { score, minStrokeSpan, Result, Sample, stroke } from './model'
import { item, watermelon } from './items/watermelon'
import {
  createAdaptiveQuality,
  effectivePixelRatio,
  recordActiveFrame,
  setQualityMode,
  type Quality,
} from './quality'

const V = T.Vector3
const clamp = T.MathUtils.clamp
const ready = R.init()
export type Mode = 'observe' | 'place' | 'slice'
export type Notice = 'slow' | 'curve' | 'short' | 'miss' | 'wait' | 'ready' | 'drop' | 'error' | ''
export type { Quality }
type Point = { x: number; y: number }
type Piece = { group: T.Group; skin: T.Mesh; body: R.RigidBody }
export type BlindCutPayload = {
  plane: [number, number, number, number]
  pose: { position: [number, number, number]; rotation: [number, number, number, number] }
  cameraRotation: [number, number, number, number]
  view: { yaw: number; pitch: number; zoom: number }
  result: Result
  weights: number[]
  inputTimeMs: number
}
export type ReplayCutInput = {
  plane: [number, number, number, number]
  pose: { position: [number, number, number]; rotation: [number, number, number, number] }
  view?: { yaw: number; pitch: number; zoom: number } | null
}
type Events = {
  notice: (msg: Notice) => void
  sliced: (result: Result, replay: boolean) => void
  stats: (fps: number) => void
  dropped: () => void
  committed?: (active: boolean) => void
  blind?: boolean
  revealOnly?: boolean
  blindSliced?: (payload: BlindCutPayload) => void
  cutSettled?: () => void
  settled?: (
    pose: { position: [number, number, number]; rotation: [number, number, number, number] },
    totalCg: number,
  ) => void
  contextLost?: (lost: boolean) => void
}

export async function start(
  canvas: HTMLCanvasElement,
  trail: HTMLCanvasElement,
  aim: HTMLElement,
  scenario: Scenario,
  events: Events,
) {
  await ready
  const { kind, seed, difficulty, chapter } = scenario
  const curved = kind === 'banana'
  const multiLobe =
    curved ||
    kind === 'croissant' ||
    kind === 'donut' ||
    kind === 'coffee-mug' ||
    kind === 'sunflower' ||
    kind === 'plush-bear' ||
    kind === 'alarm-clock'
  const table = board()
  const support = supportModel()
  let tools: ReturnType<typeof observation>
  let world: R.World
  let resting: { position: T.Vector3; rotation: T.Quaternion } | undefined
  function freshWorld() {
    const world = new R.World({ x: 0, y: -98.1, z: 0 })
    world.timestep = 1 / 120
    tools = observation(world, table, support)
    return world
  }
  const fruit = kind === 'watermelon' ? watermelon(seed) : null
  const spec: Specimen | null = kind === 'watermelon' ? null : specimenParameters(kind, seed)
  const apple = spec?.id === 'apple' ? spec : null
  const carrot = spec?.id === 'carrot' ? spec : null
  const avocado = spec?.id === 'avocado' ? spec : null
  const banana = spec?.id === 'banana' ? spec : null
  const isExpansion = Boolean(spec && !apple && !carrot && !avocado && !banana)
  const appearance = spec ? await loadAppearance(spec) : null
  const sampleSolid = spec ? generate(spec) : null
  const specimen = sampleSolid ? prepare(sampleSolid).whole : null
  const [minMass, maxMass] = items[kind].massRangeG
  if (specimen && !(specimen.mass >= minMass && specimen.mass <= maxMass))
    throw new Error(kind + ' outside mass range')
  const worker = spec ? cutter(spec) : null
  const radii = fruit?.radii ?? new V().fromArray(item.radii)
  const bounds = new T.Box3()
  if (specimen) {
    const pt = new V()
    for (let i = 0; i < specimen.vertices.length; i += 3) {
      bounds.expandByPoint(pt.fromArray(specimen.vertices, i))
    }
  }
  const extent = specimen ? bounds.getSize(new V()) : new V(radii.x * 2, radii.y * 2, radii.z * 2)
  const halfExtent = extent.clone().multiplyScalar(0.5)
  const radius = apple
    ? apple.radius
    : carrot
      ? carrot.length * 0.5
      : avocado
        ? avocado.length * 0.5
        : banana
          ? banana.arcRadius + banana.radius
          : isExpansion
            ? Math.max(halfExtent.x, halfExtent.y, halfExtent.z)
            : radii.x
  const totalMass = specimen?.mass ?? fruit!.whole.mass
  const replayKey = spec ? 'bisect:' + spec.id + 'Cut' : 'bisect:melonCut'
  const identity = spec && specimen
    ? { ...spec, total: specimen.cg, massUnit: 'cg' }
    : fruit?.snapshot
  let generation = 0,
    busy = false,
    submitted = 0,
    inputTime = 0
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(24, 1, 0.05, 60)
  if (typeof WebGL2RenderingContext === 'undefined') {
    throw new Error('WebGL 2 is not supported in this browser')
  }
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  if (!renderer.capabilities.isWebGL2) {
    renderer.dispose()
    throw new Error('WebGL 2 context could not be initialized')
  }
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  let needsRender = true
  let textures = -1
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const contact = new T.Mesh(
    new T.PlaneGeometry(3.55, 2.35),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 v,board;
        void main(){
          v=uv;
          board=(modelMatrix*vec4(position,1.)).xz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `varying vec2 v,board;
        void main(){
          vec2 edge=smoothstep(vec2(2.06,1.05),vec2(2.26,1.2),abs(board));
          float r=length(v-.5);
          float shade=(.52*(1.-smoothstep(.06,.47,r))+.27*(1.-smoothstep(.03,.22,r)));
          gl_FragColor=vec4(.12,.034,.01,shade*(1.-max(edge.x,edge.y)));
        }`,
    }),
  )
  contact.rotation.x = -Math.PI / 2
  // The two largest pieces keep soft contact even without shadow maps.
  const contacts = [contact, contact.clone()]
  scene.add(...contacts)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let separatedAt = 0
  let cutQuiet = 0
  let pieceQuiet: number[] = []
  let pullback = 0
  let cutSettledEmitted = false
  let cutSettlePending = false
  let cutSettleTimer = 0
  let pendingBlind: BlindCutPayload | null = null
  const sun = new T.DirectionalLight(0xfff3d9, 1.65)
  sun.position.set(-3, 6, 2)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.1, far: 16 })
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.012
  sun.shadow.radius = 5
  sun.shadow.intensity = 0.62
  const rim = new T.DirectionalLight(0xfff9d0, 1.15)
  rim.position.set(1, 2, -4)
  scene.add(table, support, sun, rim, new T.HemisphereLight(0xfff6ed, 0xffc799, 1.95))
  const ctx = trail.getContext('2d')!
  let w = 0,
    h = 0,
    zoom = 1,
    yaw = 0,
    pitch = 0.32,
    ratio = 1,
    adaptive = createAdaptiveQuality('auto'),
    contextLost = false
  let mode: Mode = 'slice',
    rotateOnly = false,
    paused = false,
    done = false,
    stable = 0,
    space = false
  let pieces: Piece[] = []
  let lastCut: Pick<ReviewData, 'plane' | 'rotation' | 'weights'> | undefined
  function review(): ReviewData {
    if (!lastCut || !done) throw new Error('No completed cut')
    return {
      ...lastCut,
      fruit,
      spec,
      solid: sampleSolid,
      center: specimen ? new V().fromArray(specimen.center) : fruit!.whole.center,
      faces: pieces.map(({ group }) => (group.children[1] as T.Mesh).geometry),
    }
  }
  let action: 'orbit' | 'drag' | 'turn' | 'slice' | 'pinch' | 'ignore' | null = null
  const pointers = new Map<number, Point>()
  let path: Sample[] = [],
    touched = false,
    prev: Point = { x: 0, y: 0 },
    pinch = 0,
    timer = 0,
    holdTimer = 0
  let noteTimer = 0
  let trailPoints: readonly Sample[] | null = null
  function clearTrail() {
    if (!trailPoints) return
    ctx.clearRect(0, 0, w, h)
    trailPoints = null
  }
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  const ray = new T.Raycaster()
  const project = (p: Point) => {
    ray.setFromCamera(new T.Vector2((2 * p.x) / w - 1, 1 - (2 * p.y) / h), camera)
    return ray.ray
  }
  const hint = (msg: Notice) => {
    clearTimeout(noteTimer)
    events.notice(msg)
    noteTimer = window.setTimeout(() => {
      noteTimer = 0
      events.notice(space ? 'ready' : '')
    }, 1600)
  }
  const expansionCamera: Record<
    string,
    {
      distMul: number
      distMin: number
      pitch: number
      spawnYaw: number
      lookYFrac: number
      sliceImpulse: number
      sliceHop: number
      sliceTip: number
      sliceYaw: number
      postFriction?: number
      wideMul?: number
    }
  > = {
    'soccer-ball': { distMul: 10.6, distMin: 6.2, pitch: 0.36, spawnYaw: 0, lookYFrac: 0.86, sliceImpulse: 3.1, sliceHop: 1.6, sliceTip: 3.2, sliceYaw: 1.5 },
    'drink-bottle': { distMul: 9.2, distMin: 6.9, pitch: 0.34, spawnYaw: 0.0, lookYFrac: 0.84, sliceImpulse: 4.3, sliceHop: 1.9, sliceTip: 0.0, sliceYaw: 8.8, postFriction: 0.14, wideMul: 1.22 },
    'coffee-mug': { distMul: 8.6, distMin: 5.4, pitch: 0.56, spawnYaw: -0.22, lookYFrac: 0.76, sliceImpulse: 7.0, sliceHop: 5.4, sliceTip: 1.3, sliceYaw: 9.2, postFriction: 0.34, wideMul: 1.18 },
    'plush-bear': { distMul: 8.8, distMin: 6.0, pitch: 0.34, spawnYaw: 0.10, lookYFrac: 0.82, sliceImpulse: 7.4, sliceHop: 5.8, sliceTip: 1.0, sliceYaw: 9.4, postFriction: 0.34, wideMul: 1.18 },
    sunflower: { distMul: 5.8, distMin: 5.1, pitch: 0.56, spawnYaw: 0.14, lookYFrac: 0.62, sliceImpulse: 4.6, sliceHop: 2.6, sliceTip: 3.6, sliceYaw: 3.0, postFriction: 0.30 },
    donut: { distMul: 8.4, distMin: 5.2, pitch: 0.66, spawnYaw: 0, lookYFrac: 0.60, sliceImpulse: 7.6, sliceHop: 6.4, sliceTip: 4.8, sliceYaw: 7.8, postFriction: 0.28, wideMul: 1.18 },
    'cake-slice': { distMul: 7.8, distMin: 5.2, pitch: 0.44, spawnYaw: -0.34, lookYFrac: 0.72, sliceImpulse: 4.4, sliceHop: 1.4, sliceTip: 0.0, sliceYaw: 8.6, postFriction: 0.12, wideMul: 1.18 },
    burger: { distMul: 7.6, distMin: 4.9, pitch: 0.36, spawnYaw: 0.12, lookYFrac: 0.76, sliceImpulse: 8.2, sliceHop: 6.6, sliceTip: 1.2, sliceYaw: 9.4, postFriction: 0.28, wideMul: 1.20 },
    croissant: { distMul: 6.8, distMin: 4.9, pitch: 0.62, spawnYaw: 0.12, lookYFrac: 0.56, sliceImpulse: 4.4, sliceHop: 3.2, sliceTip: 3.0, sliceYaw: 4.8, postFriction: 0.34 },
    'daruma-tumbler': { distMul: 8.5, distMin: 5.1, pitch: 0.34, spawnYaw: -0.1, lookYFrac: 0.82, sliceImpulse: 3.4, sliceHop: 1.05, sliceTip: 3.4, sliceYaw: 1.65 },
    'mystery-gift': { distMul: 9.4, distMin: 6.0, pitch: 0.44, spawnYaw: 0.5, lookYFrac: 0.78, sliceImpulse: 8.4, sliceHop: 6.8, sliceTip: 1.2, sliceYaw: 9.8, postFriction: 0.26, wideMul: 1.22 },
    'toothpaste-tube': { distMul: 6.8, distMin: 5.6, pitch: 0.54, spawnYaw: -0.1, lookYFrac: 0.66, sliceImpulse: 5.0, sliceHop: 4.8, sliceTip: 2.0, sliceYaw: 9.2, postFriction: 0.32 },
    'rubber-duck': { distMul: 7.6, distMin: 5.2, pitch: 0.36, spawnYaw: -0.26, lookYFrac: 0.74, sliceImpulse: 5.4, sliceHop: 4.4, sliceTip: 0.5, sliceYaw: 9.4, postFriction: 0.28 },
    'bowling-pin': { distMul: 9.8, distMin: 7.5, pitch: 0.34, spawnYaw: 0, lookYFrac: 0.82, sliceImpulse: 2.0, sliceHop: 0.62, sliceTip: 2.7, sliceYaw: 1.25, wideMul: 1.26 },
    'alarm-clock': { distMul: 9.0, distMin: 6.2, pitch: 0.28, spawnYaw: 0.0, lookYFrac: 0.82, sliceImpulse: 8.6, sliceHop: 5.0, sliceTip: 0.0, sliceYaw: 9.6, postFriction: 0.14, wideMul: 1.24 },
  }
  const expCam = isExpansion ? expansionCamera[kind] : undefined
  const viewLook = new V()
  function view(pull = pullback) {
    needsRender = true
    // Give swipes more vertical room in landscape without shrinking touch targets as much in portrait.
    const distanceScale = 1.05 + 0.15 * T.MathUtils.smoothstep(camera.aspect, 0.7, 1.55)
    const base =
      (apple
        ? Math.max(3.65, apple.height * 9.8)
        : carrot
          ? Math.max(8.0, carrot.length * 3.85)
          : avocado
            ? Math.max(5.2, avocado.length * 4.55)
            : banana
              ? 8.1
              : expCam
                ? Math.max(expCam.distMin, radius * expCam.distMul)
                : isExpansion
                  ? Math.max(4.8, radius * 9.2)
                  : 9.2) * distanceScale / zoom
    // Leave room for both halves as they roll apart on narrow screens.
    const wide = apple
      ? Math.max(base * 1.12, 7.4 / Math.max(1, camera.aspect))
      : carrot
        ? Math.max(base * 1.12, 9.0 / Math.max(1, camera.aspect))
        : avocado
          ? Math.max(base * 1.14, 7.6 / Math.max(1, camera.aspect))
          : isExpansion
            ? Math.max(base * (expCam?.wideMul ?? 1.15), 7.8 / Math.max(1, camera.aspect))
            : base * 1.13
    const dist = T.MathUtils.lerp(base, wide, pull)
    camera.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(dist)
    // Keep camera look target strictly anchored to the fixed center of the cutting board
    // so pulling back zooms cleanly without shifting or jittering the board.
    viewLook.set(
      0,
      apple
        ? apple.height * 0.76
        : carrot
          ? carrot.radius * 0.74
          : avocado
            ? avocado.radius * 0.82
            : curved
              ? 0.12
              : expCam
                ? clamp(halfExtent.y * expCam.lookYFrac, 0.16, 0.72)
                : isExpansion
                  ? clamp(halfExtent.y * 0.75, 0.22, 0.65)
                  : 0.55,
      0,
    )
    camera.position.add(viewLook)
    camera.lookAt(viewLook)
    camera.updateMatrixWorld()
    if (!pull) {
      const drift = adaptive.reducedFx || reduced.matches ? 0 : Math.sin(yaw) * 1.5
      document.documentElement.style.setProperty('--coast', drift + '%')
    }
  }
  function resize() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    camera.aspect = w / h
    camera.fov = (2 * Math.atan(Math.max(0.213, 0.186 / camera.aspect)) * 180) / Math.PI
    camera.updateProjectionMatrix()
    ratio = effectivePixelRatio(adaptive, w, h, window.devicePixelRatio)
    sun.castShadow = adaptive.shadows
    renderer.setDrawingBufferSize(w, h, ratio)
    if (trail.width !== w) trail.width = w
    if (trail.height !== h) trail.height = h
    view()
  }
  function setQuality(q: Quality) {
    adaptive = setQualityMode(adaptive, q)
    requestResize = false
    renderer.shadowMap.needsUpdate = true
    sun.castShadow = adaptive.shadows
    resize()
  }
  function create(
    at: T.Vector3,
    rot: T.Quaternion,
    measured: ReturnType<typeof watermelon>['whole'],
    plane?: T.Plane,
    collider = R.ColliderDesc.convexHull(hull(radii, plane)),
  ) {
    if (!collider) throw new Error('Invalid convex segment')
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(at.x, at.y, at.z)
        .setRotation(rot)
        .setLinearDamping(plane ? 3.3 : 4)
        .setAngularDamping(plane ? 5 : 7)
        .setCcdEnabled(true),
    )
    collider.setFriction(item.friction).setRestitution(item.restitution)
    collider.setMassProperties(
      measured.mass / 1000,
      measured.center,
      new V().fromArray(measured.principal).multiplyScalar(0.001),
      new T.Quaternion().fromArray(measured.frame),
    )
    world.createCollider(collider, body)
    const model = melon(fruit!, plane)
    model.group.position.copy(at)
    model.group.quaternion.copy(rot)
    scene.add(model.group)
    pieces.push({ ...model, body })
    return body
  }
  function createPart(part: Part, at: T.Vector3, rot: T.Quaternion, cut: boolean, stem = true) {
    const colliders = part.hulls
      .map((points) => R.ColliderDesc.convexHull(points))
      .filter((c) => c !== null)
    if (!colliders.length) throw new Error('Degenerate collision hull')
    const model = appearance!.model(part, stem)
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(at.x, at.y, at.z)
        .setRotation(rot)
        .setLinearDamping(cut ? 3.3 : avocado ? 3.2 : 4)
        .setAngularDamping(cut ? 5 : avocado ? 2.6 : 7)
        .setCcdEnabled(true),
    )
    pieces.push({ ...model, body })
    // A compound body has one integrated mass tensor. Its other colliders
    // describe contact geometry only and must not add mass.
    colliders.forEach((collider, i) => {
      collider
        .setFriction(cut && expCam?.postFriction !== undefined ? expCam.postFriction : items[kind].friction)
        .setRestitution(items[kind].restitution)
      if (i === 0)
        collider.setMassProperties(
          part.mass / 1000,
          new V().fromArray(part.center),
          new V().fromArray(part.principal).multiplyScalar(0.001),
          new T.Quaternion().fromArray(part.frame),
        )
      else collider.setDensity(0)
      world.createCollider(collider, body)
    })
    model.group.position.copy(at)
    model.group.quaternion.copy(rot)
    scene.add(model.group)
    return body
  }
  let effect: ReturnType<typeof strike> | null = null
  function playCut(result: Result, slash?: SlashPath, emitSliced = true) {
    clearTrail()
    canvas.dataset.ready = 'false'
    separatedAt = performance.now()
    if (slash) {
      effect = strike(ctx, slash, kind, adaptive.reducedFx)
      trail.dataset.sweep = String(slash.angle)
      effect(separatedAt)
    }
    if (emitSliced) events.sliced(result, !slash)
  }
  async function cutSolid(
    plane: T.Plane,
    normal: T.Vector3,
    pos: T.Vector3,
    rot: T.Quaternion,
    slash?: SlashPath,
    silent = false,
  ) {
    if (!specimen || !worker) return false
    const token = ++generation
    const original = pieces[0]
    busy = true
    setSpace(false)
    try {
      const parts = await worker.cut(plane)
      if (generation !== token) return false
      if (!parts.length) {
        events.committed?.(false)
        hint('miss')
        return false
      }
      const result = score(parts[0].cg, parts[1].cg, specimen.cg, difficulty, parts.length, chapter)
      if (events.blind && !silent) {
        pendingBlind = {
          plane: [plane.normal.x, plane.normal.y, plane.normal.z, plane.constant],
          pose: {
            position: pos.toArray() as [number, number, number],
            rotation: rot.toArray() as [number, number, number, number],
          },
          cameraRotation: camera.quaternion.toArray() as [number, number, number, number],
          view: { yaw, pitch, zoom },
          result,
          weights: parts.map((p) => p.cg),
          inputTimeMs: inputTime,
        }
      }
      const sideMass = parts.reduce((n, p) => n + (p.side > 0 ? p.mass : 0), 0)
      // A nearly horizontal cut needs lateral motion to clear the lower half.
      // Weight both impulses by the opposite side's mass to conserve momentum.
      const slide =
        apple || carrot || avocado || isExpansion
          ? T.MathUtils.smoothstep(Math.abs(normal.y), 0.65, 0.95)
          : 0
      const impulse = normal
        .clone()
        .multiplyScalar(
          apple
            ? 2.3
            : carrot
              ? 3.35
              : avocado
                ? 2.8
                : expCam
                  ? expCam.sliceImpulse
                  : isExpansion
                    ? 3.15
                    : 3,
        )
      if (slide) {
        const tangent = new V(normal.z, 0, -normal.x)
        if (tangent.lengthSq() < 1e-8) tangent.set(1, 0, 0)
        impulse.addScaledVector(tangent.normalize(), (apple ? 13 : avocado ? 9.5 : 8.5) * slide)
        impulse.y += (apple ? 9 : avocado ? 6.5 : 6) * slide * Math.sign(normal.y)
      }
      const socket = apple
        ? new V(0, apple.height * 0.61, 0)
        : carrot
          ? carrotCrown(carrot)
          : avocado
            ? avocadoStem(avocado)
            : null
      const stemPart =
        socket &&
        parts.find((part) => {
          const point = new V()
          for (let i = 0; i < part.vertices.length; i += 3)
            if (point.fromArray(part.vertices, i).distanceToSquared(socket) < 1e-14) return true
          return false
        })
      for (const part of parts) {
        const direction = normal.clone().multiplyScalar(part.side)
        const at = pos.clone().addScaledVector(direction, 0.012)
        const body = createPart(part, at, rot, true, part === stemPart)
        if (silent) {
          body.sleep()
          continue
        }
        const weight = part.side > 0 ? 1 - sideMass / specimen.mass : -sideMass / specimen.mass
        const velocity = impulse.clone().multiplyScalar(weight)
        if (carrot) {
          velocity.y += Math.min(1.15, 0.7 + 0.6 * Math.abs(weight))
          if (velocity.length() > 4.4) velocity.setLength(4.4)
        } else if (avocado) {
          velocity.y += Math.min(0.85, 0.45 + 0.45 * Math.abs(weight))
          if (velocity.length() > 4) velocity.setLength(4)
        } else if (expCam) {
          velocity.y += Math.min(expCam.sliceHop + 0.6, expCam.sliceHop * (0.76 + 0.45 * Math.abs(weight)))
          if (velocity.length() > 10.5) velocity.setLength(10.5)
        } else if (isExpansion) {
          velocity.y += Math.min(1.05, 0.62 + 0.45 * Math.abs(weight))
          if (velocity.length() > 4.5) velocity.setLength(4.5)
        }
        body.setLinvel(velocity, true)
        const massBoost = carrot
          ? Math.min(2.1, Math.sqrt(specimen.mass / Math.max(part.mass, specimen.mass * 0.1)))
          : 1
        const tip =
          (apple
            ? 3.4
            : carrot
              ? 3.2 * massBoost
              : avocado
                ? 2.9
                : expCam
                  ? expCam.sliceTip
                  : isExpansion
                    ? 3.25
                    : 1.2) * part.side
        // Slightly open carrot, avocado, and expansion item cut faces toward the viewer.
        const yawSpin = carrot
          ? 3.0 * massBoost * part.side * Math.sign(normal.x || 1)
          : avocado
            ? 1.65 * part.side * Math.sign(normal.x || 1)
            : expCam
              ? expCam.sliceYaw * part.side * Math.sign(normal.x || 1)
              : isExpansion
                ? 1.55 * part.side * Math.sign(normal.x || 1)
                : 0.25 * part.side
        body.setAngvel({ x: normal.z * tip, y: yawSpin, z: -normal.x * tip }, true)
      }
      pieces.shift()
      removePiece(original)
      done = true
      if (import.meta.env.DEV && slash && !silent) remember(plane, pos, rot)
      lastCut = {
        plane,
        rotation: camera.quaternion.clone().invert().multiply(rot),
        weights: parts.map((p) => p.cg),
      }
      if (!silent) playCut(result, slash, true)
      return true
    } catch (error) {
      if (generation !== token) return false
      for (const extra of pieces.splice(1)) removePiece(extra)
      const snapshot = {
        seed,
        spec,
        plane: [...plane.normal.toArray(), plane.constant],
        position: pos.toArray(),
        rotation: rot.toArray(),
      }
      console.error('Slice failed', snapshot, error)
      try {
        sessionStorage.setItem('bisect:failedCut', JSON.stringify(snapshot))
      } catch {
        /* Storage unavailable */
      }
      events.committed?.(false)
      hint('error')
      return false
    } finally {
      if (token === generation) busy = false
    }
  }
  const preview = new T.Scene()
  const lens = new T.OrthographicCamera(-1.63, 1.63, 1.25, -1.25, 0.1, 15)
  lens.position.z = 6
  const light = new T.DirectionalLight(0xfff3d9, 2)
  light.position.set(-2, 5, 3)
  preview.add(light, new T.HemisphereLight(0xffffed, 0xfac482, 1.45))
  // Copy the two cut faces directly to the trays without a synchronous PNG round trip.
  function portraits(trays: HTMLCanvasElement[]) {
    if (pieces.length < 2) return
    const side = Math.min(360, Math.floor(w * ratio), Math.floor(h * ratio))
    const height = Math.round((side * 2.5) / 3.26)
    renderer.setViewport(0, 0, side / ratio, height / ratio)
    const models = pieces.slice(0, 2).map(({ group }, index) => {
      const model = group.clone()
      const normal = new V().fromBufferAttribute(
        (group.children[1] as T.Mesh).geometry.attributes.normal,
        0,
      )
      model.quaternion.setFromUnitVectors(
        normal.normalize(),
        new V(index ? -0.15 : 0.15, 0.68, 0.72).normalize(),
      )
      model.position.set(0, 0, 0)
      const box = new T.Box3().setFromObject(model, true)
      const extent = box.getSize(new V())
      model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, 0)
      return { model, fit: Math.min(3.08 / extent.x, 2.39 / extent.y) }
    })
    // One orthographic scale for both plates, including tiny slivers.
    lens.zoom = Math.min(...models.map(({ fit }) => fit))
    lens.updateProjectionMatrix()
    models.forEach(({ model }, index) => {
      const tray = trays[index]
      tray.width = side
      tray.height = height
      const context = tray.getContext('2d')!
      model.position.y -= 1.21 / lens.zoom
      preview.add(model)
      renderer.render(preview, lens)
      context.drawImage(canvas, 0, canvas.height - height, side, height, 0, 0, side, height)
      preview.remove(model)
    })
    renderer.setViewport(0, 0, w, h)
    renderer.render(scene, camera)
  }
  function clear() {
    for (const part of pieces) removePiece(part)
    pieces = []
  }
  function removePiece({ group, body }: Piece) {
    scene.remove(group)
    disposeGeometry(group)
    world.removeRigidBody(body)
  }
  function resetView(top = false) {
    zoom = 1
    yaw = 0
    pitch = top
      ? Math.PI / 2 - 0.0001
      : curved
        ? 1.04
        : carrot
          ? 0.52
          : avocado
            ? 0.44
            : expCam
              ? expCam.pitch
              : isExpansion
                ? 0.42
                : 0.32
    view()
  }
  function syncContacts() {
    for (const [index, shadow] of contacts.entries()) {
      const piece = pieces[index]
      if (!piece) {
        shadow.visible = false
        continue
      }
      const center = piece.body.worldCom()
      const size = Math.cbrt((piece.body.mass() * 1000) / totalMass)
      const scale =
        size *
        (apple
          ? radius * clamp(1.8 - center.y / radius, 0.4, 1)
          : carrot
            ? 0.64 * clamp(1.4 - center.y / carrot.radius, 0.45, 1)
            : avocado
              ? 0.46 * clamp(1.5 - center.y / avocado.radius, 0.45, 1)
              : isExpansion
                ? Math.max(0.32, Math.min(0.88, Math.max(halfExtent.x, halfExtent.z) * 1.15)) *
                  clamp(1.6 - center.y / Math.max(0.25, halfExtent.y), 0.45, 1)
                : clamp(1.94 - center.y, 0.45, 1))
      shadow.visible = !tools.blocked && center.y > 0 && Math.abs(center.x) < 2.4 && Math.abs(center.z) < 1.4
      shadow.position.set(center.x, 0.003, center.z)
      shadow.scale.set(scale, scale * (carrot ? 0.5 : avocado ? 0.72 : curved ? 0.56 : 1), 1)
    }
  }
  function stepSettleCheck() {
    const body = pieces[0].body
    const p = body.translation()
    const com = body.worldCom()
    const supported =
      !tools.blocked &&
      (isExpansion
        ? com.y < radius * 1.38 && com.y > 0.03
        : p.y < (apple ? radius * 1.3 : avocado ? avocado.length * 0.62 : radius + 0.04) &&
          p.y >
            (apple
              ? apple.height * 0.68
              : carrot
                ? 0.06
                : avocado
                  ? 0.14
                  : curved
                    ? 0.08
                    : Math.min(radii.y, radii.z) - 0.04)) &&
      body.isDynamic()
    const lv = body.linvel()
    const av = body.angvel()
    const speed = Math.hypot(lv.x, lv.y, lv.z)
    const spin = Math.hypot(av.x, av.y, av.z)
    // Damp low-speed rocking between adjacent hull facets after moving
    // the melon. Leave the initial drop and all tool motion unaltered.
    if (fruit && resting) {
      const rocking = supported && speed < 0.8 && spin < 0.85
      body.setAngularDamping(rocking ? 32 : 7)
      body.setLinearDamping(rocking ? 22 : 4)
    }
    stable = supported && speed < 0.11 && spin < 0.12 ? stable + world.timestep : 0
    // Contact manifolds on a smooth hull may alternate between
    // neighbouring facets. Ignore sub-millimetre resting jitter.
    if (!supported || speed > 0.6 || spin > 0.67 || origin.distanceTo(p) > 0.018) {
      origin.copy(p)
      quiet = 0
    } else quiet += world.timestep
    if ((stable >= 0.2 || quiet >= 0.38) && !body.isSleeping()) body.sleep()
  }
  function reset(preSettle = true) {
    resting = undefined
    lastCut = undefined
    effect = null
    separatedAt = 0
    cutQuiet = 0
    pieceQuiet = []
    pullback = 0
    cutSettledEmitted = false
    cutSettlePending = false
    clearTimeout(cutSettleTimer)
    cutSettleTimer = 0
    pendingBlind = null
    delete trail.dataset.sweep
    ctx.clearRect(0, 0, w, h)
    generation++
    if (busy) worker?.stop()
    busy = false
    submitted = 0
    inputTime = 0
    cancel()
    clear()
    // Recreate contact caches and collider ordering before replay.
    world?.free()
    world = freshWorld()
    quiet = 0
    acc = 0
    origin.set(0, 0, 0)
    stable = 0
    canvas.dataset.ready = 'false'
    done = false
    resetView()
    if (specimen) {
      const spawnRot = expCam?.spawnYaw
        ? new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), expCam.spawnYaw)
        : new T.Quaternion()
      createPart(
        specimen,
        new V(
          0,
          apple
            ? apple.height + 0.045
            : carrot
              ? carrot.radius + 0.09
              : avocado
                ? avocado.radius + 0.08
                : banana
                  ? banana.radius + 0.1
                  : -bounds.min.y + 0.04,
          0,
        ),
        spawnRot,
        false,
      )
    } else create(new V(0, radii.y + 0.07, 0), new T.Quaternion(), fruit!.whole)
    if (preSettle) {
      // Pre-settle synchronously before the first frame so items start rock-still on the board.
      const body = pieces[0].body
      // For spherical balls with eccentric valves, keep high pre-settle damping so they settle in place without rolling away.
      if (kind === 'soccer-ball') {
        body.setLinearDamping(14)
        body.setAngularDamping(18)
      }
      for (let step = 0; step < 720 && !body.isSleeping(); step++) {
        world.step()
        stepSettleCheck()
      }
      if (kind === 'soccer-ball') {
        body.setLinearDamping(4)
        body.setAngularDamping(7)
      }
      if (!body.isSleeping()) {
        body.setLinvel({ x: 0, y: 0, z: 0 }, false)
        body.setAngvel({ x: 0, y: 0, z: 0 }, false)
        body.sleep()
      }
      // Recenter expansion items horizontally on the board after natural equilibrium settle.
      if (isExpansion) {
        const cur = body.translation()
        body.setTranslation({ x: 0, y: cur.y, z: 0 }, false)
        body.setLinvel({ x: 0, y: 0, z: 0 }, false)
        body.setAngvel({ x: 0, y: 0, z: 0 }, false)
        body.sleep()
      }
      stable = 0.2
      const group = pieces[0].group
      group.position.copy(body.translation())
      group.quaternion.copy(body.rotation())
      group.updateMatrixWorld(true)
      resting = { position: group.position.clone(), rotation: group.quaternion.clone() }
      canvas.dataset.ready = 'true'
      if (import.meta.env.DEV) {
        canvas.dataset.pose = JSON.stringify({
          position: group.position.toArray(),
          rotation: group.quaternion.toArray(),
          board: table.quaternion.toArray(),
          support: support.visible ? support.position.toArray() : null,
        })
      }
      syncContacts()
      needsRender = renderer.shadowMap.needsUpdate = true
      const totalCg = specimen ? specimen.cg : Math.round(fruit!.whole.mass * 100)
      events.settled?.(
        {
          position: resting.position.toArray() as [number, number, number],
          rotation: resting.rotation.toArray() as [number, number, number, number],
        },
        totalCg,
      )
    }
    events.notice('')
  }
  const touchPos = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY })
  function diameter() {
    const position = pieces[0].group.position
    const p = position.clone().project(camera)
    const edge = new V(radius, 0, 0).applyQuaternion(camera.quaternion).add(position).project(camera)
    return Math.abs(edge.x - p.x) * w
  }
  const sphere = new T.Sphere(new V(), 1)
  const toUnit = new T.Matrix4()
  function hit(p: Point) {
    if (specimen) {
      project(p)
      return ray.intersectObject(pieces[0].skin, false).length > 0
    }
    toUnit
      .makeScale(1 / radii.x, 1 / radii.y, 1 / radii.z)
      .multiply(pieces[0].group.matrixWorld.clone().invert())
    return project(p).applyMatrix4(toUnit).intersectsSphere(sphere)
  }
  function hitPath(start = 1) {
    const stride = Math.max(3, diameter() / 35)
    for (let i = start; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / stride)
      if (n <= 0) continue
      // Check segment midpoint first so typical fruit crossings hit in 1 raycast.
      if (hit({ x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 })) return true
      for (let j = 0; j <= n; j++) {
        if (j * 2 === n) continue
        if (hit({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n })) return true
      }
    }
    return false
  }
  function cutMelon(plane: T.Plane, slash?: SlashPath, silent = false) {
    const cut = fruit!.split(plane, chapter)
    const opposite = plane.clone().negate()
    const first = cut && R.ColliderDesc.convexHull(hull(radii, plane))
    const second = cut && R.ColliderDesc.convexHull(hull(radii, opposite))
    if (!cut || !first || !second) {
      events.committed?.(false)
      hint('miss')
      return false
    }
    const frame = pieces[0].group
    const pos = frame.position.clone(),
      rot = frame.quaternion.clone()
    if (events.blind && !silent) {
      pendingBlind = {
        plane: [plane.normal.x, plane.normal.y, plane.normal.z, plane.constant],
        pose: {
          position: pos.toArray() as [number, number, number],
          rotation: rot.toArray() as [number, number, number, number],
        },
        cameraRotation: camera.quaternion.toArray() as [number, number, number, number],
        view: { yaw, pitch, zoom },
        result: cut.result,
        weights: [cut.result.a, cut.result.b],
        inputTimeMs: inputTime,
      }
    }
    const normal = plane.normal.clone().applyQuaternion(rot)
    done = true
    clear()
    for (const side of [1, -1]) {
      const direction = normal.clone().multiplyScalar(side)
      const face = side === 1 ? plane : opposite
      const body = create(
        pos.clone().addScaledVector(direction, 0.015),
        rot,
        side === 1 ? cut.plus : cut.minus,
        face,
        side === 1 ? first : second,
      )
      if (silent) {
        body.sleep()
        continue
      }
      const velocity = direction.multiplyScalar(2.4)
      velocity.y = Math.max(0.35, velocity.y + 1.4)
      body.setLinvel(velocity, true)
      body.setAngvel({ x: normal.z * side * 2.1, y: 0.3 * side, z: -normal.x * side * 2.1 }, true)
    }
    if (import.meta.env.DEV && slash && !silent) remember(plane, pos, rot)
    lastCut = {
      plane,
      rotation: camera.quaternion.clone().invert().multiply(rot),
      weights: [cut.result.a, cut.result.b],
    }
    if (!silent) playCut(cut.result, slash, true)
    return true
  }
  async function prepareSubmission(input: ReplayCutInput) {
    reset(false)
    if (input.view) {
      yaw = input.view.yaw
      pitch = input.view.pitch
      zoom = input.view.zoom
      view()
    }
    const original = pieces[0]
    const pos = new V().fromArray(input.pose.position)
    const rot = new T.Quaternion().fromArray(input.pose.rotation).normalize()
    original.body.setTranslation(pos, false)
    original.body.setRotation(rot, false)
    original.body.sleep()
    original.group.position.copy(pos)
    original.group.quaternion.copy(rot)
    original.group.updateMatrixWorld(true)
    const [nx, ny, nz, constant] = input.plane
    const localNormal = new V(nx, ny, nz).normalize()
    const plane = new T.Plane(localNormal, constant)
    const worldNormal = localNormal.clone().applyQuaternion(rot).normalize()
    if (specimen) return cutSolid(plane, worldNormal, pos, rot, undefined, true)
    return cutMelon(plane, undefined, true)
  }
  function remember(plane: T.Plane, pos: T.Vector3, rot: T.Quaternion) {
    const snapshot = JSON.stringify({
      fruit: identity,
      plane: [...plane.normal.toArray(), plane.constant],
      position: pos.toArray(),
      rotation: rot.toArray(),
    })
    canvas.dataset.cut = snapshot
    try {
      sessionStorage.setItem(replayKey, snapshot)
    } catch {
      // In-memory replay remains available.
    }
  }
  function replay() {
    if (tools.blocked || space || action || stable < 0.2) return
    let snapshot
    try {
      snapshot = JSON.parse(canvas.dataset.cut ?? sessionStorage.getItem(replayKey) ?? 'null')
    } catch {
      return
    }
    if (JSON.stringify(snapshot?.fruit) !== JSON.stringify(identity)) return
    const p = snapshot.plane
    if (!Array.isArray(p) || p.length !== 4 || !p.every(Number.isFinite)) return
    const normal = new V().fromArray(p)
    if (Math.abs(normal.length() - 1) > 1e-6) return
    inputTime = 0
    submitted = performance.now()
    const plane = new T.Plane(normal, p[3])
    const frame = pieces[0].group
    if (specimen)
      void cutSolid(
        plane,
        normal.clone().applyQuaternion(frame.quaternion),
        frame.position.clone(),
        frame.quaternion.clone(),
      )
    else cutMelon(plane)
  }
  function finish(trigger: 'release' | 'idle' | 'exit' = 'release') {
    clearTimeout(timer)
    const samples = path
    if (action === 'slice') action = null
    if (tools.blocked || busy || done || paused || samples.length < 2) {
      path = []
      touched = false
      return
    }
    const d = diameter()
    const line = stroke(samples, d)
    const decision =
      typeof line === 'string'
        ? line
        : stable < 0.2
          ? 'wait'
          : !(touched || hitPath())
            ? 'miss'
            : 'candidate'
    path = []
    touched = false
    if (import.meta.env.DEV) {
      const first = samples[0],
        last = samples.at(-1)!
      const span = Math.hypot(last.x - first.x, last.y - first.y)
      const duration = last.t - first.t
      canvas.dataset.stroke = JSON.stringify({
        trigger,
        span,
        diameter: d,
        duration,
        diametersPerSecond: duration > 0 ? ((span / d) * 1000) / duration : null,
        deviation:
          Math.max(
            ...samples.map((p) =>
              Math.abs((p.y - first.y) * (last.x - first.x) - (p.x - first.x) * (last.y - first.y)),
            ),
          ) / (span * span || 1),
        decision,
      })
    }
    if (decision !== 'candidate') return hint(decision)
    if (typeof line === 'string') return
    const a = project(line[0]).direction.clone()
    const b = project(line[1]).direction
    const normal = a.cross(b).normalize()
    if (normal.dot(new V(1, 0, 0).applyQuaternion(camera.quaternion)) > 0) normal.negate()
    const frame = pieces[0].group
    const plane = new T.Plane()
      .setFromNormalAndCoplanarPoint(normal, camera.position)
      .applyMatrix4(frame.matrixWorld.clone().invert())
    const projected = frame.position.clone().project(camera)
    const slash = slashPath(
      line,
      samples,
      { x: ((projected.x + 1) * w) / 2, y: ((1 - projected.y) * h) / 2 },
      d,
    )
    submitted = performance.now()
    inputTime = samples.at(-1)!.t
    events.committed?.(true)
    if (specimen) void cutSolid(plane, normal, frame.position.clone(), frame.quaternion.clone(), slash)
    else cutMelon(plane, slash)
    if (done) setSpace(false)
  }
  let cursor: Point | null = null
  function updateAim() {
    const visible = space && !!cursor
    aim.hidden = !visible
    canvas.classList.toggle('aiming', visible)
    if (visible && cursor) aim.style.transform = `translate3d(${cursor.x}px,${cursor.y}px,0)`
  }
  function setSpace(pressed: boolean) {
    space = pressed
    updateAim()
  }
  function sample(p: Point, t: number) {
    const last = path.at(-1)
    if (last && p.x === last.x && p.y === last.y) return
    // Ignore tiny positioning movements before the committed stroke.
    if (last && t - last.t > 90 && path.length > 1) {
      const tolerance = Math.min(10, diameter() * 0.02)
      if (path.every((s) => Math.hypot(s.x - last.x, s.y - last.y) <= tolerance)) {
        path = [{ ...last, t: t - 16 }]
        touched = hit(last)
      }
    }
    path.push({ ...p, t })
    clearTimeout(timer)
    if (!last) {
      touched = hit(p)
      return
    }
    trailPoints = path
    // Allow a brief pause when starting a stroke without delaying a complete one.
    const span = Math.hypot(p.x - path[0].x, p.y - path[0].y)
    const d = diameter()
    const inside = hit(p)
    if (inside) touched = true
    else if (!touched && hitPath(path.length - 1)) touched = true
    // Trigger immediately once a valid stroke has crossed and exited the fruit.
    if (
      !multiLobe &&
      stable >= 0.2 &&
      touched &&
      !inside &&
      span >= minStrokeSpan * d &&
      typeof stroke(path, d) !== 'string'
    ) {
      finish('exit')
      return
    }
    timer = window.setTimeout(() => finish('idle'), span < minStrokeSpan * d ? 220 : 105)
  }
  // Pointer events can outpace physics. Keep the full target pose between steps.
  const heldPosition = new V()
  const heldRotation = new T.Quaternion()
  function release() {
    if ((action === 'drag' || action === 'turn') && pieces.length) {
      const body = pieces[0].body
      body.setTranslation(heldPosition, true)
      body.setRotation(heldRotation, true)
      body.setBodyType(R.RigidBodyType.Dynamic, true)
      body.setLinvel({ x: 0, y: 0, z: 0 }, true)
      body.setAngvel({ x: 0, y: 0, z: 0 }, true)
      stable = 0
    }
  }
  function cancel() {
    clearTrail()
    release()
    pointers.clear()
    clearTimeout(timer)
    clearTimeout(holdTimer)
    setSpace(false)
    path = []
    touched = false
    events.notice('')
    action = null
  }
  function grab(turn: boolean) {
    action = turn ? 'turn' : 'drag'
    const body = pieces[0].body
    body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
    heldRotation.copy(body.rotation())
    heldPosition.copy(body.translation())
    heldPosition.y += support.visible ? 0.34 : 0.13
    body.setTranslation(heldPosition, true)
    stable = 0
  }
  function key(e: KeyboardEvent) {
    if (events.revealOnly || busy || paused || done || e.repeat) return
    if ((e.code === 'Space' || e.code === 'KeyL') &&
        (tools.blocked || canvas.parentElement?.querySelector('.tool-panel'))) {
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) e.preventDefault()
      return
    }
    if (import.meta.env.DEV && !events.blind && e.code === 'KeyL') replay()
    if (e.code === 'Escape') cancel()
    if (e.code === 'KeyR' && !space && !action) resetView()
    if (e.code === 'KeyT' && !space && !action) resetView(true)
    if (e.code === 'Space') {
      e.preventDefault()
      if (action) return
      path = []
      touched = false
      clearTimeout(noteTimer)
      noteTimer = 0
      setSpace(true)
      events.notice('ready')
    }
  }
  function down(e: PointerEvent) {
    if (events.revealOnly || busy || done || paused) return
    const p = touchPos(e)
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, p)
    if (pointers.size > 1) {
      clearTrail()
      clearTimeout(timer)
      clearTimeout(holdTimer)
      path = []
      touched = false
      setSpace(false)
      if (action === 'drag' || action === 'turn') return
      const [a, b] = [...pointers.values()]
      prev = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      pinch = Math.hypot(a.x - b.x, a.y - b.y)
      action = 'pinch'
      return
    }
    prev = p
    const onFruit = hit(p)
    if (tools.blocked && !support.visible) action = 'orbit'
    else if (e.button === 2 && onFruit && !space) grab(true)
    else if (tools.active && onFruit) grab(false)
    else if (mode === 'observe' && !space) action = 'orbit'
    else if (mode === 'place' && !space) onFruit ? grab(rotateOnly) : (action = 'orbit')
    else if (onFruit && e.pointerType === 'mouse' && !space) grab(false)
    else if (e.pointerType === 'mouse' && !space) action = 'orbit'
    else {
      action = 'slice'
      sample(p, e.timeStamp)
      if (onFruit)
        holdTimer = window.setTimeout(() => {
          if (action === 'slice' && path.length === 1) {
            path = []
            touched = false
            grab(false)
          }
        }, 340)
    }
  }
  function orbit(dx: number, dy: number) {
    yaw -= dx * 0.009
    pitch = clamp(pitch + dy * 0.007, 0.055, Math.PI / 2 - 0.0001)
    view()
  }
  function move(e: PointerEvent) {
    if (events.revealOnly || busy || done || paused) return
    const p = touchPos(e),
      old = pointers.get(e.pointerId)
    if (e.pointerType === 'mouse') {
      if (space && !path.length && cursor) sample(cursor, e.timeStamp - 16)
      cursor = p
      if (space) updateAim()
    }
    if (old) pointers.set(e.pointerId, p)
    if (
      action === 'slice' &&
      holdTimer &&
      path.length === 1 &&
      Math.hypot(p.x - path[0].x, p.y - path[0].y) < 5
    )
      return
    if (space || action === 'slice') {
      if (space || old) sample(p, e.timeStamp)
      return
    }
    if (!old) return
    const dx = p.x - old.x,
      dy = p.y - old.y
    if (action === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()]
      const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const distance = Math.hypot(a.x - b.x, a.y - b.y)
      zoom = clamp((zoom * distance) / Math.max(pinch, 1), 0.68, 1.34)
      orbit(center.x - prev.x, center.y - prev.y)
      prev = center
      pinch = distance
    } else if (action === 'orbit') orbit(dx, dy)
    else if (action === 'drag' || action === 'turn') {
      const body = pieces[0].body
      if (action === 'turn' || [...pointers.keys()][0] !== e.pointerId) {
        const sensitivity = Math.PI / diameter()
        const right = new V(1, 0, 0).applyQuaternion(camera.quaternion)
        const up = new V(0, 1, 0).applyQuaternion(camera.quaternion)
        heldRotation.premultiply(new T.Quaternion().setFromAxisAngle(up, dx * sensitivity))
        heldRotation
          .premultiply(new T.Quaternion().setFromAxisAngle(right, dy * sensitivity))
          .normalize()
        // Lift only enough to keep the rotated ellipsoid clear of the board.
        const vertical = new V(0, 1, 0).applyQuaternion(heldRotation.clone().invert())
        heldPosition.y =
          (sampleSolid
            ? sampleSolid.vertices.reduce((height, p) => Math.max(height, -vertical.dot(p)), 0)
            : vertical.multiply(radii).length()) + (support.visible ? 0.34 : 0.13)
        body.setNextKinematicRotation(heldRotation)
      } else {
        const delta = new V(dx, -dy, 0).multiplyScalar((2 * radius) / diameter())
        delta.applyAxisAngle(new V(1, 0, 0), -Math.PI / 2).applyAxisAngle(new V(0, 1, 0), yaw)
        const limit = apple
          ? 0.65
          : carrot
            ? Math.max(0.55, 1.95 - carrot.length * 0.5)
            : avocado
              ? 1.1
              : 1.27
        heldPosition.x = clamp(heldPosition.x + delta.x, -limit, limit)
        const depth = apple ? 0.42 : carrot ? 0.72 : avocado ? 0.68 : 0.78
        heldPosition.z = clamp(heldPosition.z + delta.z, -depth, depth)
      }
      body.setNextKinematicTranslation(heldPosition)
    }
  }
  function up(e: PointerEvent) {
    const first = [...pointers.keys()][0] === e.pointerId
    pointers.delete(e.pointerId)
    clearTimeout(holdTimer)
    if (action === 'slice') {
      sample(touchPos(e), e.timeStamp)
      finish()
    } else if (first || action === 'pinch') {
      release()
      action = pointers.size ? 'ignore' : null
    }
    if (!pointers.size) action = null
  }
  canvas.addEventListener(
    'pointerleave',
    () => {
      cursor = null
      updateAim()
    },
    options,
  )
  canvas.addEventListener('pointerdown', down, options)
  canvas.addEventListener('pointermove', move, options)
  canvas.addEventListener('pointerup', up, options)
  canvas.addEventListener('pointercancel', cancel, options)
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options)
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (events.revealOnly || busy || done || paused || space || action) return
      zoom = clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.68, 1.34)
      view()
    },
    { ...options, passive: false },
  )
  window.addEventListener('keydown', key, options)
  window.addEventListener(
    'keyup',
    (e) => {
      if (e.code === 'Space' && space) {
        setSpace(false)
        if (!noteTimer || path.length) events.notice('')
        finish()
      }
    },
    options,
  )
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      contextLost = true
      cancel()
      renderer.setAnimationLoop(null)
      events.contextLost?.(true)
    },
    options,
  )
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      contextLost = false
      needsRender = renderer.shadowMap.needsUpdate = true
      resize()
      if (!paused) {
        since = last = performance.now()
        frames = 0
        renderer.setAnimationLoop(update)
      }
      events.contextLost?.(false)
    },
    options,
  )
  window.addEventListener('blur', cancel, options)
  const onViewportResize = () => {
    cancel()
    resize()
  }
  window.addEventListener('resize', onViewportResize, options)
  window.visualViewport?.addEventListener('resize', onViewportResize, options)
  const origin = new V()
  let physicsMs = 0
  const frameTimes: number[] = []
  let quiet = 0,
    last = performance.now(),
    since = last,
    frames = 0,
    requestResize = false,
    acc = 0
  setQuality('auto')
  reset()
  // Start compiling the cut faces and alternate tray lighting before the first swipe.
  const section = appearance?.section ?? faceMaterial
  const face = new T.Mesh(pieces[0].skin.geometry, section)
  renderer.compile(face, camera, scene)
  renderer.compile(face, lens, preview)
  renderer.compile(pieces[0].group, lens, preview)

  function simulate(time: number, elapsed: number) {
    if (done && !reduced.matches && pullback < 1) {
      const progress = apple
        ? clamp((time - separatedAt) / 510, 0, 1)
        : carrot
          ? clamp((time - separatedAt - 160) / 640, 0, 1)
          : avocado
            ? clamp((time - separatedAt - 180) / 620, 0, 1)
            : clamp((time - separatedAt - 380) / (curved ? 640 : 870), 0, 1)
      const eased = progress * progress * (3 - 2 * progress)
      if (eased !== pullback) {
        pullback = eased
        view(pullback)
      }
    }
    if (done && !reduced.matches) {
      acc += elapsed * (curved ? 0.7 : carrot ? 0.55 : avocado ? 0.52 : 0.5)
    } else acc += elapsed
    const stepStart = import.meta.env.DEV ? performance.now() : 0
    while (acc >= world.timestep) {
      if (tools.moving) tools.step()
      world.step()
      if (!done) stepSettleCheck()
      else if (separatedAt > 0) {
        const sinceCut = performance.now() - separatedAt
        let allCalm = pieces.length > 0
        for (let i = 0; i < pieces.length; i++) {
          const { body } = pieces[i]
          const p = body.translation()
          if (p.y < -0.5 || body.isSleeping()) continue
          const lv = body.linvel()
          const av = body.angvel()
          const speed = Math.hypot(lv.x, lv.y, lv.z)
          const spin = Math.hypot(av.x, av.y, av.z)
          // Smoothly damp low-speed rocking after the halves land, then sleep them so compound hulls never jitter.
          if (sinceCut > 550 && speed < 0.72 && spin < 1.05) {
            body.setLinearDamping(14)
            body.setAngularDamping(20)
          }
          const calm = speed < 0.18 && spin < 0.25
          const slowRock = sinceCut > 1400 && speed < 0.42 && spin < 0.62
          if (calm || slowRock) pieceQuiet[i] = (pieceQuiet[i] ?? 0) + world.timestep
          else pieceQuiet[i] = 0
          if (pieceQuiet[i] >= 0.22 || (sinceCut > 2400 && speed < 0.65 && spin < 0.9)) {
            body.setLinvel({ x: 0, y: 0, z: 0 }, false)
            body.setAngvel({ x: 0, y: 0, z: 0 }, false)
            body.sleep()
            continue
          }
          if (!calm) allCalm = false
        }
        if (!cutSettledEmitted) {
          if (allCalm) cutQuiet += world.timestep
          else cutQuiet = 0
        }
      }
      acc -= world.timestep
    }
    if (done && !cutSettledEmitted && separatedAt > 0) {
      const sinceCut = performance.now() - separatedAt
      const minWait = reduced.matches ? 420 : 950
      const settleHold = reduced.matches ? 0.08 : 0.22
      const maxWait = reduced.matches ? 750 : 2400
      if (sinceCut >= minWait && (cutQuiet >= settleHold || sinceCut >= maxWait)) {
        cutSettledEmitted = true
        cutSettlePending = true
      }
    }
    if (import.meta.env.DEV) {
      physicsMs += performance.now() - stepStart
    }
    for (const { body, group } of pieces) {
      group.position.copy(body.translation())
      group.quaternion.copy(body.rotation())
    }
    syncContacts()
    if (!done) {
      const { group } = pieces[0]

      const ready = String(stable >= 0.2)
      if (canvas.dataset.ready !== ready) {
        canvas.dataset.ready = ready
        if (stable >= 0.2) {
          const firstSettle = !resting
          resting = { position: group.position.clone(), rotation: group.quaternion.clone() }
          if (firstSettle) {
            const totalCg = specimen ? specimen.cg : Math.round(fruit!.whole.mass * 100)
            events.settled?.(
              {
                position: resting.position.toArray() as [number, number, number],
                rotation: resting.rotation.toArray() as [number, number, number, number],
              },
              totalCg,
            )
          }
        }
      }
      if (import.meta.env.DEV) {
        canvas.dataset.pose = JSON.stringify({
          position: group.position.toArray(),
          rotation: group.quaternion.toArray(),
          board: table.quaternion.toArray(),
          support: support.visible ? support.position.toArray() : null,
        })
      }
      if (group.position.y < -0.5) {
        const lastPose = resting
        reset(!lastPose)
        if (lastPose) {
          // This transform already passed the stability check. A fresh drop
          // could roll a round fruit away from the player's chosen position.
          const restored = pieces[0]
          restored.body.setTranslation(lastPose.position, false)
          restored.body.setRotation(lastPose.rotation, false)
          restored.body.sleep()
          restored.group.position.copy(lastPose.position)
          restored.group.quaternion.copy(lastPose.rotation)
          restored.group.updateMatrixWorld(true)
          resting = { position: lastPose.position.clone(), rotation: lastPose.rotation.clone() }
          stable = 0.2
          canvas.dataset.ready = 'true'
          if (import.meta.env.DEV) {
            canvas.dataset.pose = JSON.stringify({
              position: restored.group.position.toArray(),
              rotation: restored.group.quaternion.toArray(),
              board: table.quaternion.toArray(),
              support: support.visible ? support.position.toArray() : null,
            })
          }
          syncContacts()
          needsRender = renderer.shadowMap.needsUpdate = true
        }
        events.dropped()
        hint('drop')
      }
    }
  }
  function update(time: number) {
    const elapsed = time - last
    last = time
    if (paused || contextLost) return
    if (requestResize) {
      requestResize = false
      resize()
    }
    // Keep the stroke overlay responsive without redrawing a static 3D scene.
    const piecesActive = done && pieces.some(({ body }) => !body.isSleeping() && body.translation().y > -4)
    const pullingBack = done && !reduced.matches && pullback < 1
    const moving = done
      ? pullingBack || piecesActive || !cutSettledEmitted
      : !pieces[0].body.isSleeping() || (tools.blocked ? tools.moving : stable < 0.2)
    if (moving) {
      simulate(time, clamp(elapsed / 1000, 0, 0.1))
      renderer.shadowMap.needsUpdate = true
    }
    if (effect && !effect(time)) {
      effect = null
      delete trail.dataset.sweep
    }
    if (trailPoints && !drawTrail(ctx, trailPoints, time)) trailPoints = null
    const draw = moving || needsRender || textures !== textureVersion()
    if (draw) {
      renderer.render(scene, camera)
      textures = textureVersion()
      needsRender = false
    }
    if (cutSettlePending) {
      cutSettlePending = false
      // Defer past the completed WebGL render frame so React/Scale mounts cleanly without frame contention.
      cutSettleTimer = window.setTimeout(() => {
        cutSettleTimer = 0
        if (!done) return
        if (pendingBlind) {
          const payload = pendingBlind
          pendingBlind = null
          events.blindSliced?.(payload)
        }
        events.cutSettled?.()
      }, 0)
    }
    if (done && submitted) {
      performance.clearMeasures('bisect:separation')
      performance.measure('bisect:separation', { start: submitted })
      if (import.meta.env.DEV && inputTime > 0 && inputTime <= submitted) {
        performance.clearMeasures('bisect:inputToSeparation')
        performance.measure('bisect:inputToSeparation', { start: inputTime })
        inputTime = 0
      }
      submitted = 0
    }
    // Idle callbacks shouldn't mask dropped frames during orbits or separation.
    if (draw && elapsed > 0 && elapsed < 100) {
      if (recordActiveFrame(adaptive, elapsed, ratio).changed) {
        renderer.shadowMap.needsUpdate = true
        requestResize = true
      }
    }
    if (import.meta.env.DEV) frameTimes.push(elapsed)
    frames++
    if (time - since >= 1000) {
      const fps = Math.round((frames * 1000) / (time - since))
      if (import.meta.env.DEV) {
        frameTimes.sort((a, b) => a - b)
        canvas.dataset.performance = JSON.stringify({
          fps,
          frameP95: frameTimes[Math.floor(frameTimes.length * 0.95)],
          physicsMs: physicsMs / frames,
          quality: adaptive.quality,
          ratio,
          shadows: adaptive.shadows,
          targetHz: adaptive.targetHz,
        })
        frameTimes.length = 0
        physicsMs = 0
      }
      events.stats(fps)
      since = time
      frames = 0
    }
  }
  renderer.setAnimationLoop(update)
  return {
    reset: () => reset(true),
    resetView,
    setQuality,
    portraits,
    review,
    prepareSubmission,
    flushBlind() {
      if (!pendingBlind) return
      const payload = pendingBlind
      pendingBlind = null
      cutSettledEmitted = true
      events.blindSliced?.(payload)
    },
    expire() {
      if (busy || done) return false
      done = true
      cancel()
      tools.set(null)
      canvas.dataset.ready = 'false'
      return true
    },
    tool(next: Tool | null) {
      if (busy || done || (next && !tools.active && (tools.blocked || stable < 0.2))) return false
      if (!next && !tools.active) return true
      cancel()
      tools.set(next)
      stable = quiet = 0
      canvas.dataset.ready = 'false'
      pieces[0].body.wakeUp()
      needsRender = true
      return true
    },
    mode(m: Mode, rotate = false) {
      cancel()
      mode = m
      rotateOnly = rotate
    },
    pause(p: boolean) {
      if (paused === p) return
      paused = p
      cancel()
      since = last = performance.now()
      frames = 0
      frameTimes.length = 0
      physicsMs = 0
      renderer.setAnimationLoop(p || contextLost ? null : update)
    },
    dispose() {
      generation++
      worker?.stop()
      listeners.abort()
      document.documentElement.style.removeProperty('--coast')
      cancel()
      clearTimeout(noteTimer)
      clearTimeout(cutSettleTimer)
      renderer.setAnimationLoop(null)
      clear()
      appearance?.dispose()
      for (const mesh of support.children) (mesh as T.Mesh<T.BufferGeometry, T.Material>).material.dispose()
      for (const child of table.children) {
        if (child instanceof T.Mesh && !Array.isArray(child.material)) child.material.dispose()
      }
      contact.material.dispose()
      disposeGeometry(scene)
      ctx.clearRect(0, 0, w, h)
      delete canvas.dataset.ready
      delete canvas.dataset.cut
      delete canvas.dataset.pose
      delete canvas.dataset.stroke
      delete canvas.dataset.performance
      delete trail.dataset.sweep
      world.free()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
