import { useState } from 'react'
import { useEditor } from './editorContext'
import { PixelIcon } from './PixelIcon'

export function LayersPanel() {
  const editor = useEditor()
  const [renaming, setRenaming] = useState<number | null>(null)
  const layers = [...editor.sprite.layers].reverse()
  const active = editor.activeLayer

  return (
    <section className="panel layers">
      <header>Layers</header>
      <ul>
        {layers.map((layer) => (
          <li
            key={layer.id}
            className={layer.id === active.id ? 'layer active' : 'layer'}
            onClick={() => editor.selectLayer(layer.id)}
            onDoubleClick={() => setRenaming(layer.id)}
          >
            <button
              className={layer.visible ? 'eye' : 'eye off'}
              title={layer.visible ? 'Hide' : 'Show'}
              onClick={(e) => {
                e.stopPropagation()
                editor.setLayerVisible(layer.id, !layer.visible)
              }}
            >
              <PixelIcon name="eye" size={18} />
            </button>
            {renaming === layer.id ? (
              <input
                autoFocus
                defaultValue={layer.name}
                onBlur={(e) => {
                  editor.renameLayer(layer.id, e.target.value)
                  setRenaming(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                  if (e.key === 'Escape') setRenaming(null)
                }}
              />
            ) : (
              <span className="layer-name" title="Double-click to rename">
                {layer.name}
              </span>
            )}
            {layer.opacity < 1 && (
              <span className="layer-opacity">{Math.round(layer.opacity * 100)}%</span>
            )}
          </li>
        ))}
      </ul>
      <label className="opacity" title="Opacity of the active layer">
        Opacity
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(active.opacity * 100)}
          onChange={(e) => editor.setLayerOpacity(active.id, Number(e.target.value) / 100)}
        />
        <span>{Math.round(active.opacity * 100)}%</span>
      </label>
      <div className="row-buttons">
        <button title="New layer (Shift+N)" onClick={() => editor.addLayer()}>
          +
        </button>
        <button title="Duplicate layer" onClick={() => editor.duplicateLayer()}>
          ⧉
        </button>
        <button title="Move layer up" onClick={() => editor.moveLayer(1)}>
          ▲
        </button>
        <button title="Move layer down" onClick={() => editor.moveLayer(-1)}>
          ▼
        </button>
        <button
          title="Delete layer"
          disabled={editor.sprite.layers.length === 1}
          onClick={() => editor.deleteLayer()}
        >
          ✕
        </button>
      </div>
    </section>
  )
}
