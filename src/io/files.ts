// Files in and out of the browser: open and save dialogs, PNG reading and writing, and the
// draft kept in the browser so that a reload loses nothing.

import { deserialize, EXTENSION, serialize } from '@/core/file'
import { PixelBuffer } from '@/core/pixels'
import { createLayer, DEFAULT_PALETTE, MAX_SIZE, type Sprite } from '@/core/sprite'
import type { Editor } from '@/editor/editor'

type SaveFilePicker = (options: {
  suggestedName?: string
  types?: { description: string; accept: Record<string, string[]> }[]
}) => Promise<FileSystemFileHandle>

/**
 * Saves through the browser's save dialog where there is one (Chrome), else as a download.
 * The name it was saved under, or null if the dialog was cancelled.
 */
export async function saveBlob(
  blob: Blob,
  suggestedName: string,
  type: { description: string; mime: string; extension: string }
): Promise<string | null> {
  const picker = (window as unknown as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker
  if (picker) {
    try {
      const handle = await picker({
        suggestedName,
        types: [{ description: type.description, accept: { [type.mime]: [type.extension] } }],
      })
      const writable = await handle.createWritable()
      await writable.write(blob)
      await writable.close()
      return handle.name
    } catch (error) {
      if ((error as DOMException).name === 'AbortError') return null
      throw error
    }
  }
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: url, download: suggestedName })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return suggestedName
}

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept })
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })
}

/** A .pixelwork file, or a PNG as a sprite with one layer. */
export async function readSprite(file: File): Promise<Sprite> {
  if (!/\.png$/i.test(file.name) && file.type !== 'image/png') return deserialize(await file.text())
  const bitmap = await createImageBitmap(file)
  const { width, height } = bitmap
  if (width > MAX_SIZE || height > MAX_SIZE) {
    throw new Error(`The image is ${width}×${height}; a sprite is at most ${MAX_SIZE}×${MAX_SIZE}`)
  }
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')!
  context.drawImage(bitmap, 0, 0)
  const pixels = PixelBuffer.fromBytes(
    width,
    height,
    context.getImageData(0, 0, width, height).data
  )
  const layer = createLayer(width, height, 'Layer 1', pixels)
  return { width, height, layers: [layer], palette: [...DEFAULT_PALETTE] }
}

export function pngBlob(image: PixelBuffer, scale: number): Promise<Blob> {
  const source = new OffscreenCanvas(image.width, image.height)
  source.getContext('2d')!.putImageData(new ImageData(image.bytes(), image.width), 0, 0)
  const canvas = new OffscreenCanvas(image.width * scale, image.height * scale)
  const context = canvas.getContext('2d')!
  context.imageSmoothingEnabled = false
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas.convertToBlob({ type: 'image/png' })
}

/** The file name without its extension, as the editor shows it. */
export function baseName(name: string): string {
  return name.replace(/\.(pixelwork|png)$/i, '')
}

export async function openSprite(editor: Editor): Promise<void> {
  const file = await pickFile(`${EXTENSION},.png,image/png`)
  if (!file) return
  try {
    editor.load(await readSprite(file), baseName(file.name))
    editor.notify(`Opened ${file.name}`)
  } catch (error) {
    editor.notify(`Could not open ${file.name}: ${(error as Error).message}`)
  }
}

export async function saveSprite(editor: Editor): Promise<void> {
  const blob = new Blob([serialize(editor.sprite)], { type: 'application/json' })
  const name = await saveBlob(blob, `${editor.fileName}${EXTENSION}`, {
    description: 'Pixelwork sprite',
    mime: 'application/json',
    extension: EXTENSION,
  })
  if (!name) return
  editor.fileName = baseName(name)
  editor.notify(`Saved ${name}`)
}

export async function exportPng(editor: Editor, scale: number): Promise<void> {
  const name = await saveBlob(await pngBlob(editor.image(), scale), `${editor.fileName}.png`, {
    description: 'PNG image',
    mime: 'image/png',
    extension: '.png',
  })
  if (name) editor.notify(`Exported ${name}`)
}

const DRAFT_KEY = 'pixelwork.draft'

export function loadDraft(): { sprite: Sprite; name: string } | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const { name, file } = JSON.parse(raw)
    return { sprite: deserialize(file), name }
  } catch {
    return null
  }
}

/** Keeps the sprite in the browser a moment after each change. */
export function keepDraft(editor: Editor): () => void {
  let kept = editor.contentRevision
  let timer: ReturnType<typeof setTimeout> | undefined
  const schedule = () => {
    timer = setTimeout(() => {
      timer = undefined
      // Halfway through a gesture the layer may hold lifted pixels: wait for it to end.
      if (editor.busy) return schedule()
      kept = editor.contentRevision
      try {
        const draft = { name: editor.fileName, file: serialize(editor.sprite) }
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
      } catch {
        editor.notify('The sprite is too big to keep in the browser: save it to a file')
      }
    }, 400)
  }
  return editor.subscribe(() => {
    if (editor.contentRevision !== kept && timer === undefined) schedule()
  })
}
