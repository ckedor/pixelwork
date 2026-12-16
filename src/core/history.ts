import type { Color } from './color'
import type { PixelBuffer } from './pixels'

/** Something done to the sprite that can be taken back and done again. */
export interface Change {
  label: string
  undo(): void
  redo(): void
}

export class History {
  private done: Change[] = []
  private undone: Change[] = []

  constructor(private readonly limit = 200) {}

  get canUndo(): boolean {
    return this.done.length > 0
  }

  get canRedo(): boolean {
    return this.undone.length > 0
  }

  /** The label of what the next undo would take back. */
  get next(): string | undefined {
    return this.done.at(-1)?.label
  }

  /** Records a change that has already been made. */
  push(change: Change): void {
    this.done.push(change)
    this.undone = []
    if (this.done.length > this.limit) this.done.shift()
  }

  undo(): Change | undefined {
    const change = this.done.pop()
    if (!change) return undefined
    change.undo()
    this.undone.push(change)
    return change
  }

  redo(): Change | undefined {
    const change = this.undone.pop()
    if (!change) return undefined
    change.redo()
    this.done.push(change)
    return change
  }

  clear(): void {
    this.done = []
    this.undone = []
  }
}

/**
 * Pixels being changed on one image. It writes straight to the image, so the result shows at
 * once, and keeps each pixel as it was the first time it was touched, so that however many
 * times a stroke passes over a pixel, the whole stroke undoes in one step.
 */
export class PixelEdit {
  private readonly before = new Map<number, Color>()

  constructor(readonly image: PixelBuffer) {}

  set(x: number, y: number, color: Color): void {
    if (!this.image.contains(x, y)) return
    const i = y * this.image.width + x
    if (!this.before.has(i)) this.before.set(i, this.image.data[i])
    this.image.data[i] = color
  }

  /** Puts every touched pixel back as it was. */
  revert(): void {
    for (const [i, color] of this.before) this.image.data[i] = color
    this.before.clear()
  }

  /** The change to keep in the history, or null when no pixel ended up different. */
  finish(label: string): Change | null {
    const indices: number[] = []
    const was: number[] = []
    const now: number[] = []
    for (const [i, color] of this.before) {
      if (this.image.data[i] === color) continue
      indices.push(i)
      was.push(color)
      now.push(this.image.data[i])
    }
    if (!indices.length) return null
    const { data } = this.image
    const write = (colors: number[]) => indices.forEach((i, k) => (data[i] = colors[k]))
    return { label, undo: () => write(was), redo: () => write(now) }
  }
}
