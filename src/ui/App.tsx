import { useEffect, useMemo, useState } from 'react'
import { runKey, type Actions } from './commands'
import { ColorPanel } from './ColorPanel'
import { ExportDialog, NewSpriteDialog } from './Dialogs'
import { useEditor } from './editorContext'
import { LayersPanel } from './LayersPanel'
import { MenuBar } from './MenuBar'
import { Preview } from './Preview'
import { StatusBar } from './StatusBar'
import { OptionsBar, ToolBar } from './ToolBar'
import { Viewport } from './Viewport'

export function App() {
  const editor = useEditor()
  const [dialog, setDialog] = useState<'new' | 'export' | null>(null)
  const actions: Actions = useMemo(() => ({ editor, showDialog: setDialog }), [editor])

  useEffect(() => {
    if (dialog) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (target.matches('input:not([type=checkbox]):not([type=range]), textarea')) return
      if (runKey(event, actions)) event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [actions, dialog])

  useEffect(() => {
    document.title = `${editor.fileName} · Pixelwork`
  }, [editor.fileName])

  return (
    <div className="app">
      <MenuBar actions={actions} />
      <OptionsBar />
      <ToolBar />
      <Viewport />
      <aside className="side">
        <ColorPanel />
        <Preview />
        <LayersPanel />
      </aside>
      <StatusBar />
      {dialog === 'new' && <NewSpriteDialog onClose={() => setDialog(null)} />}
      {dialog === 'export' && <ExportDialog onClose={() => setDialog(null)} />}
    </div>
  )
}
