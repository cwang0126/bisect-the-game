import { reference, type Search } from './reference'

self.onmessage = ({ data }: MessageEvent<Search>) => {
  try {
    self.postMessage(reference(data))
  } catch {
    // Only draw a reference that the cutting engine could verify.
    self.postMessage(null)
  }
}
