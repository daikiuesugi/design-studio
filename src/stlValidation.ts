import type {
  CadExportSpec,
  Vector3,
} from './cadExportFixtures'

type EdgeInfo = {
  count: number
  balance: number
}

export type StlValidationResult = {
  triangleCount: number
  vertexCount: number
  edgeCount: number
  connectedComponents: number
  eulerCharacteristic: number
  expectedEulerCharacteristic: number
  boundaryEdges: number
  nonManifoldEdges: number
  inconsistentWindingEdges: number
  degenerateTriangles: number
  invalidNormals: number
  closed: boolean
  min: Vector3
  max: Vector3
  signedVolume: number
  volume: number
  volumeErrorPercent: number
  maxBoundsError: number
  passed: boolean
}

const WELD_TOLERANCE = 0.00001
const BOUNDS_TOLERANCE = 0.01
const VOLUME_TOLERANCE_PERCENT = 0.1

function subtract(a: Vector3, b: Vector3): Vector3 {
  return [
    a[0] - b[0],
    a[1] - b[1],
    a[2] - b[2],
  ]
}

function cross(a: Vector3, b: Vector3): Vector3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

function dot(a: Vector3, b: Vector3): number {
  return (
    a[0] * b[0] +
    a[1] * b[1] +
    a[2] * b[2]
  )
}

export function validateBinaryStl(
  buffer: ArrayBuffer,
  spec: CadExportSpec,
): StlValidationResult {
  if (
    buffer.byteLength < 84 ||
    buffer.byteLength > 32 * 1024 * 1024
  ) {
    throw new Error('STL容量が不正です。')
  }

  const view = new DataView(buffer)

  const triangleCount =
    view.getUint32(80, true)

  if (
    triangleCount === 0 ||
    84 + triangleCount * 50 !== buffer.byteLength
  ) {
    throw new Error(
      'STLの三角形数とファイル容量が一致しません。',
    )
  }

  const vertices = new Map<string, number>()
  const edges = new Map<string, EdgeInfo>()

  const parents: number[] = []

  const min: Vector3 = [
    Infinity, Infinity, Infinity,
  ]

  const max: Vector3 = [
    -Infinity, -Infinity, -Infinity,
  ]

  let signedVolume = 0
  let degenerateTriangles = 0
  let invalidNormals = 0

  function readVector(offset: number): Vector3 {
    const vector: Vector3 = [
      view.getFloat32(offset, true),
      view.getFloat32(offset + 4, true),
      view.getFloat32(offset + 8, true),
    ]

    if (
      vector.some((value) =>
        !Number.isFinite(value) ||
        Math.abs(value) > 1_000_000,
      )
    ) {
      throw new Error('STL内に異常な数値があります。')
    }

    return vector
  }

  function findRoot(id: number): number {
    let root = id

    while (parents[root] !== root) {
      root = parents[root]
    }

    while (parents[id] !== id) {
      const next = parents[id]
      parents[id] = root
      id = next
    }

    return root
  }

  function join(a: number, b: number) {
    const rootA = findRoot(a)
    const rootB = findRoot(b)

    if (rootA !== rootB) {
      parents[rootB] = rootA
    }
  }

  function vertexId(point: Vector3): number {
    for (const axis of [0, 1, 2] as const) {
      min[axis] = Math.min(min[axis], point[axis])
      max[axis] = Math.max(max[axis], point[axis])
    }

    const key = point
      .map((value) =>
        Math.round(value / WELD_TOLERANCE),
      )
      .join(',')

    const existing = vertices.get(key)

    if (existing !== undefined) {
      return existing
    }

    const id = vertices.size

    vertices.set(key, id)
    parents.push(id)

    return id
  }

  function addEdge(a: number, b: number) {
    const key = a < b
      ? `${a}:${b}`
      : `${b}:${a}`

    const info = edges.get(key) ?? {
      count: 0,
      balance: 0,
    }

    info.count++

    info.balance += a < b ? 1 : -1

    edges.set(key, info)

    join(a, b)
  }

  for (let i = 0; i < triangleCount; i++) {
    const offset = 84 + i * 50

    const normal = readVector(offset)

    const a = readVector(offset + 12)
    const b = readVector(offset + 24)
    const c = readVector(offset + 36)

    const idA = vertexId(a)
    const idB = vertexId(b)
    const idC = vertexId(c)

    const faceNormal = cross(
      subtract(b, a),
      subtract(c, a),
    )

    const faceLength = Math.hypot(...faceNormal)
    const normalLength = Math.hypot(...normal)

    if (
      idA === idB ||
      idB === idC ||
      idC === idA ||
      faceLength <= 1e-12
    ) {
      degenerateTriangles++
      continue
    }

    if (
      normalLength <= 1e-12 ||
      dot(normal, faceNormal) /
        (normalLength * faceLength) < 0.99
    ) {
      invalidNormals++
    }

    addEdge(idA, idB)
    addEdge(idB, idC)
    addEdge(idC, idA)

    signedVolume += dot(a, cross(b, c)) / 6
  }

  let boundaryEdges = 0
  let nonManifoldEdges = 0
  let inconsistentWindingEdges = 0

  for (const info of edges.values()) {
    if (info.count === 1) boundaryEdges++

    if (info.count > 2) nonManifoldEdges++

    if (
      info.count === 2 &&
      info.balance !== 0
    ) {
      inconsistentWindingEdges++
    }
  }

  const roots = new Set<number>()

  for (let i = 0; i < vertices.size; i++) {
    roots.add(findRoot(i))
  }

  const connectedComponents = roots.size

  const eulerCharacteristic =
    vertices.size - edges.size + triangleCount

  const expectedEulerCharacteristic =
    spec.kind === 'cube' ? 2 : 0

  const closed =
    boundaryEdges === 0 &&
    nonManifoldEdges === 0 &&
    inconsistentWindingEdges === 0 &&
    degenerateTriangles === 0

  const volume = Math.abs(signedVolume)

  const volumeErrorPercent =
    Math.abs(volume - spec.expectedVolume) /
    spec.expectedVolume * 100

  const maxBoundsError = Math.max(
    ...min.map((value, index) =>
      Math.abs(value - spec.min[index]),
    ),
    ...max.map((value, index) =>
      Math.abs(value - spec.max[index]),
    ),
  )

  const passed =
    closed &&
    connectedComponents === 1 &&
    eulerCharacteristic === expectedEulerCharacteristic &&
    invalidNormals === 0 &&
    signedVolume > 0 &&
    maxBoundsError <= BOUNDS_TOLERANCE &&
    volumeErrorPercent <= VOLUME_TOLERANCE_PERCENT

  return {
    triangleCount,
    vertexCount: vertices.size,
    edgeCount: edges.size,
    connectedComponents,
    eulerCharacteristic,
    expectedEulerCharacteristic,
    boundaryEdges,
    nonManifoldEdges,
    inconsistentWindingEdges,
    degenerateTriangles,
    invalidNormals,
    closed,
    min,
    max,
    signedVolume,
    volume,
    volumeErrorPercent,
    maxBoundsError,
    passed,
  }
}
