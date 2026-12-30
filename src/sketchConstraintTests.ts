import type { GcsWrapper } from '@salusoft89/planegcs'

import type {
  SketchDocument,
  SketchPoint,
  SketchLine,
  SketchConstraint,
} from './sketchDocument'

import {
  solveSketchDocument,
  type SketchSolveResult,
  type SketchSolveState,
} from './sketchSolver'

type ExpectedPoint = {
  id: string
  x: number
  y: number
}

type TestCase = {
  id: string
  title: string
  sketch: SketchDocument
  expectedPoints: ExpectedPoint[]
  expectedState?: SketchSolveState
  expectedDegreesOfFreedom?: number
  expectedAccepted?: boolean
  expectedDiagnosticIds?: string[]
}

export type BasicConstraintTestResult = {
  id: string
  title: string
  passed: boolean
  maxPositionError: number | null
  inputUnchanged: boolean
  expectedState?: SketchSolveState
  expectedAccepted?: boolean
  result: SketchSolveResult | null
  error: string | null
}

function point(
  id: string,
  x: number,
  y: number,
  fixed = false,
): SketchPoint {
  return { id, x, y, fixed }
}

function line(
  id: string,
  startPointId: string,
  endPointId: string,
): SketchLine {
  return { id, startPointId, endPointId }
}

function document(
  points: SketchPoint[],
  lines: SketchLine[],
  constraints: SketchConstraint[],
): SketchDocument {
  return {
    schemaVersion: 1,
    units: 'mm',
    points,
    lines,
    constraints,
  }
}

function createTestCases(): TestCase[] {
  return [
    {
      id: 'coincident',
      title: '一致拘束',
      sketch: document(
        [
          point('A', 10, 10, true),
          point('B', 20, 25),
        ],
        [],
        [
          {
            id: 'C1',
            kind: 'coincident',
            pointIds: ['A', 'B'],
          },
        ],
      ),
      expectedPoints: [
        { id: 'B', x: 10, y: 10 },
      ],
    },
    {
      id: 'horizontal',
      title: '水平拘束',
      sketch: document(
        [
          point('A', 0, 0, true),
          point('B', 16, 5),
        ],
        [line('L1', 'A', 'B')],
        [
          {
            id: 'C1',
            kind: 'horizontal',
            lineId: 'L1',
          },
          {
            id: 'C2',
            kind: 'coordinate-x',
            pointId: 'B',
            value: 20,
          },
        ],
      ),
      expectedPoints: [
        { id: 'B', x: 20, y: 0 },
      ],
    },
    {
      id: 'vertical',
      title: '垂直拘束',
      sketch: document(
        [
          point('A', 0, 0, true),
          point('B', 5, 16),
        ],
        [line('L1', 'A', 'B')],
        [
          {
            id: 'C1',
            kind: 'vertical',
            lineId: 'L1',
          },
          {
            id: 'C2',
            kind: 'coordinate-y',
            pointId: 'B',
            value: 20,
          },
        ],
      ),
      expectedPoints: [
        { id: 'B', x: 0, y: 20 },
      ],
    },
    {
      id: 'parallel',
      title: '平行拘束',
      sketch: document(
        [
          point('A', 0, 0, true),
          point('B', 20, 0, true),
          point('C', 0, 10, true),
          point('D', 16, 14),
        ],
        [
          line('L1', 'A', 'B'),
          line('L2', 'C', 'D'),
        ],
        [
          {
            id: 'C1',
            kind: 'parallel',
            lineIds: ['L1', 'L2'],
          },
          {
            id: 'C2',
            kind: 'coordinate-x',
            pointId: 'D',
            value: 20,
          },
        ],
      ),
      expectedPoints: [
        { id: 'D', x: 20, y: 10 },
      ],
    },
    {
      id: 'perpendicular',
      title: '直交拘束',
      sketch: document(
        [
          point('A', 0, 0, true),
          point('B', 20, 0, true),
          point('C', 10, 10, true),
          point('D', 14, 26),
        ],
        [
          line('L1', 'A', 'B'),
          line('L2', 'C', 'D'),
        ],
        [
          {
            id: 'C1',
            kind: 'perpendicular',
            lineIds: ['L1', 'L2'],
          },
          {
            id: 'C2',
            kind: 'coordinate-y',
            pointId: 'D',
            value: 30,
          },
        ],
      ),
      expectedPoints: [
        { id: 'D', x: 10, y: 30 },
      ],
    },
    {
      id: 'distance',
      title: '距離拘束',
      sketch: document(
        [
          point('A', 0, 0, true),
          point('B', 6, 7),
        ],
        [],
        [
          {
            id: 'C1',
            kind: 'distance',
            pointIds: ['A', 'B'],
            value: 5,
          },
          {
            id: 'C2',
            kind: 'coordinate-x',
            pointId: 'B',
            value: 3,
          },
        ],
      ),
      expectedPoints: [
        { id: 'B', x: 3, y: 4 },
      ],
    },
  ]
}

function runTestCases(
  wrapper: GcsWrapper,
  cases: TestCase[],
): BasicConstraintTestResult[] {
  const tolerance = 0.001

  return cases.map((test) => {
    const original = JSON.stringify(test.sketch)

    try {
      const result = solveSketchDocument(
        wrapper,
        test.sketch,
      )

      const inputUnchanged =
        original === JSON.stringify(test.sketch)

      let maxPositionError: number | null = null

      if (result.solvedSketch && test.expectedPoints.length > 0) {
        const points = new Map(
          result.solvedSketch.points.map(
            (point) => [point.id, point],
          ),
        )

        maxPositionError = 0

        for (const expected of test.expectedPoints) {
          const actual = points.get(expected.id)

          if (!actual) {
            maxPositionError = null
            break
          }

          maxPositionError = Math.max(
            maxPositionError,
            Math.hypot(
              actual.x - expected.x,
              actual.y - expected.y,
            ),
          )
        }
      }

      const expectedState =
        test.expectedState ?? 'fully-constrained'

      const expectedAccepted =
        test.expectedAccepted ?? true

      const expectedDof =
        test.expectedDegreesOfFreedom ??
        (expectedState === 'fully-constrained'
          ? 0
          : undefined)

      const diagnosticIds =
        expectedState === 'conflicting'
          ? result.conflictingConstraintIds
          : [
              ...result.redundantConstraintIds,
              ...result.partiallyRedundantConstraintIds,
            ]

      const diagnosticsPassed =
        !test.expectedDiagnosticIds ||
        diagnosticIds.some(
          (id) => test.expectedDiagnosticIds?.includes(id),
        )

      const positionPassed =
        test.expectedPoints.length === 0 ||
        (
          maxPositionError !== null &&
          maxPositionError <= tolerance
        )

      const passed =
        result.accepted === expectedAccepted &&
        result.state === expectedState &&
        (
          expectedDof === undefined ||
          result.degreesOfFreedom === expectedDof
        ) &&
        (
          expectedAccepted
            ? result.solvedSketch !== null &&
              result.validation?.passed === true
            : result.solvedSketch === null
        ) &&
        positionPassed &&
        diagnosticsPassed &&
        inputUnchanged

      return {
        id: test.id,
        title: test.title,
        passed,
        maxPositionError,
        inputUnchanged,
        expectedState,
        expectedAccepted,
        result,
        error: null,
      }
    } catch (error: unknown) {
      return {
        id: test.id,
        title: test.title,
        passed: false,
        maxPositionError: null,
        inputUnchanged:
          original === JSON.stringify(test.sketch),
        result: null,
        error:
          error instanceof Error
            ? error.message
            : String(error),
      }
    }
  })
}


export function runBasicConstraintTests(
  wrapper: GcsWrapper,
): BasicConstraintTestResult[] {
  return runTestCases(wrapper, createTestCases())
}

export function runDimensionConstraintTests(
  wrapper: GcsWrapper,
): BasicConstraintTestResult[] {
  const rectangle = document(
    [
      point('A', 0, 0, true),
      point('B', 35, 3),
      point('C', 36, 24),
      point('D', 2, 25),
    ],
    [
      line('AB', 'A', 'B'),
      line('BC', 'B', 'C'),
      line('CD', 'C', 'D'),
      line('DA', 'D', 'A'),
    ],
    [
      {
        id: 'H1',
        kind: 'horizontal',
        lineId: 'AB',
      },
      {
        id: 'H2',
        kind: 'horizontal',
        lineId: 'CD',
      },
      {
        id: 'V1',
        kind: 'vertical',
        lineId: 'BC',
      },
      {
        id: 'V2',
        kind: 'vertical',
        lineId: 'DA',
      },
      {
        id: 'width',
        kind: 'distance-x',
        pointIds: ['A', 'B'],
        value: 40,
      },
      {
        id: 'height',
        kind: 'distance-y',
        pointIds: ['B', 'C'],
        value: 30,
      },
    ],
  )

  const results = runTestCases(wrapper, [
    {
      id: 'signed-distance',
      title: '符号付き水平・垂直寸法',
      sketch: document(
        [
          point('A', 10, 20, true),
          point('B', 5, 15),
        ],
        [],
        [
          {
            id: 'DX',
            kind: 'distance-x',
            pointIds: ['A', 'B'],
            value: -4,
          },
          {
            id: 'DY',
            kind: 'distance-y',
            pointIds: ['A', 'B'],
            value: -7,
          },
        ],
      ),
      expectedPoints: [
        { id: 'A', x: 10, y: 20 },
        { id: 'B', x: 6, y: 13 },
      ],
    },
    {
      id: 'rectangle',
      title: '長方形の寸法拘束 40 × 30 mm',
      sketch: rectangle,
      expectedPoints: [
        { id: 'A', x: 0, y: 0 },
        { id: 'B', x: 40, y: 0 },
        { id: 'C', x: 40, y: 30 },
        { id: 'D', x: 0, y: 30 },
      ],
    },
  ])

  const rectangleResult = results.find(
    (result) => result.id === 'rectangle',
  )

  const solved = rectangleResult?.result?.solvedSketch

  if (!rectangleResult?.passed || !solved) {
    results.push({
      id: 'rectangle-recalculate',
      title: '寸法変更後の再計算',
      passed: false,
      maxPositionError: null,
      inputUnchanged: true,
      result: null,
      error: '変更前の長方形が未合格です。',
    })

    return results
  }

  const original = JSON.stringify(solved)

  const resized: SketchDocument = {
    ...solved,
    constraints: solved.constraints.map(
      (constraint) => {
        if (constraint.kind === 'distance-x' &&
            constraint.id === 'width') {
          return { ...constraint, value: 60 }
        }

        if (constraint.kind === 'distance-y' &&
            constraint.id === 'height') {
          return { ...constraint, value: 45 }
        }

        return { ...constraint }
      },
    ),
  }

  const resizedResults = runTestCases(wrapper, [
    {
      id: 'rectangle-recalculate',
      title: '寸法変更後の再計算 60 × 45 mm',
      sketch: resized,
      expectedPoints: [
        { id: 'A', x: 0, y: 0 },
        { id: 'B', x: 60, y: 0 },
        { id: 'C', x: 60, y: 45 },
        { id: 'D', x: 0, y: 45 },
      ],
    },
  ])

  for (const result of resizedResults) {
    result.inputUnchanged =
      result.inputUnchanged &&
      original === JSON.stringify(solved)

    result.passed =
      result.passed && result.inputUnchanged

    results.push(result)
  }

  return results
}


export function runDiagnosticConstraintTests(
  wrapper: GcsWrapper,
): BasicConstraintTestResult[] {
  function coordinateSketch(
    constraints: SketchConstraint[],
  ): SketchDocument {
    return document(
      [
        point('A', 0, 0, true),
        point('B', 12, 15),
      ],
      [],
      constraints,
    )
  }

  return runTestCases(wrapper, [
    {
      id: 'under-constrained',
      title: '部分拘束の検出',
      sketch: document(
        [
          point('A', 0, 0, true),
          point('B', 20, 5),
        ],
        [line('L1', 'A', 'B')],
        [
          {
            id: 'H1',
            kind: 'horizontal',
            lineId: 'L1',
          },
        ],
      ),
      expectedPoints: [],
      expectedState: 'under-constrained',
      expectedDegreesOfFreedom: 1,
    },
    {
      id: 'fully-constrained',
      title: '完全拘束の検出',
      sketch: coordinateSketch([
        {
          id: 'X1',
          kind: 'coordinate-x',
          pointId: 'B',
          value: 20,
        },
        {
          id: 'Y1',
          kind: 'coordinate-y',
          pointId: 'B',
          value: 30,
        },
      ]),
      expectedPoints: [
        { id: 'B', x: 20, y: 30 },
      ],
      expectedDegreesOfFreedom: 0,
    },
    {
      id: 'conflicting',
      title: '矛盾拘束の検出',
      sketch: coordinateSketch([
        {
          id: 'X1',
          kind: 'coordinate-x',
          pointId: 'B',
          value: 10,
        },
        {
          id: 'X2',
          kind: 'coordinate-x',
          pointId: 'B',
          value: 20,
        },
        {
          id: 'Y1',
          kind: 'coordinate-y',
          pointId: 'B',
          value: 30,
        },
      ]),
      expectedPoints: [],
      expectedState: 'conflicting',
      expectedAccepted: false,
      expectedDiagnosticIds: ['X1', 'X2'],
    },
    {
      id: 'redundant',
      title: '冗長拘束の検出',
      sketch: coordinateSketch([
        {
          id: 'X1',
          kind: 'coordinate-x',
          pointId: 'B',
          value: 20,
        },
        {
          id: 'X2',
          kind: 'coordinate-x',
          pointId: 'B',
          value: 20,
        },
        {
          id: 'Y1',
          kind: 'coordinate-y',
          pointId: 'B',
          value: 30,
        },
      ]),
      expectedPoints: [],
      expectedState: 'redundant',
      expectedAccepted: false,
      expectedDiagnosticIds: ['X1', 'X2'],
    },
    {
      id: 'recovery',
      title: '異常拘束後の正常計算',
      sketch: coordinateSketch([
        {
          id: 'X1',
          kind: 'coordinate-x',
          pointId: 'B',
          value: 35,
        },
        {
          id: 'Y1',
          kind: 'coordinate-y',
          pointId: 'B',
          value: 45,
        },
      ]),
      expectedPoints: [
        { id: 'B', x: 35, y: 45 },
      ],
      expectedDegreesOfFreedom: 0,
    },
  ])
}
