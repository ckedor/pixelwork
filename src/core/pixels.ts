import { TRANSPARENT, type Color } from './color'

export interface Point {
  x: number
  y: number
}

/** A rectangle of whole pixels: (x, y) is its top-left pixel, w × h how many it covers. */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** The rectangle that has `a` and `b` as opposite corners, both included. */
export function rectFromCorners(a: Point, b: Point): Rect {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 }
}

export function intersect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.w, b.x + b.w)
  const bottom = Math.min(a.y + a.h, b.y + b.h)
  return right > x && bottom > y ? { x, y, w: right - x, h: bottom - y } : null
}

export function rectContains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h
}

/** A width × height image, one Color per pixel, row by row from the top-left. */
export class PixelBuffer {
  readonly data: Uint32Array

  constructor(
    readonly width: number,
    readonly height: number,
    data?: Uint32Array
  ) {
    this.data = data ?? new Uint32Array(width * height)
    if (this.data.length !== width * height) {
      throw new Error(`${this.data.length} pixels do not make a ${width}×${height} image`)
    }
  }

  /** Copies RGBA bytes, as ImageData or a PNG decoder gives them. */
  static fromBytes(width: number, height: number, bytes: ArrayLike<number>): PixelBuffer {
    const copy = new Uint8Array(width * height * 4)
    copy.set(bytes)
    return new PixelBuffer(width, height, new Uint32Array(copy.buffer))
  }

  contains(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height
  }

  get(x: number, y: number): Color {
    return this.contains(x, y) ? this.data[y * this.width + x] : TRANSPARENT
  }

  set(x: number, y: number, color: Color): void {
    if (this.contains(x, y)) this.data[y * this.width + x] = color
  }

  clone(): PixelBuffer {
    return new PixelBuffer(this.width, this.height, this.data.slice())
  }

  /** The pixels as RGBA bytes, without copying: what ImageData takes. */
  bytes(): Uint8ClampedArray<ArrayBuffer> {
    const { buffer, byteOffset, byteLength } = this.data
    return new Uint8ClampedArray(buffer as ArrayBuffer, byteOffset, byteLength)
  }
}
