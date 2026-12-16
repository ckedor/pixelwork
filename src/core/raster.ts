// Shapes turned into pixels. Each function calls `plot` once or more for every pixel of the
// shape and knows nothing about images: the caller decides what plotting a pixel does.

import type { Color } from './color'
import type { PixelBuffer } from './pixels'

export type Plot = (x: number, y: number) => void

/** Bresenham: one pixel per step along the longer axis, every pixel touching the previous one. */
export function line(x0: number, y0: number, x1: number, y1: number, plot: Plot): void {
  const dx = Math.abs(x1 - x0)
  const dy = -Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  for (;;) {
    plot(x0, y0)
    if (x0 === x1 && y0 === y1) return
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x0 += sx
    }
    if (e2 <= dx) {
      err += dx
      y0 += sy
    }
  }
}

/** The rectangle with corners (x0, y0) and (x1, y1), both included. */
export function rectangle(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  filled: boolean,
  plot: Plot
): void {
  const left = Math.min(x0, x1)
  const right = Math.max(x0, x1)
  const top = Math.min(y0, y1)
  const bottom = Math.max(y0, y1)
  for (let y = top; y <= bottom; y++) {
    if (filled || y === top || y === bottom) {
      for (let x = left; x <= right; x++) plot(x, y)
    } else {
      plot(left, y)
      if (right !== left) plot(right, y)
    }
  }
}

/**
 * The ellipse that fits the rectangle with corners (x0, y0) and (x1, y1), touching all four
 * sides, for odd and even sizes alike. Alois Zingl's integer algorithm ("A Rasterizing Algorithm
 * for Drawing Curves", 2012): it walks the four quadrants at once, so the result is symmetric.
 */
export function ellipse(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  filled: boolean,
  plot: Plot
): void {
  const span = (from: number, to: number, y: number) => {
    if (filled) for (let x = from; x <= to; x++) plot(x, y)
    else {
      plot(from, y)
      plot(to, y)
    }
  }
  let a = Math.abs(x1 - x0)
  const b = Math.abs(y1 - y0)
  let b1 = b & 1
  let dx = 4 * (1 - a) * b * b
  let dy = 4 * (b1 + 1) * a * a
  let err = dx + dy + b1 * a * a
  if (x0 > x1) {
    x0 = x1
    x1 += a
  }
  if (y0 > y1) y0 = y1
  y0 += (b + 1) >> 1
  y1 = y0 - b1
  a = 8 * a * a
  b1 = 8 * b * b
  do {
    span(x0, x1, y0)
    span(x0, x1, y1)
    const e2 = 2 * err
    if (e2 <= dy) {
      y0++
      y1--
      err += dy += a
    }
    if (e2 >= dx || 2 * err > dy) {
      x0++
      x1--
      err += dx += b1
    }
  } while (x0 <= x1)
  // A flat ellipse (one or two pixels wide) stops before reaching its tips: finish them.
  while (y0 - y1 <= b) {
    span(x0 - 1, x1 + 1, y0++)
    span(x0 - 1, x1 + 1, y1--)
  }
}

/** A square brush of `size` pixels centred on (x, y); even sizes lean right and down. */
export function stamp(x: number, y: number, size: number, plot: Plot): void {
  const start = -Math.floor((size - 1) / 2)
  for (let dy = start; dy < start + size; dy++) {
    for (let dx = start; dx < start + size; dx++) plot(x + dx, y + dy)
  }
}

/**
 * Every pixel of `image` with the color at (x, y): those connected to it through their four
 * sides when `contiguous`, else all of them. `allowed` limits the area, e.g. to a selection.
 */
export function fillArea(
  image: PixelBuffer,
  x: number,
  y: number,
  contiguous: boolean,
  allowed: (x: number, y: number) => boolean,
  plot: Plot
): void {
  if (!image.contains(x, y) || !allowed(x, y)) return
  const { width, height, data } = image
  const target: Color = data[y * width + x]
  if (!contiguous) {
    for (let i = 0; i < data.length; i++) {
      const px = i % width
      const py = (i - px) / width
      if (data[i] === target && allowed(px, py)) plot(px, py)
    }
    return
  }
  const seen = new Uint8Array(width * height)
  const stack = [y * width + x]
  seen[stack[0]] = 1
  while (stack.length) {
    const i = stack.pop()!
    const px = i % width
    const py = (i - px) / width
    plot(px, py)
    const visit = (nx: number, ny: number) => {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) return
      const n = ny * width + nx
      if (seen[n] || data[n] !== target || !allowed(nx, ny)) return
      seen[n] = 1
      stack.push(n)
    }
    visit(px - 1, py)
    visit(px + 1, py)
    visit(px, py - 1)
    visit(px, py + 1)
  }
}
