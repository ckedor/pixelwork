import { useState, type ReactNode } from 'react'
import { MAX_SIZE, validSize } from '@/core/sprite'
import { exportPng } from '@/io/files'
import { useEditor } from './editorContext'

function Dialog(props: {
  title: string
  children: ReactNode
  submit: string
  valid?: boolean
  onSubmit(): void
  onClose(): void
}) {
  return (
    <div
      className="backdrop"
      onPointerDown={(e) => e.target === e.currentTarget && props.onClose()}
    >
      <form
        className="dialog"
        onSubmit={(e) => {
          e.preventDefault()
          if (props.valid === false) return
          props.onSubmit()
          props.onClose()
        }}
        onKeyDown={(e) => e.key === 'Escape' && props.onClose()}
      >
        <h2>{props.title}</h2>
        {props.children}
        <div className="dialog-buttons">
          <button type="button" onClick={props.onClose}>
            Cancel
          </button>
          <button type="submit" className="primary-button" disabled={props.valid === false}>
            {props.submit}
          </button>
        </div>
      </form>
    </div>
  )
}

const PRESETS = [16, 32, 64, 128, 256]

export function NewSpriteDialog({ onClose }: { onClose(): void }) {
  const editor = useEditor()
  const [width, setWidth] = useState(String(editor.sprite.width))
  const [height, setHeight] = useState(String(editor.sprite.height))
  const valid = validSize(Number(width)) && validSize(Number(height))
  return (
    <Dialog
      title="New sprite"
      submit="Create"
      valid={valid}
      onSubmit={() => editor.newSprite(Number(width), Number(height))}
      onClose={onClose}
    >
      <div className="fields">
        <label>
          Width
          <input
            autoFocus
            type="number"
            min={1}
            max={MAX_SIZE}
            value={width}
            onChange={(e) => setWidth(e.target.value)}
          />
        </label>
        <label>
          Height
          <input
            type="number"
            min={1}
            max={MAX_SIZE}
            value={height}
            onChange={(e) => setHeight(e.target.value)}
          />
        </label>
      </div>
      <div className="presets">
        {PRESETS.map((size) => (
          <button
            key={size}
            type="button"
            onClick={() => {
              setWidth(String(size))
              setHeight(String(size))
            }}
          >
            {size}×{size}
          </button>
        ))}
      </div>
      {!valid && <p className="error">1 to {MAX_SIZE} pixels on each side</p>}
    </Dialog>
  )
}

const SCALES = [1, 2, 4, 8, 16]

export function ExportDialog({ onClose }: { onClose(): void }) {
  const editor = useEditor()
  const [scale, setScale] = useState(1)
  const { width, height } = editor.sprite
  return (
    <Dialog
      title="Export PNG"
      submit="Export"
      onSubmit={() => void exportPng(editor, scale)}
      onClose={onClose}
    >
      <div className="presets">
        {SCALES.map((s) => (
          <button
            key={s}
            type="button"
            className={s === scale ? 'selected' : ''}
            onClick={() => setScale(s)}
          >
            {s}×
          </button>
        ))}
      </div>
      <p className="muted">
        {width * scale}×{height * scale} pixels
      </p>
    </Dialog>
  )
}
