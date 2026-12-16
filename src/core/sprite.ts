import { fromHex, type Color } from './color'
import { PixelBuffer } from './pixels'

export interface Layer {
  id: number
  name: string
  visible: boolean
  /** 0 to 1. */
  opacity: number
  pixels: PixelBuffer
}

/** The document being drawn: a stack of same-size layers, bottom first, and its palette. */
export interface Sprite {
  width: number
  height: number
  layers: Layer[]
  palette: Color[]
}

export const MAX_SIZE = 1024

// Ramps of dark to light for skin, foliage, water, stone and so on, plus greys.
// prettier-ignore
export const DEFAULT_PALETTE: Color[] = [
  '#0d0b14', '#2b2633', '#4f4a57', '#7d7787', '#b3adb8', '#ebe6ef', '#ffffff', '#3d1c2c',
  '#7a2e3b', '#c4473f', '#ee8a4f', '#f7c873', '#fff1b0', '#1f3d2b', '#2f6b3a', '#58a33f',
  '#a3d35c', '#16324a', '#24628c', '#3b9fcf', '#8fd9ef', '#3a2350', '#6b3d8f', '#a464c4',
  '#e3a6e0', '#4a2a1c', '#82502c', '#b98048', '#e0b58a', '#5c1f3d', '#b03a5b', '#f06d8a',
].map(fromHex)

let lastLayerId = 0

export function createLayer(
  width: number,
  height: number,
  name: string,
  pixels?: PixelBuffer
): Layer {
  return {
    id: ++lastLayerId,
    name,
    visible: true,
    opacity: 1,
    pixels: pixels ?? new PixelBuffer(width, height),
  }
}

export function createSprite(width: number, height: number, palette = DEFAULT_PALETTE): Sprite {
  if (!validSize(width) || !validSize(height)) {
    throw new Error(`A sprite is 1 to ${MAX_SIZE} pixels on each side`)
  }
  return { width, height, layers: [createLayer(width, height, 'Layer 1')], palette: [...palette] }
}

export function validSize(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= MAX_SIZE
}

/** "Layer N" with N one past the highest number already used that way. */
export function nextLayerName(sprite: Sprite): string {
  const used = sprite.layers.map((l) => Number(/^Layer (\d+)$/.exec(l.name)?.[1] ?? 0))
  return `Layer ${Math.max(0, ...used) + 1}`
}
