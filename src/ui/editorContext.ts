import { createContext, useContext, useSyncExternalStore } from 'react'
import type { Editor } from '@/editor/editor'

export const EditorContext = createContext<Editor | null>(null)

/** The editor, re-rendering the component whenever it changes. */
export function useEditor(): Editor {
  const editor = useContext(EditorContext)
  if (!editor) throw new Error('useEditor needs an EditorContext above it')
  useSyncExternalStore(editor.subscribe, () => editor.revision)
  return editor
}
