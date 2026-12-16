import { describe, expect, it } from 'vitest'
import { rgba } from './color'
import { PixelBuffer } from './pixels'
import { ellipse, fillArea, line, rectangle, stamp } from './raster'

/** The shape's pixels as a set of "x,y", and how many times plot was called for each. */
function collect(draw: (plot: (x: number, y: number) => void) => void) {
  const pixels = new Set<string>()
  draw((x, y) => pixels.add(`${x},${y}`))
  return pixels
}

/** The shape drawn on a grid, '#' per pixel, to compare whole shapes at a glance. */
function picture(width: number, height: number, pixels: Set<string>): string[] {
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => (pixels.has(`${x},${y}`) ? '#' : '.')).join('')
  )
}

describe('line', () => {
  it('goes from one end to the other, one pixel per step on the longer axis', () => {
    for (const [x1, y1] of [
      [7, 3],
      [-5, 9],
      [0, -6],
      [4, 4],
      [-8, -2],
    ]) {
      const points: [number, number][] = []
      line(0, 0, x1, y1, (x, y) => points.push([x, y]))
      expect(points[0]).toEqual([0, 0])
      expect(points.at(-1)).toEqual([x1, y1])
      expect(points).toHaveLength(Math.max(Math.abs(x1), Math.abs(y1)) + 1)
      for (let i = 1; i < points.length; i++) {
        const step = Math.max(
          Math.abs(points[i][0] - points[i - 1][0]),
          Math.abs(points[i][1] - points[i - 1][1])
        )
        expect(step).toBe(1)
      }
    }
  })

  it('is a single pixel when both ends are the same', () => {
    expect(collect((plot) => line(3, 4, 3, 4, plot))).toEqual(new Set(['3,4']))
  })
})

describe('rectangle', () => {
  it('draws the outline, or every pixel when filled, whichever corner it starts from', () => {
    expect(
      picture(
        5,
        4,
        collect((plot) => rectangle(4, 3, 0, 0, false, plot))
      )
    ).toEqual(['#####', '#...#', '#...#', '#####'])
    expect(collect((plot) => rectangle(0, 0, 4, 3, true, plot)).size).toBe(20)
  })
})

describe('ellipse', () => {
  it('touches every side of its box and is symmetric, for odd and even sizes', () => {
    for (let w = 1; w <= 24; w++) {
      for (let h = 1; h <= 24; h += 3) {
        const pixels = collect((plot) => ellipse(0, 0, w - 1, h - 1, false, plot))
        const xs = [...pixels].map((p) => Number(p.split(',')[0]))
        const ys = [...pixels].map((p) => Number(p.split(',')[1]))
        expect([Math.min(...xs), Math.max(...xs)]).toEqual([0, w - 1])
        expect([Math.min(...ys), Math.max(...ys)]).toEqual([0, h - 1])
        for (const p of pixels) {
          const [x, y] = p.split(',').map(Number)
          expect(pixels.has(`${w - 1 - x},${y}`)).toBe(true)
          expect(pixels.has(`${x},${h - 1 - y}`)).toBe(true)
        }
      }
    }
  })

  it('draws a round circle', () => {
    expect(
      picture(
        7,
        7,
        collect((plot) => ellipse(0, 0, 6, 6, false, plot))
      )
    ).toEqual(['..###..', '.#...#.', '#.....#', '#.....#', '#.....#', '.#...#.', '..###..'])
  })

  it('filled, covers the outline and everything inside it', () => {
    const outline = collect((plot) => ellipse(0, 0, 9, 6, false, plot))
    const filled = collect((plot) => ellipse(0, 0, 9, 6, true, plot))
    for (const p of outline) expect(filled.has(p)).toBe(true)
    for (let y = 0; y < 7; y++) {
      const row = [...filled].filter((p) => p.endsWith(`,${y}`)).map((p) => Number(p.split(',')[0]))
      expect(row.length).toBe(Math.max(...row) - Math.min(...row) + 1)
    }
  })
})

describe('stamp', () => {
  it('covers size × size pixels around the point', () => {
    expect(collect((plot) => stamp(5, 5, 1, plot))).toEqual(new Set(['5,5']))
    expect(collect((plot) => stamp(5, 5, 2, plot))).toEqual(new Set(['5,5', '6,5', '5,6', '6,6']))
    const three = collect((plot) => stamp(5, 5, 3, plot))
    expect(three.size).toBe(9)
    expect(three.has('4,4') && three.has('6,6')).toBe(true)
  })
})

describe('fillArea', () => {
  const red = rgba(255, 0, 0)
  // A wall down column 2 splits the image in two.
  const walled = () => {
    const image = new PixelBuffer(5, 3)
    for (let y = 0; y < 3; y++) image.set(2, y, red)
    return image
  }

  it('stops at other colors when contiguous', () => {
    const filled = collect((plot) => fillArea(walled(), 0, 0, true, () => true, plot))
    expect(filled).toEqual(new Set(['0,0', '1,0', '0,1', '1,1', '0,2', '1,2']))
  })

  it('takes every pixel of the color when not', () => {
    expect(collect((plot) => fillArea(walled(), 0, 0, false, () => true, plot)).size).toBe(12)
  })

  it('stays inside what is allowed', () => {
    const filled = collect((plot) => fillArea(walled(), 0, 0, true, (_x, y) => y < 2, plot))
    expect(filled).toEqual(new Set(['0,0', '1,0', '0,1', '1,1']))
  })

  it('does nothing outside the image', () => {
    expect(collect((plot) => fillArea(walled(), 9, 0, true, () => true, plot)).size).toBe(0)
  })
})
