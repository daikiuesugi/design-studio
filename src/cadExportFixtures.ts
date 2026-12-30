import {
  makeBox,
  makeCylinder,
  measureVolume,
  type Shape3D,
} from 'replicad'

export type CadExportKind =
  | 'cube'
  | 'hole-plate'

export type Vector3 = [
  number,
  number,
  number,
]

export type CadExportSpec = {
  kind: CadExportKind
  title: string
  fileStem: string
  min: Vector3
  max: Vector3
  expectedVolume: number
}

export type CadBrepMetrics = {
  min: Vector3
  max: Vector3
  volume: number
  maxBoundsError: number
  volumeError: number
  passed: boolean
}

export function getCadExportSpec(
  kind: CadExportKind,
): CadExportSpec {
  if (kind === 'cube') {
    return {
      kind,
      title: '20mm立方体',
      fileStem: 'design-studio-cube-20mm',
      min: [0, 0, 0],
      max: [20, 20, 20],
      expectedVolume: 8000,
    }
  }

  return {
    kind,
    title: '穴付き板',
    fileStem: 'design-studio-hole-plate',
    min: [0, 0, 0],
    max: [40, 30, 8],
    expectedVolume:
      40 * 30 * 8 - Math.PI * 5 ** 2 * 8,
  }
}

export function measureExportShape(
  shape: Shape3D,
  spec: CadExportSpec,
): CadBrepMetrics {
  const volume = measureVolume(shape)

  const boundingBox = shape.boundingBox

  try {
    const [minimum, maximum] =
      boundingBox.bounds

    const min: Vector3 = [
      minimum[0],
      minimum[1],
      minimum[2],
    ]

    const max: Vector3 = [
      maximum[0],
      maximum[1],
      maximum[2],
    ]

    const maxBoundsError = Math.max(
      ...min.map((value, index) =>
        Math.abs(value - spec.min[index]),
      ),
      ...max.map((value, index) =>
        Math.abs(value - spec.max[index]),
      ),
    )

    const volumeError = Math.abs(
      volume - spec.expectedVolume,
    )

    return {
      min,
      max,
      volume,
      maxBoundsError,
      volumeError,
      passed:
        Number.isFinite(volume) &&
        maxBoundsError <= 0.001 &&
        volumeError <= 0.01,
    }
  } finally {
    boundingBox.delete()
  }
}

export async function withCadExportShape<T>(
  kind: CadExportKind,
  action: (
    shape: Shape3D,
    spec: CadExportSpec,
  ) => Promise<T>,
): Promise<T> {
  const spec = getCadExportSpec(kind)

  const base = makeBox(spec.min, spec.max)

  try {
    if (kind === 'cube') {
      return await action(base, spec)
    }

    const tool = makeCylinder(
      5,
      18,
      [20, 15, -5],
      [0, 0, 1],
    )

    try {
      const result = base.cut(tool)

      try {
        return await action(result, spec)
      } finally {
        result.delete()
      }
    } finally {
      tool.delete()
    }
  } finally {
    base.delete()
  }
}
