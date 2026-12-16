import { Plane, Vector3 } from 'three'
import { generate, type Specimen } from './specimen'
import { prepare } from './solid'

let current: ReturnType<typeof prepare> | undefined
let key: string
self.onmessage = ({ data }: { data: { spec: Specimen; plane?: number[] } }) => {
  const start = performance.now()
  try {
    const next = JSON.stringify(data.spec)
    if (!current || key !== next) {
      current = prepare(generate(data.spec))
      key = next
    }
    if (!data.plane) return
    const parts = current.cut(new Plane(new Vector3().fromArray(data.plane), data.plane[3]))
    const transfer = parts.flatMap((p) =>
      [p.vertices, p.exterior, p.caps, p.materials, ...p.hulls].map((a) => a.buffer),
    )
    self.postMessage({ parts, elapsed: performance.now() - start }, { transfer })
  } catch (error) {
    current = undefined
    self.postMessage({ error: String(error) })
  }
}
