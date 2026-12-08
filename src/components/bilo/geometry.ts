/*
 * Small geometry helpers for BILO's organic shapes: soft tubes (arms and legs) that taper and bend
 * along a curve, shaded as cylinders by strokes that follow the same curve.
 */

export type Point = readonly [number, number]

/** The direction the light falls towards (from the top left, slightly in front). */
const SHADOW_DIRECTION: Point = [0.55, 0.83]

function quadratic(start: Point, control: Point, end: Point, t: number): Point {
  const u = 1 - t
  return [
    u * u * start[0] + 2 * u * t * control[0] + t * t * end[0],
    u * u * start[1] + 2 * u * t * control[1] + t * t * end[1],
  ]
}

function tangent(start: Point, control: Point, end: Point, t: number): Point {
  const dx = 2 * (1 - t) * (control[0] - start[0]) + 2 * t * (end[0] - control[0])
  const dy = 2 * (1 - t) * (control[1] - start[1]) + 2 * t * (end[1] - control[1])
  const length = Math.hypot(dx, dy) || 1
  return [dx / length, dy / length]
}

const round = (value: number) => Math.round(value * 10) / 10

/** A smooth path through the points (Catmull-Rom as cubic Béziers). */
export function smoothPath(points: readonly Point[], closed = false): string {
  const count = points.length
  if (count < 2) return ''
  const at = (index: number): Point => {
    if (closed) return points[(index + count) % count] as Point
    return points[Math.max(0, Math.min(count - 1, index))] as Point
  }
  const first = at(0)
  let d = `M${round(first[0])} ${round(first[1])}`
  const segments = closed ? count : count - 1
  for (let index = 0; index < segments; index += 1) {
    const p0 = at(index - 1)
    const p1 = at(index)
    const p2 = at(index + 1)
    const p3 = at(index + 2)
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += `C${round(c1[0])} ${round(c1[1])} ${round(c2[0])} ${round(c2[1])} ${round(p2[0])} ${round(p2[1])}`
  }
  return closed ? `${d}Z` : d
}

export interface Tube {
  /** The closed outline. */
  outline: string
  /**
   * An open path along the tube, offset across it: -0.5 is the lit edge, 0.5 the shadow edge.
   * `from` and `to` (0–1) trim it along the length.
   */
  along: (offset: number, from?: number, to?: number) => string
  /** The tube's width at the end, and the end point and direction (degrees, 0 = down). */
  endWidth: number
  end: Point
  endAngle: number
}

/**
 * A soft tube along a quadratic curve from `start` (through `control`) to `end`, tapering from
 * `startWidth` to `endWidth`. Its "shadow side" is the side facing away from the light.
 */
export function tube(
  start: Point,
  control: Point,
  end: Point,
  startWidth: number,
  endWidth: number,
  samples = 9,
): Tube {
  const middle = tangent(start, control, end, 0.5)
  // The normal pointing to the shadow side.
  const sign = -middle[1] * SHADOW_DIRECTION[0] + middle[0] * SHADOW_DIRECTION[1] >= 0 ? 1 : -1
  const frame = (t: number) => {
    const point = quadratic(start, control, end, t)
    const [tx, ty] = tangent(start, control, end, t)
    const normal: Point = [-ty * sign, tx * sign]
    const width = startWidth + (endWidth - startWidth) * t
    return { point, normal, width }
  }
  const offsetPoint = (t: number, offset: number): Point => {
    const { point, normal, width } = frame(t)
    return [point[0] + normal[0] * width * offset, point[1] + normal[1] * width * offset]
  }
  const steps = Array.from({ length: samples }, (_, index) => index / (samples - 1))
  const shadowSide = steps.map((t) => offsetPoint(t, 0.5))
  const litSide = steps.map((t) => offsetPoint(t, -0.5)).reverse()
  const [ex, ey] = tangent(start, control, end, 1)
  return {
    outline: smoothPath([...shadowSide, ...litSide], true),
    along: (offset, from = 0.08, to = 0.92) => {
      const count = Math.max(3, Math.round(samples * (to - from)) + 1)
      const points = Array.from({ length: count }, (_, index) =>
        offsetPoint(from + ((to - from) * index) / (count - 1), offset),
      )
      return smoothPath(points)
    },
    endWidth,
    end,
    endAngle: (Math.atan2(ey, ex) * 180) / Math.PI - 90,
  }
}
