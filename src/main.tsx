import '@fontsource-variable/pixelify-sans'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Editor } from './editor/editor'
import { keepDraft, loadDraft } from './io/files'
import { App } from './ui/App'
import { EditorContext } from './ui/editorContext'
import './styles.css'

const editor = new Editor()
const draft = loadDraft()
if (draft) editor.load(draft.sprite, draft.name)
keepDraft(editor)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <EditorContext.Provider value={editor}>
      <App />
    </EditorContext.Provider>
  </StrictMode>
)
