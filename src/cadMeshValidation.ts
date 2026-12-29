export function validateCadMeshAccuracy(
  positions: Float32Array,
  indices: Uint32Array,
  referenceBounds: number[],
  referenceVolume: number,
) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]

  for (let i = 0; i < positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const value = positions[i + axis]

      min[axis] = Math.min(min[axis], value)
      max[axis] = Math.max(max[axis], value)
    }
  }

  const meshBounds = [...min, ...max]

  const boundsError = Math.max(
    ...meshBounds.map(
      (value, index) =>
        Math.abs(value - referenceBounds[index]),
    ),
  )

  const origin = min.map(
    (value, index) => (value + max[index]) / 2,
  )

  let signedVolume = 0

  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3
    const b = indices[i + 1] * 3
    const c = indices[i + 2] * 3

    const ax = positions[a] - origin[0]
    const ay = positions[a + 1] - origin[1]
    const az = positions[a + 2] - origin[2]

    const bx = positions[b] - origin[0]
    const by = positions[b + 1] - origin[1]
    const bz = positions[b + 2] - origin[2]

    const cx = positions[c] - origin[0]
    const cy = positions[c + 1] - origin[1]
    const cz = positions[c + 2] - origin[2]

    signedVolume +=
      ax * (by * cz - bz * cy) +
      ay * (bz * cx - bx * cz) +
      az * (bx * cy - by * cx)
  }

  const meshVolume = Math.abs(signedVolume / 6)

  const volumeError = Math.abs(
    meshVolume - referenceVolume,
  )

  const volumeErrorPercent =
    referenceVolume > 0
      ? volumeError / referenceVolume * 100
      : Infinity

  const boundsPassed =
    Number.isFinite(boundsError) &&
    boundsError <= 0.1

  const volumePassed =
    Number.isFinite(volumeErrorPercent) &&
    volumeErrorPercent <= 0.5

  return {
    meshVolume,
    volumeError,
    volumeErrorPercent,
    boundsError,
    boundsPassed,
    volumePassed,
    passed: boundsPassed && volumePassed,
  }
}

export type CadMeshAccuracy = ReturnType<
  typeof validateCadMeshAccuracy
>
