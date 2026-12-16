import { useEffect } from 'react'
import { useEditor } from './editorContext'

export function StatusBar() {
  const editor = useEditor()
  const { hover, sprite, view, selection, notice } = editor

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => editor.clearNotice(notice.id), 3500)
    return () => clearTimeout(timer)
  }, [editor, notice])

  const inside =
    hover && hover.x >= 0 && hover.y >= 0 && hover.x < sprite.width && hover.y < sprite.height
  return (
    <footer className="statusbar">
      <span className="status-cell">{inside ? `${hover.x}, ${hover.y}` : '–'}</span>
      <span className="status-cell">
        {sprite.width}×{sprite.height}
      </span>
      <span className="status-cell">{view.zoom * 100}%</span>
      {selection && (
        <span className="status-cell">
          Selection {selection.w}×{selection.h}
        </span>
      )}
      <span className="status-cell">{editor.activeLayer.name}</span>
      <span className="notice">{notice?.text}</span>
    </footer>
  )
}
