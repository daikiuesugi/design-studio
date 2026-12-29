import type { Shape3D } from 'replicad'
import {
  validateCadMeshAccuracy,
  type CadMeshAccuracy,
} from './cadMeshValidation'

export type CadMeshData = {
  positions: Float32Array<ArrayBuffer>
  normals: Float32Array<ArrayBuffer>
  indices: Uint32Array<ArrayBuffer>
  edges: Float32Array<ArrayBuffer>

  faceGroups: {
    start: number
    count: number
    faceId: number
  }[]

  edgeGroups: {
    start: number
    count: number
    edgeId: number
  }[]

  vertexCount: number
  triangleCount: number
  edgeSegmentCount: number
  meshDuration: number
  accuracy: CadMeshAccuracy
}

export function createCadMesh(
  shape: Shape3D,
  referenceVolume: number,
): CadMeshData {
  const boundingBox = shape.boundingBox
  let referenceBounds: number[]

  try {
    const [min, max] = boundingBox.bounds
    referenceBounds = [...min, ...max]
  } finally {
    boundingBox.delete()
  }

  const start = performance.now()

  const options = {
    tolerance: 0.1,
    angularTolerance: 0.1,
  }

  const mesh = shape.mesh(options)
  const edgeMesh = shape.meshEdges(options)

  const positions = new Float32Array(mesh.vertices)
  const normals = new Float32Array(mesh.normals)
  const edges = new Float32Array(edgeMesh.lines)

  if (
    positions.length === 0 ||
    positions.length % 3 !== 0 ||
    normals.length !== positions.length ||
    mesh.triangles.length === 0 ||
    mesh.triangles.length % 3 !== 0 ||
    edges.length % 6 !== 0
  ) {
    throw new Error('メッシュのデータ構造が不正です')
  }

  const vertexCount = positions.length / 3

  if (
    !positions.every(Number.isFinite) ||
    !normals.every(Number.isFinite) ||
    !edges.every(Number.isFinite)
  ) {
    throw new Error('メッシュに無効な数値が含まれています')
  }

  if (
    !mesh.triangles.every(
      (index) =>
        Number.isInteger(index) &&
        index >= 0 &&
        index < vertexCount,
    )
  ) {
    throw new Error('三角形インデックスが不正です')
  }

  const indices = new Uint32Array(mesh.triangles)

  const meshDuration = performance.now() - start

  const accuracy = validateCadMeshAccuracy(
    positions,
    indices,
    referenceBounds,
    referenceVolume,
  )

  return {
    positions,
    normals,
    indices,
    edges,
    faceGroups: mesh.faceGroups,
    edgeGroups: edgeMesh.edgeGroups,
    vertexCount,
    triangleCount: indices.length / 3,
    edgeSegmentCount: edges.length / 6,
    meshDuration,
    accuracy,
  }
}
