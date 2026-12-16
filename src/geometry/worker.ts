import type { Specimen } from './specimen'
import type { Plane } from 'three'
import type { Part } from './solid'

export function cutter(spec: Specimen) {
  let worker: Worker | undefined
  let timer = 0
  let pending: { resolve: (value: Part[]) => void; reject: (e: Error) => void } | undefined
  function stop() {
    clearTimeout(timer)
    pending?.reject(new Error('Cut cancelled'))
    pending = undefined
    worker?.terminate()
    worker = undefined
  }
  function connect() {
    const instance = new Worker(new URL('./slice.worker.ts', import.meta.url), { type: 'module' })
    instance.onerror = stop
    instance.onmessage = ({ data }) => {
      if (data.error) {
        pending?.reject(new Error(data.error))
        stop()
        return
      }
      clearTimeout(timer)
      performance.clearMeasures('bisect:worker')
      performance.measure('bisect:worker', {
        start: performance.now() - data.elapsed,
        duration: data.elapsed,
      })
      pending?.resolve(data.parts)
      pending = undefined
    }
    return instance
  }
  worker = connect()
  worker.postMessage({ spec })
  return {
    cut(plane: Plane) {
      const snapshot = { spec, plane: [...plane.normal.toArray(), plane.constant] }
      return new Promise<Part[]>((resolve, reject) => {
        worker ??= connect()
        pending = { resolve, reject }
        timer = window.setTimeout(stop, 3000)
        worker.postMessage(snapshot)
      })
    },
    stop,
  }
}
