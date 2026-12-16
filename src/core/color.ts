/**
 * A color packed in one number as 0xAABBGGRR. That is the byte order of ImageData on a
 * little-endian machine, so a Uint32Array over an image's bytes reads and writes whole pixels.
 */
export type Color = number

export const TRANSPARENT: Color = 0

export function rgba(r: number, g: number, b: number, a = 255): Color {
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0
}

export function channels(color: Color): [number, number, number, number] {
  return [color & 0xff, (color >>> 8) & 0xff, (color >>> 16) & 0xff, color >>> 24]
}

export function alpha(color: Color): number {
  return color >>> 24
}

export function toHex(color: Color): string {
  const [r, g, b, a] = channels(color)
  const hex = (n: number) => n.toString(16).padStart(2, '0')
  return `#${hex(r)}${hex(g)}${hex(b)}${a === 255 ? '' : hex(a)}`
}

/** Reads #rgb, #rgba, #rrggbb and #rrggbbaa. */
export function fromHex(text: string): Color {
  let hex = text.trim().replace(/^#/, '')
  if (hex.length === 3 || hex.length === 4) hex = [...hex].map((c) => c + c).join('')
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) throw new Error(`Not a color: ${text}`)
  const byte = (i: number) => parseInt(hex.slice(i, i + 2), 16)
  return rgba(byte(0), byte(2), byte(4), hex.length === 8 ? byte(6) : 255)
}

/** `top` painted over `bottom` (source-over), with `top`'s alpha scaled by `opacity`. */
export function over(bottom: Color, top: Color, opacity = 1): Color {
  const ta = (alpha(top) / 255) * opacity
  if (ta <= 0) return bottom
  if (ta >= 1) return top
  const ba = alpha(bottom) / 255
  const a = ta + ba * (1 - ta)
  const mix = (shift: number) => {
    const t = (top >>> shift) & 0xff
    const b = (bottom >>> shift) & 0xff
    return Math.round((t * ta + b * ba * (1 - ta)) / a)
  }
  return rgba(mix(0), mix(8), mix(16), Math.round(a * 255))
}
