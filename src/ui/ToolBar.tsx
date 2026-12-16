import { TOOL_ORDER, TOOLS } from '@/editor/tools'
import { useEditor } from './editorContext'
import { PixelIcon } from './PixelIcon'

export function ToolBar() {
  const editor = useEditor()
  return (
    <div className="toolbar" role="toolbar">
      {TOOL_ORDER.map((id) => (
        <button
          key={id}
          className={editor.tool === id ? 'tool active' : 'tool'}
          title={`${TOOLS[id].name} (${TOOLS[id].key})`}
          aria-label={TOOLS[id].name}
          onClick={() => editor.setTool(id)}
        >
          <PixelIcon name={id} />
        </button>
      ))}
    </div>
  )
}

export function OptionsBar() {
  const editor = useEditor()
  const tool = TOOLS[editor.tool]
  return (
    <div className="options">
      <span className="options-tool">{tool.name}</span>
      {tool.options.includes('brush') && (
        <label title="Brush size ([ and ])">
          Size
          <input
            type="range"
            min={1}
            max={32}
            value={editor.brushSize}
            onChange={(e) => editor.setBrushSize(Number(e.target.value))}
          />
          <input
            type="number"
            className="number"
            min={1}
            max={32}
            value={editor.brushSize}
            onChange={(e) => editor.setBrushSize(Number(e.target.value) || 1)}
          />
        </label>
      )}
      {tool.options.includes('filled') && (
        <label>
          <input
            type="checkbox"
            checked={editor.filledShapes}
            onChange={(e) => editor.setOption('filledShapes', e.target.checked)}
          />
          Filled
        </label>
      )}
      {tool.options.includes('contiguous') && (
        <label>
          <input
            type="checkbox"
            checked={editor.contiguous}
            onChange={(e) => editor.setOption('contiguous', e.target.checked)}
          />
          Contiguous
        </label>
      )}
      <label className="options-right">
        <input
          type="checkbox"
          checked={editor.grid}
          onChange={(e) => editor.setOption('grid', e.target.checked)}
        />
        Grid
      </label>
    </div>
  )
}
