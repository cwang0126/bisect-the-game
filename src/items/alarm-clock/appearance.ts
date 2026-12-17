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
import type { AlarmClock } from '.'
import density from './density.json'

const V = T.Vector3

// Shared crisp anti-aliased watchmaker cogwheel & coiled mainspring GLSL helper (operates in 1:1 isotropic space!).
const watchmakerGlsl = `
  vec3 drawGear(vec3 base, vec2 p, vec2 c, float r, float teeth, float rot, vec3 goldCol) {
    vec2 g = p - c;
    float d = length(g);
    float a = atan(g.y, g.x) + rot;
    float toothR = r + r * 0.16 * smoothstep(-0.25, 0.35, sin(a * teeth));
    float outerMask = 1.0 - smoothstep(toothR - 0.010, toothR + 0.010, d);
    // Clean circular spoked cutouts: solid outer rim + central hub + 4 crisp radial spokes
    float rim = smoothstep(r * 0.68, r * 0.74, d);
    float hub = 1.0 - smoothstep(r * 0.30, r * 0.36, d);
    float spokes = smoothstep(0.66, 0.80, abs(cos(a * 2.0)));
    float bodyMask = outerMask * clamp(rim + hub + spokes, 0.0, 1.0);
    // Subtle dark bronze edge bevel + bright brushed-gold diagonal sheen!
    float edgeDark = smoothstep(r * 0.82, toothR, d);
    vec3 gCol = goldCol * (0.86 + 0.22 * sin((g.x + g.y) * 26.0)) * (1.0 - 0.22 * edgeDark);
    vec3 res = mix(base, gCol, bodyMask);
    // Crisp ruby watchmaker jewel center pivot bearing!
    float jewel = 1.0 - smoothstep(r * 0.14, r * 0.20, d);
    float jewelSpec = 1.0 - smoothstep(r * 0.04, r * 0.09, length(g - vec2(-r * 0.05, r * 0.05)));
    res = mix(res, lin(vec3(0.92, 0.12, 0.24)), jewel);
    res = mix(res, lin(vec3(1.0, 0.88, 0.90)), 0.85 * jewelSpec);
    return res;
  }

  vec3 drawMainspring(vec3 base, vec2 p, vec2 c, float r) {
    vec2 sp = p - c;
    float sr = length(sp);
    if (sr > r + 0.025) return base;
    float barrel = 1.0 - smoothstep(r + 0.008, r + 0.022, sr);
    vec3 res = mix(base, lin(vec3(0.14, 0.16, 0.22)), barrel);
    // Outer brass spring barrel ring
    float ring = smoothstep(r - 0.022, r - 0.008, sr) * barrel;
    res = mix(res, lin(vec3(0.90, 0.66, 0.14)), ring);
    // Crisp gleaming coiled silver-steel spiral inside barrel!
    float inner = 1.0 - smoothstep(r - 0.028, r - 0.014, sr);
    float spiral = smoothstep(0.20, 0.72, sin(sr * (28.0 / max(r, 0.05)) - atan(sp.y, sp.x) * 2.0));
    res = mix(res, mix(lin(vec3(0.16, 0.19, 0.26)), lin(vec3(0.88, 0.92, 0.98)), spiral), inner);
    float pin = 1.0 - smoothstep(r * 0.14, r * 0.22, sr);
    res = mix(res, lin(vec3(0.96, 0.78, 0.24)), pin);
    return res;
  }
`

export function alarmClockAppearance(params: AlarmClock) {
  const { radius, depth } = params
  // Glossy retro alarm clock lacquer finishes (classic fire-engine red prioritized for vivid ocean contrast!):
  const paints: [string, [number, number, number]][] = [
    ['#e6222c', [0.46, 0.08, 0.12]], // Classic Retro Fire-Engine Red!
    ['#e6222c', [0.46, 0.08, 0.12]], // Cherry Red (hero default!)
    ['#18b598', [0.10, 0.42, 0.44]], // Mint Diner Teal
  ]
  const pick = paints[Math.floor(params.paintStyle * paints.length) % paints.length]
  const paintCol = new T.Color(pick[0])

  const brassMat = createGarnishMaterial('#ffd036', { shadowHex: '#945404', gloss: 0.95 })
  const chromeMat = createGarnishMaterial('#eef4fa', { shadowHex: '#6c8098', gloss: 0.96 })

  const uniforms = {
    rad: { value: radius },
    depth: { value: depth },
    paintCol: { value: paintCol },
    paintShadow: { value: new V(...pick[1]) },
    gearId: { value: density.gears.material },
    brassId: { value: density.brass.material },
    chamberId: { value: density.chamber.material },
  }

  const surface = new T.ShaderMaterial({
    uniforms,
    vertexShader: cartoonSurfaceVert,
    fragmentShader:
      shaderNoise +
      cartoonLightingBlock +
      watchmakerGlsl +
      `
      varying vec3 local, n, localNormal;
      uniform float rad, depth;
      uniform vec3 paintCol, paintShadow;
      void main() {
        vec3 N = normalize(n);
        float r = length(local.xy);

        // Recessed clock interior cavity when sliced open:
        // NEVER let any interior cavity face fall through to outer red paintCol!
        if (abs(local.z) < depth * 0.43 && r < rad * 0.855) {
          bool isInnerPlate = abs(localNormal.z) > 0.58;
          if (isInnerPlate) {
            // Flat XY movement plate inside hollow chamber -> 1:1 distortion-free circular gears on BOTH left & right halves!
            vec2 p = local.xy / max(rad, 0.05);
            vec3 cavity = lin(vec3(0.11, 0.14, 0.21)) * (0.94 + 0.08 * sin(length(p) * 32.0));
            vec3 gold1 = lin(vec3(0.98, 0.76, 0.16));
            vec3 gold2 = lin(vec3(0.88, 0.62, 0.12));
            cavity = drawMainspring(cavity, p, vec2(-0.30, 0.28), 0.22);
            cavity = drawMainspring(cavity, p, vec2(0.30, 0.28), 0.22);
            cavity = drawGear(cavity, p, vec2(-0.28, -0.24), 0.24, 12.0, 0.2, gold1);
            cavity = drawGear(cavity, p, vec2(0.28, -0.24), 0.24, 12.0, 0.5, gold1);
            cavity = drawGear(cavity, p, vec2(0.0, 0.02), 0.18, 10.0, 0.1, gold2);
            cavity = toonShade(cavity, N, vec3(0.58, 0.54, 0.62));
            gl_FragColor = vec4(cavity, 1.0);
          } else if (r > rad * 0.75) {
            // Clean curved brushed-gunmetal cylindrical casing interior with fine lathe ribs!
            float ribs = 0.5 + 0.5 * sin(local.z * 95.0);
            vec3 wallCol = mix(lin(vec3(0.13, 0.16, 0.22)), lin(vec3(0.26, 0.30, 0.38)), 0.35 + 0.35 * ribs);
            float bowl = smoothstep(-0.6, 0.75, dot(N, normalize(vec3(0.4, -0.5, 0.6))));
            wallCol *= 0.55 + 0.65 * bowl;
            gl_FragColor = vec4(wallCol, 1.0);
          } else {
            // Clean machined brushed-gunmetal watchmaker movement bridge divider wall inside the gear chamber!
            vec3 bridge = lin(vec3(0.20, 0.23, 0.30)) * (0.92 + 0.08 * sin(local.z * 80.0));
            bridge = toonShade(bridge, N, vec3(0.48, 0.46, 0.54));
            gl_FragColor = vec4(bridge, 1.0);
          }
          #include <colorspace_fragment>
          return;
        }

        vec3 col = paintCol;
        vec3 shadowTint = paintShadow;
        float gloss = 0.96;

        if (r > rad * 1.03) {
          // Gleaming golden polished brass twin bells and plump brass ball-feet!
          float metalBand = 0.5 + 0.5 * sin(N.x * 4.5 + N.y * 3.0);
          col = mix(lin(vec3(0.96, 0.68, 0.08)), lin(vec3(1.0, 0.90, 0.38)), 0.35 + 0.50 * metalBand);
          shadowTint = vec3(0.56, 0.30, 0.05);
          gloss = 0.96;
        } else if (local.z > depth * 0.44 && r < rad * 0.84) {
          // Crisp vintage cream analog clock dial with bold 12/3/6/9 markers, 60-min track, & glossy curved watch-crystal glare!
          col = lin(vec3(1.0, 0.98, 0.92));
          shadowTint = vec3(0.84, 0.82, 0.78);
          float rn = r / rad;
          float ang = atan(local.y, local.x);
          if (rn > 0.76) col = lin(vec3(0.92, 0.88, 0.80));
          float minTick = smoothstep(0.88, 0.97, cos(ang * 60.0));
          float hrTick = smoothstep(0.92, 0.98, cos(ang * 12.0));
          float cardTick = smoothstep(0.955, 0.988, cos(ang * 4.0));
          if (rn > 0.70 && rn < 0.75 && minTick > 0.5) col = lin(vec3(0.32, 0.34, 0.38));
          if (rn > 0.60 && rn < 0.74 && hrTick > 0.5) col = lin(vec3(0.10, 0.12, 0.16));
          if (rn > 0.54 && rn < 0.75 && cardTick > 0.5) col = lin(vec3(0.86, 0.12, 0.14));
          if (abs(rn - 0.32) < 0.012) col = lin(vec3(0.76, 0.68, 0.52));

          vec2 p = local.xy / rad;
          vec2 hDir = normalize(vec2(-0.82, 0.57));
          vec2 mDir = normalize(vec2(0.73, 0.68));
          vec2 ps = p - vec2(0.018, -0.018);
          float hsDist = length(ps - hDir * clamp(dot(ps, hDir), 0.0, 0.43));
          float msDist = length(ps - mDir * clamp(dot(ps, mDir), 0.0, 0.60));
          if (hsDist < 0.044 || msDist < 0.032) col *= 0.82;
          float hDist = length(p - hDir * clamp(dot(p, hDir), 0.0, 0.43));
          float mDist = length(p - mDir * clamp(dot(p, mDir), 0.0, 0.60));
          if (hDist < 0.042 || mDist < 0.030) col = lin(vec3(0.08, 0.10, 0.14));
          if (abs(p.x) < 0.015 && p.y > -0.10 && p.y < 0.56) col = lin(vec3(0.92, 0.10, 0.14));
          if (rn < 0.085) {
            col = lin(vec3(0.98, 0.76, 0.16));
            if (rn > 0.068) col = lin(vec3(0.28, 0.18, 0.04));
          }

          // Bold diagonal glass-crystal sheen + curved upper-left anime watch-crystal crescent highlight!
          // Keep glare subtle over jet-black hands & hour ticks so 10:10 hands and 5-o'clock tick stay razor-crisp & symmetric!
          bool onDarkInk = (hDist < 0.045 || mDist < 0.033 || (abs(p.x) < 0.018 && p.y > -0.10 && p.y < 0.56) || (rn > 0.54 && rn < 0.75 && (hrTick > 0.5 || cardTick > 0.5)));
          float diag = p.x + p.y * 0.85;
          float glare1 = 1.0 - smoothstep(0.075, 0.125, abs(diag - 0.12));
          float glare2 = 1.0 - smoothstep(0.022, 0.045, abs(diag - 0.34));
          float glassArc = (1.0 - smoothstep(0.04, 0.095, abs(rn - 0.60))) * smoothstep(0.35, 0.78, dot(normalize(p + 1e-4), normalize(vec2(-0.62, 0.78))));
          float glassDot = 1.0 - smoothstep(0.04, 0.08, length(p - vec2(-0.46, 0.24)));
          float glareAmt = clamp(0.38 * glare1 + 0.28 * glare2 + 0.65 * glassArc + 0.80 * glassDot, 0.0, 0.82);
          col = mix(col, lin(vec3(1.0, 1.0, 1.0)), onDarkInk ? glareAmt * 0.16 : glareAmt);
          gloss = 0.45;
        } else if (local.z > depth * 0.36 && r >= rad * 0.80) {
          col = lin(vec3(0.90, 0.94, 0.98));
          shadowTint = vec3(0.50, 0.58, 0.70);
          gloss = 0.96;
        }

        col = toonShade(col, N, shadowTint);
        col = animeGlint(
          col,
          N,
          vec2(-0.34, 0.52),
          vec2(4.6, 8.8),
          0.38,
          vec2(-0.54, 0.34),
          lin(vec3(1.0, 0.95, 0.84)),
          gloss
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
      watchmakerGlsl +
      `
      varying float region;
      varying vec3 local;
      uniform float rad, depth, gearId, brassId, chamberId;
      uniform vec3 paintCol;
      void main() {
        // Crisp enameled vivid cherry-red outer metal casing + gleaming brushed-steel inner casing rim + front chrome bezel!
        float r = length(local.xy) / max(rad, 0.05);
        vec3 steel = lin(vec3(0.76, 0.80, 0.88)) * (0.94 + 0.06 * hash3(local * 220.0));
        vec3 col = mix(steel, paintCol, smoothstep(0.85, 0.92, r));
        if (local.z > depth * 0.37) col = lin(vec3(0.94, 0.97, 1.0));

        // Unified, razor-clean full-height watchmaker clockwork cross-section across BOTH gears & chamber regions!
        bool isGears = abs(region - gearId) < 0.1;
        bool isChamber = abs(region - chamberId) < 0.1;
        if (isGears || isChamber) {
          // 1:1 ISOTROPIC coordinates on the YZ cut plane (p.x ∈ [-0.30, +0.42], p.y ∈ [-0.78, +0.78])!
          vec2 p = vec2(local.z, local.y) / max(rad, 0.05);
          // Deep high-contrast midnight-navy recessed watchmaker chamber (with subtle warm brass backplate on the heavier gear pack!)
          vec3 darkChamber = lin(vec3(0.085, 0.115, 0.185));
          vec3 heavyPlate = lin(vec3(0.145, 0.165, 0.245));
          col = isGears ? heavyPlate : darkChamber;

          // Subtle crisp inner casing bezel shadow frame around the movement cavity
          float cavityRim = smoothstep(0.70, 0.84, r);
          col = mix(col, lin(vec3(0.05, 0.07, 0.12)), 0.55 * cavityRim);

          // Crisp vertical steel movement bridge pillar & horizontal gear axle shafts spanning the chamber cleanly!
          float mainShaft = (1.0 - smoothstep(0.022, 0.032, abs(p.x - 0.02))) * (1.0 - smoothstep(0.68, 0.72, abs(p.y)));
          float frontRod = (1.0 - smoothstep(0.016, 0.024, abs(p.x - 0.26))) * (1.0 - smoothstep(0.60, 0.64, abs(p.y)));
          float crossBar1 = (1.0 - smoothstep(0.014, 0.022, abs(p.y - 0.24))) * (1.0 - smoothstep(0.24, 0.28, abs(p.x - 0.06)));
          float crossBar2 = (1.0 - smoothstep(0.014, 0.022, abs(p.y + 0.24))) * (1.0 - smoothstep(0.24, 0.28, abs(p.x - 0.06)));
          col = mix(col, lin(vec3(0.46, 0.52, 0.62)), clamp(0.65 * mainShaft + 0.55 * frontRod + 0.50 * crossBar1 + 0.50 * crossBar2, 0.0, 0.85));

          // Front recessed cream clock-dial backing & translucent watch-crystal cross-section strip on the right (+Z) edge!
          float dialPlate = smoothstep(0.30, 0.325, p.x);
          col = mix(col, lin(vec3(0.95, 0.92, 0.84)), 0.90 * dialPlate);

          // 4 mathematically packed, ZERO-overlap 1:1 circular golden spoked cogwheels & coiled silver mainspring
          // with clean tooth-to-tooth meshing and generous breathing room from all inner walls!
          vec3 goldBright = lin(vec3(1.0, 0.80, 0.18));
          vec3 goldWarm = lin(vec3(0.94, 0.65, 0.10));
          vec3 copperGear = lin(vec3(0.95, 0.50, 0.14));
          col = drawMainspring(col, p, vec2(0.0, 0.46), 0.16);
          col = drawGear(col, p, vec2(0.03, 0.07), 0.17, 12.0, 0.22, goldBright);
          col = drawGear(col, p, vec2(-0.07, -0.25), 0.14, 10.0, 0.52, goldWarm);
          col = drawGear(col, p, vec2(0.08, -0.52), 0.12, 9.0, 0.18, copperGear);
        } else if (abs(region - brassId) < 0.1) {
          float sheen = 0.5 + 0.5 * sin(local.x * 34.0 + local.y * 28.0);
          col = mix(lin(vec3(0.86, 0.60, 0.08)), lin(vec3(1.0, 0.86, 0.28)), sheen);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
      `,
  })

  function garnish(group: T.Group, part: Part) {
    // 1. Intact-only 3D garnishes: gleaming chrome bezel, center boss, ONE continuous seamless carrying handle arch, & top hammer!
    // (When sliced, the clock cleanly retains its twin bells & brass finials with ZERO broken wire hooks or center arch seam!)
    if (!part.caps.length) {
      const bezel = new T.Mesh(
        new T.TorusGeometry(radius * 0.84, radius * 0.055, 14, 40),
        chromeMat,
      )
      bezel.position.set(0, 0, depth * 0.46)
      outline(bezel, 0.008)
      group.add(bezel)

      const hub = new T.Mesh(new T.SphereGeometry(radius * 0.075, 12, 10), brassMat)
      hub.position.set(0, 0, depth * 0.515)
      hub.scale.set(1, 1, 0.55)
      outline(hub, 0.005)
      group.add(hub)

      // ONE continuous silky-smooth carrying handle arch + central 3D brass alarm clapper hammer (intact!).
      const handleCurve = new T.CatmullRomCurve3([
        new V(-radius * 0.64, radius * 1.00, 0),
        new V(-radius * 0.52, radius * 1.48, 0),
        new V(0, radius * 1.66, 0),
        new V(radius * 0.52, radius * 1.48, 0),
        new V(radius * 0.64, radius * 1.00, 0),
      ])
      const arch = new T.Mesh(new T.TubeGeometry(handleCurve, 28, radius * 0.044, 10, false), brassMat)
      outline(arch, 0.007)
      group.add(arch)

      const stalk = new T.Mesh(
        new T.CylinderGeometry(radius * 0.036, radius * 0.036, radius * 0.44, 10),
        brassMat,
      )
      stalk.position.set(0, radius * 1.18, 0)
      outline(stalk, 0.006)
      group.add(stalk)
      const head = new T.Mesh(new T.CapsuleGeometry(radius * 0.072, radius * 0.14, 6, 12), brassMat)
      head.position.set(0, radius * 1.40, 0)
      head.rotation.z = Math.PI / 2
      outline(head, 0.007)
      group.add(head)
    } else {
      // When sliced, preserve iconic silhouette continuity symmetrically on BOTH halves with silky 4-point half-arches
      // (strictly on each half's own side of x=0, zero sharp elbow bends, zero protruding tangled hammer prongs!).
      for (const side of [-1, 1]) {
        const bellBase = new V(side * radius * 0.64, radius * 0.96, 0)
        if (!isPointOnPart(part, bellBase, radius * 0.36)) continue
        const halfCurve = new T.CatmullRomCurve3([
          new V(side * radius * 0.64, radius * 1.00, 0),
          new V(side * radius * 0.56, radius * 1.36, 0),
          new V(side * radius * 0.34, radius * 1.59, 0),
          new V(side * radius * 0.06, radius * 1.66, 0),
        ])
        const halfArch = new T.Mesh(new T.TubeGeometry(halfCurve, 18, radius * 0.044, 10, false), brassMat)
        outline(halfArch, 0.007)
        group.add(halfArch)
        const endCap = new T.Mesh(new T.SphereGeometry(radius * 0.046, 10, 8), brassMat)
        endCap.position.set(side * radius * 0.06, radius * 1.66, 0)
        outline(endCap, 0.005)
        group.add(endCap)
      }
    }

    // 2. Cute brass finial acorn nuts perched on top of both twin bells (stay cleanly on each bell half after slicing!).
    for (const ang of [Math.PI * 0.25, Math.PI * 0.75]) {
      const nutPos = new V(Math.cos(ang) * radius * 1.52, Math.sin(ang) * radius * 1.52, 0)
      if (!isPointOnPart(part, nutPos, radius * 0.42)) continue
      const nut = new T.Mesh(new T.SphereGeometry(radius * 0.088, 14, 12), brassMat)
      nut.position.copy(nutPos)
      outline(nut, 0.007)
      group.add(nut)
    }
  }

  return createSolidAppearance(surface, section, {
    outlineWidth: 0.014,
    garnish,
    partAwareGarnish: true,
    extraDisposables: [brassMat, chromeMat],
  })
}
