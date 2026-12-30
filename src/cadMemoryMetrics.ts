export type CadMemorySnapshot = {
  initialCapacityBytes: number
  capacityBytes: number
  peakCapacityBytes: number
  growthEvents: number
  sampleCount: number
}

export function createCadMemoryTracker(
  memory: WebAssembly.Memory,
) {
  const initialCapacityBytes = memory.buffer.byteLength

  let previousCapacityBytes = initialCapacityBytes
  let peakCapacityBytes = initialCapacityBytes
  let growthEvents = 0
  let sampleCount = 0

  function sample(): CadMemorySnapshot {
    const capacityBytes = memory.buffer.byteLength

    if (capacityBytes > previousCapacityBytes) {
      growthEvents++
    }

    peakCapacityBytes = Math.max(
      peakCapacityBytes,
      capacityBytes,
    )

    previousCapacityBytes = capacityBytes
    sampleCount++

    return {
      initialCapacityBytes,
      capacityBytes,
      peakCapacityBytes,
      growthEvents,
      sampleCount,
    }
  }

  return { sample }
}
