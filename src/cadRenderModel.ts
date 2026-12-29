import * as THREE from 'three'
import type { CadMeshData } from './cadMesh'

export function createCadRenderModel(
  data: CadMeshData,
) {
  const group = new THREE.Group()

  const geometry = new THREE.BufferGeometry()

  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(data.positions, 3),
  )

  geometry.setAttribute(
    'normal',
    new THREE.BufferAttribute(data.normals, 3),
  )

  geometry.setIndex(
    new THREE.BufferAttribute(data.indices, 1),
  )

  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()

  const material = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    roughness: 0.5,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })

  const surface = new THREE.Mesh(
    geometry,
    material,
  )

  group.add(surface)

  const edgeGeometry = new THREE.BufferGeometry()

  edgeGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(data.edges, 3),
  )

  const edgeMaterial = new THREE.LineBasicMaterial({
    color: 0x0f172a,
    depthTest: true,
  })

  const edges = new THREE.LineSegments(
    edgeGeometry,
    edgeMaterial,
  )

  edges.renderOrder = 1
  group.add(edges)

  // CADのZ軸上向きからThree.jsのY軸上向きへ変換
  group.rotation.x = -Math.PI / 2

  function dispose() {
    geometry.dispose()
    material.dispose()
    edgeGeometry.dispose()
    edgeMaterial.dispose()
    group.clear()
  }

  return {
    group,
    dispose,
  }
}
