// The .pixelwork file: JSON with each layer's RGBA bytes in base64. `version` lets a later
// format read the files written by this one.

import { fromHex, toHex } from './color'
import { PixelBuffer } from './pixels'
import { createLayer, validSize, type Sprite } from './sprite'

export const EXTENSION = '.pixelwork'
const VERSION = 1

interface PixelworkFile {
  format: 'pixelwork'
  version: number
  width: number
  height: number
  palette: string[]
  layers: { name: string; visible: boolean; opacity: number; pixels: string }[]
}

export function serialize(sprite: Sprite): string {
  const file: PixelworkFile = {
    format: 'pixelwork',
    version: VERSION,
    width: sprite.width,
    height: sprite.height,
    palette: sprite.palette.map(toHex),
    layers: sprite.layers.map((layer) => ({
      name: layer.name,
      visible: layer.visible,
      opacity: layer.opacity,
      pixels: toBase64(new Uint8Array(layer.pixels.bytes())),
    })),
  }
  return JSON.stringify(file)
}

export function deserialize(text: string): Sprite {
  let file: PixelworkFile
  try {
    file = JSON.parse(text)
  } catch {
    throw new Error('Not a Pixelwork file')
  }
  if (file?.format !== 'pixelwork') throw new Error('Not a Pixelwork file')
  if (file.version > VERSION) throw new Error('Made by a newer version of Pixelwork')
  const { width, height } = file
  if (!validSize(width) || !validSize(height)) throw new Error('The file has an invalid size')
  if (!file.layers?.length) throw new Error('The file has no layers')
  const layers = file.layers.map((saved) => {
    const bytes = fromBase64(saved.pixels)
    if (bytes.length !== width * height * 4) throw new Error(`Layer "${saved.name}" is damaged`)
    const layer = createLayer(
      width,
      height,
      saved.name,
      PixelBuffer.fromBytes(width, height, bytes)
    )
    layer.visible = saved.visible !== false
    layer.opacity = Math.min(1, Math.max(0, Number(saved.opacity ?? 1)))
    return layer
  })
  return { width, height, layers, palette: (file.palette ?? []).map(fromHex) }
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
