import { useEffect, useRef, useState } from 'react'
import type { Modifiers } from '@/editor/editor'
import { TOOLS } from '@/editor/tools'
import { useEditor } from './editorContext'

const BACKGROUND = '#6e727c'
const CHECKER = ['#f2f2f4', '#cfcfd4']

/** The checkerboard behind transparent pixels: a 16 × 16 tile of 8 × 8 squares, scaled when drawn. */
function checkerPattern(context: CanvasRenderingContext2D): CanvasPattern {
  const tile = new OffscreenCanvas(16, 16)
  const t = tile.getContext('2d')!
  t.fillStyle = CHECKER[0]
  t.fillRect(0, 0, 16, 16)
  t.fillStyle = CHECKER[1]
  t.fillRect(8, 0, 8, 8)
  t.fillRect(0, 8, 8, 8)
  return context.createPattern(tile, 'repeat')!
}

function modifiers(event: { shiftKey: boolean; altKey: boolean }): Modifiers {
  return { shift: event.shiftKey, alt: event.altKey }
}

/** The canvas the sprite is drawn on and the pointer is read from. */
export function Viewport() {
  const editor = useEditor()
  const wrapper = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [space, setSpace] = useState(false)
  const [panning, setPanning] = useState<{ x: number; y: number } | null>(null)

  // Draws in its own subscription, once per frame at most, not on React renders.
  useEffect(() => {
    const element = canvas.current!
    const context = element.getContext('2d')!
    const pattern = checkerPattern(context)
    const spriteCanvas = new OffscreenCanvas(1, 1)
    let shownRevision = -1
    let frame = 0

    const draw = () => {
      frame = 0
      const { viewport, view, sprite } = editor
      const dpr = window.devicePixelRatio || 1
      const width = Math.round(viewport.width * dpr)
      const height = Math.round(viewport.height * dpr)
      if (element.width !== width || element.height !== height) {
        element.width = width
        element.height = height
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      context.fillStyle = BACKGROUND
      context.fillRect(0, 0, viewport.width, viewport.height)

      const { zoom, x, y } = view
      const w = sprite.width * zoom
      const h = sprite.height * zoom
      // The squares are in sprite pixels, so they grow with the zoom: about 8 across the sprite,
      // a power of two so that they line up with the pixels.
      const side = Math.min(sprite.width, sprite.height)
      const square = Math.min(16, Math.max(1, 2 ** Math.floor(Math.log2(side / 8))))
      pattern.setTransform(new DOMMatrix().scale((square * zoom) / 8))
      context.save()
      context.translate(x, y)
      context.imageSmoothingEnabled = false
      context.fillStyle = pattern
      context.fillRect(0, 0, w, h)
      context.restore()

      if (shownRevision !== editor.imageRevision) {
        const image = editor.image()
        if (spriteCanvas.width !== image.width || spriteCanvas.height !== image.height) {
          spriteCanvas.width = image.width
          spriteCanvas.height = image.height
        }
        spriteCanvas.getContext('2d')!.putImageData(new ImageData(image.bytes(), image.width), 0, 0)
        shownRevision = editor.imageRevision
      }
      context.imageSmoothingEnabled = false
      context.drawImage(spriteCanvas, x, y, w, h)

      // A hairline between pixels once they are big enough to tell apart.
      if (editor.grid && zoom >= 8) {
        context.beginPath()
        const hair = 0.5 / dpr
        for (let i = 1; i < sprite.width; i++) {
          context.moveTo(x + i * zoom + hair, y)
          context.lineTo(x + i * zoom + hair, y + h)
        }
        for (let i = 1; i < sprite.height; i++) {
          context.moveTo(x, y + i * zoom + hair)
          context.lineTo(x + w, y + i * zoom + hair)
        }
        context.lineWidth = 1 / dpr
        context.strokeStyle = 'rgba(40, 40, 60, 0.16)'
        context.stroke()
      }
      context.lineWidth = 1
      context.strokeStyle = '#2b2d33'
      context.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1)

      const outline = (left: number, top: number, cols: number, rows: number, dashed: boolean) => {
        const rx = x + left * zoom + 0.5
        const ry = y + top * zoom + 0.5
        const rw = cols * zoom - 1
        const rh = rows * zoom - 1
        context.setLineDash([])
        context.strokeStyle = '#000'
        context.strokeRect(rx, ry, rw, rh)
        context.setLineDash(dashed ? [4, 4] : [])
        context.strokeStyle = '#fff'
        context.strokeRect(rx, ry, rw, rh)
        context.setLineDash([])
      }

      if (editor.selection) {
        const s = editor.selection
        outline(s.x, s.y, s.w, s.h, true)
      }
      // The brush's footprint under the pointer.
      if (editor.hover && TOOLS[editor.tool].options.includes('brush') && !editor.busy) {
        const size = editor.brushSize
        const start = -Math.floor((size - 1) / 2)
        outline(editor.hover.x + start, editor.hover.y + start, size, size, false)
      }
    }

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    schedule()
    const unsubscribe = editor.subscribe(schedule)

    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      editor.setViewport(Math.floor(width), Math.floor(height))
    })
    resize.observe(wrapper.current!)
    window.addEventListener('resize', schedule)

    return () => {
      unsubscribe()
      resize.disconnect()
      window.removeEventListener('resize', schedule)
      cancelAnimationFrame(frame)
    }
  }, [editor])

  // The wheel zooms around the pointer. It needs a listener that can prevent scrolling.
  useEffect(() => {
    const element = canvas.current!
    let pending = 0
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      pending += event.deltaY
      // A mouse wheel notch is about 100; a touchpad sends many small deltas.
      if (Math.abs(pending) < 40) return
      const box = element.getBoundingClientRect()
      editor.zoomStep(pending < 0 ? 1 : -1, {
        x: event.clientX - box.left,
        y: event.clientY - box.top,
      })
      pending = 0
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [editor])

  // Space held down pans, as the hand tool does.
  useEffect(() => {
    const typing = (event: KeyboardEvent) =>
      event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement
    const down = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || typing(event)) return
      event.preventDefault()
      setSpace(true)
    }
    const up = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return
      if (!typing(event)) event.preventDefault()
      setSpace(false)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  const local = (event: React.PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  const onPointerDown = (event: React.PointerEvent) => {
    canvas.current!.setPointerCapture(event.pointerId)
    if (event.button === 1 || space || editor.tool === 'hand') {
      setPanning({ x: event.clientX, y: event.clientY })
      return
    }
    if (event.button !== 0 && event.button !== 2) return
    const button = event.button === 2 ? 'secondary' : 'primary'
    editor.pointerDown(editor.toSprite(local(event)), button, modifiers(event))
  }

  const onPointerMove = (event: React.PointerEvent) => {
    if (panning) {
      editor.pan(event.clientX - panning.x, event.clientY - panning.y)
      setPanning({ x: event.clientX, y: event.clientY })
      return
    }
    editor.pointerMove(editor.toSprite(local(event)), modifiers(event))
  }

  const onPointerUp = () => {
    if (panning) setPanning(null)
    else editor.pointerUp()
  }

  const tool = TOOLS[editor.tool]
  const cursor = panning
    ? 'grabbing'
    : space || tool.id === 'hand'
      ? 'grab'
      : tool.id === 'move'
        ? 'move'
        : 'crosshair'

  return (
    <div className="viewport" ref={wrapper}>
      <canvas
        ref={canvas}
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => editor.pointerLeave()}
        onContextMenu={(event) => event.preventDefault()}
      />
    </div>
  )
}
