import { alpha, TRANSPARENT, type Color } from '@/core/color'
import { flatten, type Floating } from '@/core/compose'
import { History, PixelEdit, type Change } from '@/core/history'
import { intersect, PixelBuffer, rectContains, type Point, type Rect } from '@/core/pixels'
import { createLayer, createSprite, nextLayerName, type Layer, type Sprite } from '@/core/sprite'
import { TOOLS, type Gesture, type ToolId } from './tools'

export type Button = 'primary' | 'secondary'

export interface Modifiers {
  shift: boolean
  alt: boolean
}

/** Where the sprite sits on screen: its top-left corner, in CSS pixels, and pixels per sprite pixel. */
export interface View {
  zoom: number
  x: number
  y: number
}

export const ZOOMS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64]

/**
 * The editor's whole state and every action on it, with no React and no DOM: the screen calls
 * these methods and redraws when `subscribe` tells it something changed.
 */
export class Editor {
  sprite!: Sprite
  activeLayerId = 0
  fileName = 'untitled'

  tool: ToolId = 'pencil'
  primary: Color = TRANSPARENT
  secondary: Color = TRANSPARENT
  brushSize = 1
  filledShapes = false
  contiguous = true

  selection: Rect | null = null
  /** Pixels a gesture shows on a layer before writing them. */
  floating: Floating | null = null
  hover: Point | null = null

  view: View = { zoom: 8, x: 0, y: 0 }
  viewport = { width: 0, height: 0 }
  grid = true

  notice: { text: string; id: number } | null = null
  readonly history = new History()

  /** Goes up on every change, to redraw. */
  revision = 0
  /** Goes up when the image itself may have changed, to recompose it. */
  imageRevision = 0
  /** Goes up when the document changed in a way worth saving. */
  contentRevision = 0

  private gesture: Gesture | null = null
  private clipboard: { pixels: PixelBuffer; x: number; y: number } | null = null
  private listeners = new Set<() => void>()
  private composite: { revision: number; image: PixelBuffer } | null = null

  constructor(sprite = createSprite(64, 64)) {
    this.load(sprite, 'untitled')
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private changed(what: 'view' | 'image' | 'content' = 'view'): void {
    if (what !== 'view') this.imageRevision++
    if (what === 'content') this.contentRevision++
    this.revision++
    for (const listener of this.listeners) listener()
  }

  notify(text: string): void {
    this.notice = { text, id: (this.notice?.id ?? 0) + 1 }
    this.changed()
  }

  clearNotice(id: number): void {
    if (this.notice?.id !== id) return
    this.notice = null
    this.changed()
  }

  // --- document ---------------------------------------------------------------------------

  load(sprite: Sprite, fileName: string): void {
    this.gesture = null
    this.sprite = sprite
    this.fileName = fileName
    this.activeLayerId = sprite.layers.at(-1)!.id
    this.selection = null
    this.floating = null
    this.history.clear()
    this.primary = sprite.palette[0] ?? TRANSPARENT
    this.secondary = sprite.palette.at(-1) ?? TRANSPARENT
    this.fit()
    this.changed('content')
  }

  newSprite(width: number, height: number): void {
    this.load(createSprite(width, height), 'untitled')
  }

  /** The visible image, with whatever a gesture is showing. Kept until the image changes. */
  image(): PixelBuffer {
    if (this.composite?.revision !== this.imageRevision) {
      this.composite = { revision: this.imageRevision, image: flatten(this.sprite, this.floating) }
    }
    return this.composite.image
  }

  // --- layers -----------------------------------------------------------------------------

  get activeLayer(): Layer {
    return this.sprite.layers.find((l) => l.id === this.activeLayerId) ?? this.sprite.layers.at(-1)!
  }

  get busy(): boolean {
    return this.gesture !== null
  }

  selectLayer(id: number): void {
    if (this.busy) return
    this.activeLayerId = id
    this.changed()
  }

  addLayer(): void {
    const { width, height } = this.sprite
    this.insertLayer(createLayer(width, height, nextLayerName(this.sprite)), 'New layer')
  }

  duplicateLayer(): void {
    const source = this.activeLayer
    const copy = createLayer(
      this.sprite.width,
      this.sprite.height,
      `${source.name} copy`,
      source.pixels.clone()
    )
    copy.visible = source.visible
    copy.opacity = source.opacity
    this.insertLayer(copy, 'Duplicate layer')
  }

  private insertLayer(layer: Layer, label: string): void {
    if (this.busy) return
    const layers = this.sprite.layers
    const index = layers.indexOf(this.activeLayer) + 1
    const previous = this.activeLayerId
    this.apply({
      label,
      redo: () => {
        layers.splice(index, 0, layer)
        this.activeLayerId = layer.id
      },
      undo: () => {
        layers.splice(index, 1)
        this.activeLayerId = previous
      },
    })
  }

  deleteLayer(): void {
    const layers = this.sprite.layers
    if (this.busy) return
    if (layers.length === 1) return this.notify('A sprite needs at least one layer')
    const layer = this.activeLayer
    const index = layers.indexOf(layer)
    this.apply({
      label: 'Delete layer',
      redo: () => {
        layers.splice(index, 1)
        this.activeLayerId = layers[Math.max(0, index - 1)].id
      },
      undo: () => {
        layers.splice(index, 0, layer)
        this.activeLayerId = layer.id
      },
    })
  }

  /** Moves the active layer up (+1, towards the front) or down (-1). */
  moveLayer(direction: 1 | -1): void {
    const layers = this.sprite.layers
    const from = layers.indexOf(this.activeLayer)
    const to = from + direction
    if (this.busy || to < 0 || to >= layers.length) return
    const swap = () => ([layers[from], layers[to]] = [layers[to], layers[from]])
    this.apply({ label: 'Move layer', redo: swap, undo: swap })
  }

  setLayerVisible(id: number, visible: boolean): void {
    const layer = this.sprite.layers.find((l) => l.id === id)
    if (!layer || this.busy) return
    layer.visible = visible
    this.changed('content')
  }

  setLayerOpacity(id: number, opacity: number): void {
    const layer = this.sprite.layers.find((l) => l.id === id)
    if (!layer || this.busy) return
    layer.opacity = Math.min(1, Math.max(0, opacity))
    this.changed('content')
  }

  renameLayer(id: number, name: string): void {
    const layer = this.sprite.layers.find((l) => l.id === id)
    const trimmed = name.trim()
    if (!layer || !trimmed || trimmed === layer.name) return
    const before = layer.name
    this.apply({
      label: 'Rename layer',
      redo: () => (layer.name = trimmed),
      undo: () => (layer.name = before),
    })
  }

  // --- history ----------------------------------------------------------------------------

  /** Makes a change and records it. */
  apply(change: Change): void {
    change.redo()
    this.commit(change)
  }

  /** Records a change that has already been made. */
  commit(change: Change | null): void {
    if (change) this.history.push(change)
    this.changed('content')
  }

  undo(): void {
    if (this.busy) return
    const change = this.history.undo()
    if (change) this.notify(`Undid ${change.label.toLowerCase()}`)
    this.changed('content')
  }

  redo(): void {
    if (this.busy) return
    const change = this.history.redo()
    if (change) this.notify(`Redid ${change.label.toLowerCase()}`)
    this.changed('content')
  }

  // --- painting, for the tools -------------------------------------------------------------

  colorFor(button: Button): Color {
    return button === 'primary' ? this.primary : this.secondary
  }

  /** Whether a tool may change this pixel: inside the sprite and, if there is one, the selection. */
  canPaint(x: number, y: number): boolean {
    const inSprite = x >= 0 && y >= 0 && x < this.sprite.width && y < this.sprite.height
    return inSprite && (!this.selection || rectContains(this.selection, x, y))
  }

  /** The active layer, if it can be drawn on; says why not otherwise. */
  paintableLayer(): Layer | null {
    const layer = this.activeLayer
    if (layer.visible) return layer
    this.notify(`${layer.name} is hidden`)
    return null
  }

  /** Records a pixel edit along with the selection moving from `before` to where it is now. */
  commitWithSelection(change: Change | null, before: Rect | null): void {
    const after = this.selection
    if (!change && before === after) return this.commit(null)
    this.commit({
      label: change?.label ?? 'Select',
      undo: () => {
        change?.undo()
        this.selection = before
      },
      redo: () => {
        change?.redo()
        this.selection = after
      },
    })
  }

  // --- pointer ----------------------------------------------------------------------------

  /** `p` is in sprite pixels, fractions included; tools get the pixel it falls in. */
  pointerDown(p: Point, button: Button, mods: Modifiers): void {
    if (this.gesture) return
    const cell = { x: Math.floor(p.x), y: Math.floor(p.y) }
    this.hover = cell
    const tool = mods.alt && TOOLS[this.tool].paints ? TOOLS.picker : TOOLS[this.tool]
    this.gesture = tool.begin(this, cell, button, mods)
    this.changed('image')
  }

  pointerMove(p: Point, mods: Modifiers): void {
    const cell = { x: Math.floor(p.x), y: Math.floor(p.y) }
    const moved = cell.x !== this.hover?.x || cell.y !== this.hover?.y
    this.hover = cell
    if (!moved) return
    if (!this.gesture) return this.changed()
    this.gesture.move(cell, mods)
    this.changed('image')
  }

  pointerUp(): void {
    const gesture = this.gesture
    this.gesture = null
    gesture?.end()
    this.floating = null
    this.changed('image')
  }

  pointerLeave(): void {
    this.hover = null
    this.changed()
  }

  /** Esc: drops what the current gesture did. */
  cancelGesture(): void {
    const gesture = this.gesture
    if (!gesture) return
    this.gesture = null
    gesture.cancel()
    this.floating = null
    this.changed('image')
  }

  setTool(tool: ToolId): void {
    if (this.busy) return
    this.tool = tool
    this.changed()
  }

  setBrushSize(size: number): void {
    this.brushSize = Math.min(32, Math.max(1, Math.round(size)))
    this.changed()
  }

  setOption(option: 'filledShapes' | 'contiguous' | 'grid', value: boolean): void {
    this[option] = value
    this.changed()
  }

  // --- colors -----------------------------------------------------------------------------

  setColor(button: Button, color: Color): void {
    if (button === 'primary') this.primary = color
    else this.secondary = color
    this.changed()
  }

  swapColors(): void {
    ;[this.primary, this.secondary] = [this.secondary, this.primary]
    this.changed()
  }

  addToPalette(color: Color): void {
    if (this.sprite.palette.includes(color) || alpha(color) === 0) return
    this.sprite.palette.push(color)
    this.changed('content')
  }

  removeFromPalette(index: number): void {
    this.sprite.palette.splice(index, 1)
    this.changed('content')
  }

  // --- selection --------------------------------------------------------------------------

  selectAll(): void {
    if (this.busy) return
    const before = this.selection
    this.selection = { x: 0, y: 0, w: this.sprite.width, h: this.sprite.height }
    this.commitWithSelection(null, before)
  }

  deselect(): void {
    if (this.busy || !this.selection) return
    const before = this.selection
    this.selection = null
    this.commitWithSelection(null, before)
  }

  /** The part of the sprite the selection covers, or the whole sprite with no selection. */
  private area(): Rect | null {
    const whole = { x: 0, y: 0, w: this.sprite.width, h: this.sprite.height }
    return this.selection ? intersect(this.selection, whole) : whole
  }

  deleteSelection(label = 'Delete'): void {
    const area = this.area()
    const layer = this.paintableLayer()
    if (this.busy || !area || !layer) return
    const edit = new PixelEdit(layer.pixels)
    for (let y = area.y; y < area.y + area.h; y++) {
      for (let x = area.x; x < area.x + area.w; x++) edit.set(x, y, TRANSPARENT)
    }
    this.commit(edit.finish(label))
  }

  copy(): boolean {
    const area = this.area()
    if (this.busy || !area) return false
    const pixels = new PixelBuffer(area.w, area.h)
    const source = this.activeLayer.pixels
    for (let y = 0; y < area.h; y++) {
      for (let x = 0; x < area.w; x++) pixels.set(x, y, source.get(area.x + x, area.y + y))
    }
    this.clipboard = { pixels, x: area.x, y: area.y }
    this.notify(`Copied ${area.w}×${area.h}`)
    return true
  }

  cut(): void {
    if (this.copy()) this.deleteSelection('Cut')
  }

  /** Puts the copied pixels back where they came from, selected, and picks the move tool. */
  paste(): void {
    const clip = this.clipboard
    const layer = this.paintableLayer()
    if (this.busy || !clip || !layer) return
    const { width, height } = clip.pixels
    // Somewhere it shows, if the sprite has changed size since the copy.
    const x = clip.x + width <= this.sprite.width ? clip.x : 0
    const y = clip.y + height <= this.sprite.height ? clip.y : 0
    const edit = new PixelEdit(layer.pixels)
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const color = clip.pixels.get(px, py)
        if (alpha(color)) edit.set(x + px, y + py, color)
      }
    }
    const before = this.selection
    this.selection = { x, y, w: width, h: height }
    this.tool = 'move'
    this.commitWithSelection(edit.finish('Paste'), before)
  }

  // --- view -------------------------------------------------------------------------------

  setViewport(width: number, height: number): void {
    const first = this.viewport.width === 0
    this.viewport = { width, height }
    if (first) this.fit()
    this.changed()
  }

  /** The biggest zoom that shows the whole sprite, centred. */
  fit(): void {
    const { width, height } = this.viewport
    if (!width) return
    const margin = 48
    const fits = ZOOMS.filter(
      (z) => this.sprite.width * z <= width - margin && this.sprite.height * z <= height - margin
    )
    this.centre(fits.at(-1) ?? 1)
  }

  actualSize(): void {
    this.centre(1)
  }

  private centre(zoom: number): void {
    const { width, height } = this.viewport
    this.view = {
      zoom,
      x: Math.round((width - this.sprite.width * zoom) / 2),
      y: Math.round((height - this.sprite.height * zoom) / 2),
    }
    this.changed()
  }

  /** Changes the zoom keeping the sprite point under `anchor` (screen pixels) where it is. */
  zoomTo(zoom: number, anchor?: Point): void {
    const at = anchor ?? { x: this.viewport.width / 2, y: this.viewport.height / 2 }
    const { view } = this
    const sx = (at.x - view.x) / view.zoom
    const sy = (at.y - view.y) / view.zoom
    this.view = { zoom, x: Math.round(at.x - sx * zoom), y: Math.round(at.y - sy * zoom) }
    this.changed()
  }

  /** The next zoom level in or out. */
  zoomStep(direction: 1 | -1, anchor?: Point): void {
    const current = this.view.zoom
    const next = direction > 0 ? ZOOMS.find((z) => z > current) : ZOOMS.findLast((z) => z < current)
    if (next) this.zoomTo(next, anchor)
  }

  pan(dx: number, dy: number): void {
    this.view = { ...this.view, x: this.view.x + dx, y: this.view.y + dy }
    this.changed()
  }

  /** A screen point (CSS pixels, relative to the viewport) in sprite pixels. */
  toSprite(screen: Point): Point {
    const { zoom, x, y } = this.view
    return { x: (screen.x - x) / zoom, y: (screen.y - y) / zoom }
  }
}
