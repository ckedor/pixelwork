import { over, TRANSPARENT, type Color } from './color'
import { PixelBuffer } from './pixels'
import type { Sprite } from './sprite'

/**
 * Pixels shown on a layer before they are written to it: a shape still being dragged, or a
 * selection being moved. Where `mask` is set, the pixel of `pixels` replaces the layer's pixel
 * (dx, dy) away from it, transparent ones included.
 */
export interface Floating {
  layerId: number
  pixels: PixelBuffer
  mask: Uint8Array
  dx: number
  dy: number
}

/** The image as seen: the visible layers, bottom to top, each at its opacity. */
export function flatten(sprite: Sprite, floating: Floating | null = null): PixelBuffer {
  const { width, height } = sprite
  const out = new PixelBuffer(width, height)
  const o = out.data
  for (const layer of sprite.layers) {
    if (!layer.visible || layer.opacity <= 0) continue
    let src = layer.pixels.data
    if (floating?.layerId === layer.id) {
      src = src.slice()
      const { pixels, mask, dx, dy } = floating
      for (let fy = 0; fy < height; fy++) {
        for (let fx = 0; fx < width; fx++) {
          const i = fy * width + fx
          const x = fx + dx
          const y = fy + dy
          if (mask[i] && x >= 0 && y >= 0 && x < width && y < height) {
            src[y * width + x] = pixels.data[i]
          }
        }
      }
    }
    for (let i = 0; i < o.length; i++) {
      const c = src[i]
      if (c >>> 24) o[i] = over(o[i], c, layer.opacity)
    }
  }
  return out
}

/** The color seen at one pixel. */
export function colorAt(sprite: Sprite, x: number, y: number): Color {
  let color = TRANSPARENT
  for (const layer of sprite.layers) {
    if (layer.visible) color = over(color, layer.pixels.get(x, y), layer.opacity)
  }
  return color
}
