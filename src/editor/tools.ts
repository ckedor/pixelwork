// The tools. Each one turns a press, a drag and a release on the sprite into a change. A new
// tool is a new entry in TOOLS: the toolbar, the shortcuts and the options bar read from there.

import { alpha, TRANSPARENT, type Color } from '@/core/color'
import { colorAt } from '@/core/compose'
import { PixelEdit } from '@/core/history'
import { intersect, PixelBuffer, type Point, type Rect } from '@/core/pixels'
import { ellipse, fillArea, line, rectangle, stamp, type Plot } from '@/core/raster'
import type { Button, Editor, Modifiers } from './editor'

export type ToolId =
  | 'pencil'
  | 'eraser'
  | 'fill'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'picker'
  | 'select'
  | 'move'
  | 'hand'

/** What a tool does from the press on: it gets every pixel the pointer enters, then the release. */
export interface Gesture {
  move(p: Point, mods: Modifiers): void
  end(): void
  /** Takes back whatever the gesture did so far. */
  cancel(): void
}

export interface Tool {
  id: ToolId
  name: string
  /** The key that picks it. */
  key: string
  /** Alt turns it into the picker while pressed. */
  paints: boolean
  /** Which options the options bar shows for it. */
  options: ('brush' | 'filled' | 'contiguous')[]
  /** Null when the press does nothing more (a click tool, or nothing to do). */
  begin(editor: Editor, p: Point, button: Button, mods: Modifiers): Gesture | null
}

/** Pencil and eraser: paints the brush along the pointer's path. */
function freehand(editor: Editor, p: Point, color: Color, label: string): Gesture | null {
  const layer = editor.paintableLayer()
  if (!layer) return null
  const edit = new PixelEdit(layer.pixels)
  const brush: Plot = (x, y) =>
    stamp(x, y, editor.brushSize, (bx, by) => {
      if (editor.canPaint(bx, by)) edit.set(bx, by, color)
    })
  brush(p.x, p.y)
  let last = p
  return {
    move(q) {
      line(last.x, last.y, q.x, q.y, brush)
      last = q
    },
    end: () => editor.commit(edit.finish(label)),
    cancel: () => edit.revert(),
  }
}

/**
 * Line, rectangle and ellipse: the shape from the press to the pointer, shown floating over the
 * layer while dragging and written to it on release.
 */
function shape(
  editor: Editor,
  start: Point,
  button: Button,
  label: string,
  draw: (a: Point, b: Point, plot: Plot) => void,
  constrain: (a: Point, b: Point) => Point
): Gesture | null {
  const layer = editor.paintableLayer()
  if (!layer) return null
  const { width, height } = editor.sprite
  const color = editor.colorFor(button)
  const pixels = new PixelBuffer(width, height)
  const mask = new Uint8Array(width * height)
  const render = (end: Point, mods: Modifiers) => {
    mask.fill(0)
    const b = mods.shift ? constrain(start, end) : end
    draw(start, b, (x, y) => {
      if (!editor.canPaint(x, y)) return
      pixels.set(x, y, color)
      mask[y * width + x] = 1
    })
    editor.floating = { layerId: layer.id, pixels, mask, dx: 0, dy: 0 }
  }
  render(start, { shift: false, alt: false })
  return {
    move: render,
    end() {
      const edit = new PixelEdit(layer.pixels)
      for (let i = 0; i < mask.length; i++) {
        if (mask[i]) edit.set(i % width, Math.floor(i / width), color)
      }
      editor.commit(edit.finish(label))
    },
    cancel() {},
  }
}

/** Shift on a rectangle or ellipse: a square or circle, as wide as the drag's longer side. */
function square(a: Point, b: Point): Point {
  const side = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))
  return { x: a.x + side * Math.sign(b.x - a.x || 1), y: a.y + side * Math.sign(b.y - a.y || 1) }
}

/** Shift on a line: horizontal, vertical or at 45°, whichever is nearest. */
function snapAngle(a: Point, b: Point): Point {
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (Math.abs(dx) > 2 * Math.abs(dy)) return { x: b.x, y: a.y }
  if (Math.abs(dy) > 2 * Math.abs(dx)) return { x: a.x, y: b.y }
  const d = Math.max(Math.abs(dx), Math.abs(dy))
  return { x: a.x + d * Math.sign(dx), y: a.y + d * Math.sign(dy) }
}

/** The brush along a shape's outline, so the brush size thickens it. */
function outlined(editor: Editor, plot: Plot): Plot {
  return (x, y) => stamp(x, y, editor.brushSize, plot)
}

export const TOOLS: Record<ToolId, Tool> = {
  pencil: {
    id: 'pencil',
    name: 'Pencil',
    key: 'B',
    paints: true,
    options: ['brush'],
    begin: (editor, p, button) => freehand(editor, p, editor.colorFor(button), 'Pencil'),
  },
  eraser: {
    id: 'eraser',
    name: 'Eraser',
    key: 'E',
    paints: true,
    options: ['brush'],
    begin: (editor, p) => freehand(editor, p, TRANSPARENT, 'Eraser'),
  },
  fill: {
    id: 'fill',
    name: 'Fill',
    key: 'G',
    paints: true,
    options: ['contiguous'],
    begin(editor, p, button) {
      const layer = editor.paintableLayer()
      if (!layer) return null
      const edit = new PixelEdit(layer.pixels)
      const color = editor.colorFor(button)
      const allowed = (x: number, y: number) => editor.canPaint(x, y)
      fillArea(layer.pixels, p.x, p.y, editor.contiguous, allowed, (x, y) => edit.set(x, y, color))
      editor.commit(edit.finish('Fill'))
      return null
    },
  },
  line: {
    id: 'line',
    name: 'Line',
    key: 'L',
    paints: true,
    options: ['brush'],
    begin: (editor, p, button) =>
      shape(
        editor,
        p,
        button,
        'Line',
        (a, b, plot) => line(a.x, a.y, b.x, b.y, outlined(editor, plot)),
        snapAngle
      ),
  },
  rect: {
    id: 'rect',
    name: 'Rectangle',
    key: 'U',
    paints: true,
    options: ['brush', 'filled'],
    begin: (editor, p, button) =>
      shape(
        editor,
        p,
        button,
        'Rectangle',
        (a, b, plot) => {
          const filled = editor.filledShapes
          rectangle(a.x, a.y, b.x, b.y, filled, filled ? plot : outlined(editor, plot))
        },
        square
      ),
  },
  ellipse: {
    id: 'ellipse',
    name: 'Ellipse',
    key: 'O',
    paints: true,
    options: ['brush', 'filled'],
    begin: (editor, p, button) =>
      shape(
        editor,
        p,
        button,
        'Ellipse',
        (a, b, plot) => {
          const filled = editor.filledShapes
          ellipse(a.x, a.y, b.x, b.y, filled, filled ? plot : outlined(editor, plot))
        },
        square
      ),
  },
  picker: {
    id: 'picker',
    name: 'Color picker',
    key: 'I',
    paints: false,
    options: [],
    begin(editor, p, button) {
      const pick = (q: Point) => {
        const { width, height } = editor.sprite
        if (q.x >= 0 && q.y >= 0 && q.x < width && q.y < height) {
          editor.setColor(button, colorAt(editor.sprite, q.x, q.y))
        }
      }
      pick(p)
      return { move: pick, end() {}, cancel() {} }
    },
  },
  select: {
    id: 'select',
    name: 'Rectangular selection',
    key: 'M',
    paints: false,
    options: [],
    begin(editor, p) {
      const before = editor.selection
      const { width, height } = editor.sprite
      const clamp = (q: Point) => ({
        x: Math.min(width - 1, Math.max(0, q.x)),
        y: Math.min(height - 1, Math.max(0, q.y)),
      })
      const start = clamp(p)
      let dragged = false
      editor.selection = null
      return {
        move(q) {
          const end = clamp(q)
          dragged ||= end.x !== start.x || end.y !== start.y
          editor.selection = {
            x: Math.min(start.x, end.x),
            y: Math.min(start.y, end.y),
            w: Math.abs(end.x - start.x) + 1,
            h: Math.abs(end.y - start.y) + 1,
          }
        },
        // A click without a drag only clears the selection.
        end: () => {
          if (!dragged) editor.selection = null
          editor.commitWithSelection(null, before)
        },
        cancel: () => (editor.selection = before),
      }
    },
  },
  move: {
    id: 'move',
    name: 'Move',
    key: 'V',
    paints: false,
    options: [],
    begin(editor, p) {
      const layer = editor.paintableLayer()
      if (!layer) return null
      const { width, height } = editor.sprite
      const before = editor.selection
      const whole: Rect = { x: 0, y: 0, w: width, h: height }
      const area = before ? intersect(before, whole) : whole
      if (!area) return null
      // Lift the area's pixels off the layer; they float until the release puts them down.
      const edit = new PixelEdit(layer.pixels)
      const pixels = new PixelBuffer(width, height)
      const mask = new Uint8Array(width * height)
      for (let y = area.y; y < area.y + area.h; y++) {
        for (let x = area.x; x < area.x + area.w; x++) {
          const color = layer.pixels.get(x, y)
          if (!alpha(color)) continue
          pixels.set(x, y, color)
          mask[y * width + x] = 1
          edit.set(x, y, TRANSPARENT)
        }
      }
      const floating = { layerId: layer.id, pixels, mask, dx: 0, dy: 0 }
      editor.floating = floating
      return {
        move(q) {
          floating.dx = q.x - p.x
          floating.dy = q.y - p.y
          editor.floating = floating
          if (before)
            editor.selection = { ...before, x: before.x + floating.dx, y: before.y + floating.dy }
        },
        end() {
          for (let i = 0; i < mask.length; i++) {
            if (!mask[i]) continue
            const x = (i % width) + floating.dx
            const y = Math.floor(i / width) + floating.dy
            edit.set(x, y, pixels.data[i])
          }
          editor.commitWithSelection(edit.finish('Move'), before)
        },
        cancel() {
          edit.revert()
          editor.selection = before
        },
      }
    },
  },
  hand: {
    id: 'hand',
    name: 'Hand',
    key: 'H',
    paints: false,
    options: [],
    // The screen pans: it knows screen pixels, the editor only sprite pixels.
    begin: () => null,
  },
}

export const TOOL_ORDER: ToolId[] = [
  'pencil',
  'eraser',
  'fill',
  'line',
  'rect',
  'ellipse',
  'picker',
  'select',
  'move',
  'hand',
]
