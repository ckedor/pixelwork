import { describe, expect, it } from 'vitest'
import { rgba, TRANSPARENT } from '@/core/color'
import { createSprite } from '@/core/sprite'
import { Editor, type Button } from './editor'
import type { ToolId } from './tools'

const none = { shift: false, alt: false }
const red = rgba(255, 0, 0)
const blue = rgba(0, 0, 255)

function editor(width = 16, height = 16) {
  const ed = new Editor(createSprite(width, height))
  ed.primary = red
  ed.secondary = blue
  return ed
}

/** Presses at the first point, drags through the rest and releases; points are pixel centres. */
function drag(
  ed: Editor,
  tool: ToolId,
  points: [number, number][],
  button: Button = 'primary',
  mods = none
) {
  ed.setTool(tool)
  const [first, ...rest] = points.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }))
  ed.pointerDown(first, button, mods)
  for (const p of rest) ed.pointerMove(p, mods)
  ed.pointerUp()
}

/** The active layer as rows of '#' (red), 'b' (blue), '.' (transparent). */
function rows(ed: Editor): string[] {
  const { pixels } = ed.activeLayer
  return Array.from({ length: pixels.height }, (_, y) =>
    Array.from({ length: pixels.width }, (_, x) => {
      const c = pixels.get(x, y)
      return c === red ? '#' : c === blue ? 'b' : c === TRANSPARENT ? '.' : '?'
    }).join('')
  )
}

describe('pencil', () => {
  it('draws a connected stroke and undoes it in one step', () => {
    const ed = editor(6, 3)
    drag(ed, 'pencil', [
      [0, 0],
      [5, 2],
    ])
    expect(rows(ed)).toEqual(['##....', '..##..', '....##'])
    ed.undo()
    expect(rows(ed)).toEqual(['......', '......', '......'])
    ed.redo()
    expect(rows(ed)[1]).toBe('..##..')
  })

  it('paints the secondary color with the other button and a wider brush', () => {
    const ed = editor(4, 4)
    ed.setBrushSize(2)
    drag(ed, 'pencil', [[1, 1]], 'secondary')
    expect(rows(ed)).toEqual(['....', '.bb.', '.bb.', '....'])
  })

  it('stays inside the selection', () => {
    const ed = editor(5, 1)
    ed.selection = { x: 1, y: 0, w: 2, h: 1 }
    drag(ed, 'pencil', [
      [0, 0],
      [4, 0],
    ])
    expect(rows(ed)).toEqual(['.##..'])
  })

  it('refuses a hidden layer and says why', () => {
    const ed = editor(2, 2)
    ed.setLayerVisible(ed.activeLayerId, false)
    drag(ed, 'pencil', [[0, 0]])
    expect(rows(ed)).toEqual(['..', '..'])
    expect(ed.notice?.text).toBe('Layer 1 is hidden')
  })
})

describe('shapes', () => {
  it('show while dragging and are written only on release', () => {
    const ed = editor(5, 5)
    ed.setTool('rect')
    ed.pointerDown({ x: 0.5, y: 0.5 }, 'primary', none)
    ed.pointerMove({ x: 4.5, y: 4.5 }, none)
    expect(rows(ed).join('')).not.toContain('#')
    expect(ed.image().get(4, 4)).toBe(red)
    ed.pointerUp()
    expect(rows(ed)).toEqual(['#####', '#...#', '#...#', '#...#', '#####'])
    expect(ed.floating).toBeNull()
  })

  it('end where the pointer was released, not where it passed', () => {
    const ed = editor(6, 1)
    drag(ed, 'line', [
      [0, 0],
      [5, 0],
      [2, 0],
    ])
    expect(rows(ed)).toEqual(['###...'])
  })

  it('snap with shift: a line to 45°, a rectangle to a square', () => {
    const ed = editor(5, 5)
    const shift = { shift: true, alt: false }
    drag(
      ed,
      'line',
      [
        [0, 0],
        [4, 3],
      ],
      'primary',
      shift
    )
    expect(rows(ed)).toEqual(['#....', '.#...', '..#..', '...#.', '....#'])
    ed.undo()
    ed.setOption('filledShapes', true)
    drag(
      ed,
      'rect',
      [
        [0, 0],
        [1, 4],
      ],
      'primary',
      shift
    )
    expect(rows(ed)).toEqual(['#####', '#####', '#####', '#####', '#####'])
  })

  it('leave nothing behind when cancelled', () => {
    const ed = editor(4, 4)
    ed.setTool('ellipse')
    ed.pointerDown({ x: 0.5, y: 0.5 }, 'primary', none)
    ed.pointerMove({ x: 3.5, y: 3.5 }, none)
    ed.cancelGesture()
    expect(rows(ed).join('')).toBe('.'.repeat(16))
    expect(ed.history.canUndo).toBe(false)
  })
})

describe('fill', () => {
  it('fills the region clicked, in one undo step', () => {
    const ed = editor(4, 2)
    drag(
      ed,
      'pencil',
      [
        [1, 0],
        [1, 1],
      ],
      'secondary'
    )
    drag(ed, 'fill', [[0, 0]])
    expect(rows(ed)).toEqual(['#b..', '#b..'])
    ed.setOption('contiguous', false)
    ed.undo()
    drag(ed, 'fill', [[0, 0]])
    expect(rows(ed)).toEqual(['#b##', '#b##'])
  })
})

describe('picker', () => {
  it('takes the color seen, and alt turns any painting tool into it', () => {
    const ed = editor(2, 1)
    drag(ed, 'pencil', [[0, 0]], 'secondary')
    ed.primary = TRANSPARENT
    drag(ed, 'pencil', [[0, 0]], 'primary', { shift: false, alt: true })
    expect(ed.primary).toBe(blue)
    expect(ed.history.next).toBe('Pencil')
  })
})

describe('selection and move', () => {
  it('moves the selected pixels and the selection with them, as one step', () => {
    const ed = editor(5, 1)
    drag(ed, 'pencil', [
      [0, 0],
      [1, 0],
    ])
    drag(ed, 'select', [
      [0, 0],
      [1, 0],
    ])
    expect(ed.selection).toEqual({ x: 0, y: 0, w: 2, h: 1 })
    drag(ed, 'move', [
      [0, 0],
      [3, 0],
    ])
    expect(rows(ed)).toEqual(['...##'])
    expect(ed.selection).toEqual({ x: 3, y: 0, w: 2, h: 1 })
    ed.undo()
    expect(rows(ed)).toEqual(['##...'])
    expect(ed.selection).toEqual({ x: 0, y: 0, w: 2, h: 1 })
  })

  it('moves the whole layer with no selection, dropping what leaves the sprite', () => {
    const ed = editor(3, 1)
    drag(ed, 'pencil', [
      [0, 0],
      [2, 0],
    ])
    drag(ed, 'move', [
      [0, 0],
      [1, 0],
    ])
    expect(rows(ed)).toEqual(['.##'])
  })

  it('a click with the selection tool clears the selection', () => {
    const ed = editor(4, 4)
    ed.selectAll()
    drag(ed, 'select', [[2, 2]])
    expect(ed.selection).toBeNull()
  })

  it('cut and paste put the pixels back where they were, selected, ready to move', () => {
    const ed = editor(4, 1)
    drag(ed, 'pencil', [[1, 0]])
    ed.selection = { x: 1, y: 0, w: 1, h: 1 }
    ed.cut()
    expect(rows(ed)).toEqual(['....'])
    ed.deselect()
    ed.paste()
    expect(rows(ed)).toEqual(['.#..'])
    expect(ed.selection).toEqual({ x: 1, y: 0, w: 1, h: 1 })
    expect(ed.tool).toBe('move')
  })
})

describe('layers', () => {
  it('draw on the active one and undo adding and deleting', () => {
    const ed = editor(2, 1)
    drag(ed, 'pencil', [[0, 0]])
    ed.addLayer()
    expect(ed.sprite.layers.map((l) => l.name)).toEqual(['Layer 1', 'Layer 2'])
    drag(ed, 'pencil', [[1, 0]], 'secondary')
    expect(rows(ed)).toEqual(['.b'])
    expect(ed.image().get(0, 0)).toBe(red)
    ed.deleteLayer()
    expect(ed.sprite.layers).toHaveLength(1)
    ed.undo()
    expect(ed.activeLayer.name).toBe('Layer 2')
    expect(rows(ed)).toEqual(['.b'])
  })

  it('keep at least one', () => {
    const ed = editor(2, 2)
    ed.deleteLayer()
    expect(ed.sprite.layers).toHaveLength(1)
  })

  it('move up and down the stack', () => {
    const ed = editor(2, 2)
    ed.addLayer()
    ed.moveLayer(-1)
    expect(ed.sprite.layers.map((l) => l.name)).toEqual(['Layer 2', 'Layer 1'])
    ed.moveLayer(-1)
    expect(ed.sprite.layers.map((l) => l.name)).toEqual(['Layer 2', 'Layer 1'])
    ed.undo()
    expect(ed.sprite.layers.map((l) => l.name)).toEqual(['Layer 1', 'Layer 2'])
  })
})

describe('view', () => {
  it('fits the sprite and zooms around the pointer', () => {
    const ed = editor(32, 32)
    ed.setViewport(800, 600)
    expect(ed.view.zoom).toBe(16)
    const anchor = { x: 300, y: 200 }
    const before = ed.toSprite(anchor)
    ed.zoomStep(1, anchor)
    expect(ed.view.zoom).toBe(24)
    const after = ed.toSprite(anchor)
    expect(after.x).toBeCloseTo(before.x, 1)
    expect(after.y).toBeCloseTo(before.y, 1)
  })
})
