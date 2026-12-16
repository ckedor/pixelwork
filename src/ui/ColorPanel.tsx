import { useRef } from 'react'
import { alpha, fromHex, toHex, type Color } from '@/core/color'
import type { Button } from '@/editor/editor'
import { useEditor } from './editorContext'

/** A swatch's background: the color, over a checkerboard when it is (partly) transparent. */
function swatch(color: Color): React.CSSProperties {
  return alpha(color) === 255
    ? { background: toHex(color) }
    : { background: `linear-gradient(${toHex(color)}, ${toHex(color)}), var(--checker)` }
}

export function ColorPanel() {
  const editor = useEditor()
  const pickers = {
    primary: useRef<HTMLInputElement>(null),
    secondary: useRef<HTMLInputElement>(null),
  }
  const { palette } = editor.sprite

  const picker = (button: Button) => (
    <input
      ref={pickers[button]}
      type="color"
      className="hidden-input"
      value={toHex(editor.colorFor(button)).slice(0, 7)}
      onChange={(e) => editor.setColor(button, fromHex(e.target.value))}
    />
  )

  return (
    <section className="panel">
      <header>Color</header>
      <div className="colors">
        <div className="current">
          <button
            className="swatch secondary"
            style={swatch(editor.secondary)}
            title={`Secondary ${toHex(editor.secondary)}: right button`}
            onClick={() => pickers.secondary.current?.click()}
          />
          <button
            className="swatch primary"
            style={swatch(editor.primary)}
            title={`Primary ${toHex(editor.primary)}: left button`}
            onClick={() => pickers.primary.current?.click()}
          />
          {picker('primary')}
          {picker('secondary')}
        </div>
        <button className="icon-button" title="Swap colors (X)" onClick={() => editor.swapColors()}>
          ⇄
        </button>
        <code className="hex">{toHex(editor.primary)}</code>
      </div>
      <div className="palette">
        {palette.map((color, i) => (
          <button
            key={`${i}-${color}`}
            className={
              'palette-color' +
              (color === editor.primary ? ' is-primary' : '') +
              (color === editor.secondary ? ' is-secondary' : '')
            }
            style={swatch(color)}
            title={toHex(color)}
            onClick={() => editor.setColor('primary', color)}
            onContextMenu={(e) => {
              e.preventDefault()
              editor.setColor('secondary', color)
            }}
          />
        ))}
      </div>
      <div className="row-buttons">
        <button
          title="Add the primary color to the palette"
          disabled={palette.includes(editor.primary) || alpha(editor.primary) === 0}
          onClick={() => editor.addToPalette(editor.primary)}
        >
          + Add
        </button>
        <button
          title="Take the primary color out of the palette"
          disabled={!palette.includes(editor.primary)}
          onClick={() => editor.removeFromPalette(palette.indexOf(editor.primary))}
        >
          − Remove
        </button>
      </div>
    </section>
  )
}
