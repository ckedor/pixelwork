// Everything the menus and the keyboard can do, in one list: a menu item shows the keys it
// answers to, and the keyboard finds commands by those same keys.

import type { Editor } from '@/editor/editor'
import { TOOL_ORDER, TOOLS } from '@/editor/tools'
import { openSprite, saveSprite } from '@/io/files'

/** What the commands can ask of the screen around the editor. */
export interface Actions {
  editor: Editor
  showDialog(dialog: 'new' | 'export'): void
}

export interface Command {
  label: string
  /** As shown and matched: modifiers first, e.g. "Ctrl+Shift+Z". */
  keys?: string[]
  run(actions: Actions): void
  enabled?(editor: Editor): boolean
}

export const MENUS: { name: string; commands: (Command | 'separator')[] }[] = [
  {
    name: 'File',
    commands: [
      { label: 'New sprite…', keys: ['Alt+N'], run: (a) => a.showDialog('new') },
      { label: 'Open…', keys: ['Ctrl+O'], run: (a) => void openSprite(a.editor) },
      { label: 'Save', keys: ['Ctrl+S'], run: (a) => void saveSprite(a.editor) },
      'separator',
      { label: 'Export PNG…', keys: ['Ctrl+E'], run: (a) => a.showDialog('export') },
    ],
  },
  {
    name: 'Edit',
    commands: [
      {
        label: 'Undo',
        keys: ['Ctrl+Z'],
        run: (a) => a.editor.undo(),
        enabled: (e) => e.history.canUndo,
      },
      {
        label: 'Redo',
        keys: ['Ctrl+Shift+Z', 'Ctrl+Y'],
        run: (a) => a.editor.redo(),
        enabled: (e) => e.history.canRedo,
      },
      'separator',
      { label: 'Cut', keys: ['Ctrl+X'], run: (a) => a.editor.cut() },
      { label: 'Copy', keys: ['Ctrl+C'], run: (a) => void a.editor.copy() },
      { label: 'Paste', keys: ['Ctrl+V'], run: (a) => a.editor.paste() },
      { label: 'Delete', keys: ['Delete', 'Backspace'], run: (a) => a.editor.deleteSelection() },
      'separator',
      { label: 'Select all', keys: ['Ctrl+A'], run: (a) => a.editor.selectAll() },
      {
        label: 'Deselect',
        keys: ['Ctrl+D'],
        run: (a) => a.editor.deselect(),
        enabled: (e) => e.selection !== null,
      },
    ],
  },
  {
    name: 'Layer',
    commands: [
      { label: 'New layer', keys: ['Shift+N'], run: (a) => a.editor.addLayer() },
      { label: 'Duplicate layer', run: (a) => a.editor.duplicateLayer() },
      {
        label: 'Delete layer',
        run: (a) => a.editor.deleteLayer(),
        enabled: (e) => e.sprite.layers.length > 1,
      },
      'separator',
      { label: 'Move layer up', run: (a) => a.editor.moveLayer(1) },
      { label: 'Move layer down', run: (a) => a.editor.moveLayer(-1) },
    ],
  },
  {
    name: 'View',
    commands: [
      { label: 'Zoom in', keys: ['+', '='], run: (a) => a.editor.zoomStep(1) },
      { label: 'Zoom out', keys: ['-'], run: (a) => a.editor.zoomStep(-1) },
      { label: 'Fit on screen', keys: ['0'], run: (a) => a.editor.fit() },
      { label: 'Actual size', keys: ['1'], run: (a) => a.editor.actualSize() },
      'separator',
      {
        label: 'Pixel grid',
        keys: ["Ctrl+'"],
        run: (a) => a.editor.setOption('grid', !a.editor.grid),
      },
    ],
  },
]

/** Keys that are not in a menu. */
const EXTRA: Command[] = [
  ...TOOL_ORDER.map((id) => ({
    label: TOOLS[id].name,
    keys: [TOOLS[id].key],
    run: (a: Actions) => a.editor.setTool(id),
  })),
  { label: 'Swap colors', keys: ['X'], run: (a) => a.editor.swapColors() },
  {
    label: 'Smaller brush',
    keys: ['['],
    run: (a) => a.editor.setBrushSize(a.editor.brushSize - 1),
  },
  { label: 'Bigger brush', keys: [']'], run: (a) => a.editor.setBrushSize(a.editor.brushSize + 1) },
  {
    label: 'Cancel',
    keys: ['Escape'],
    run: (a) => (a.editor.busy ? a.editor.cancelGesture() : a.editor.deselect()),
  },
]

const BY_KEYS = new Map<string, Command>()
for (const command of [...MENUS.flatMap((m) => m.commands), ...EXTRA]) {
  if (command === 'separator') continue
  for (const keys of command.keys ?? []) BY_KEYS.set(keys, command)
}

/** The key pressed, written as the commands write it. */
export function keysOf(event: KeyboardEvent): string {
  const key = event.key.length === 1 ? event.key.toUpperCase() : event.key
  // Symbols that need Shift on some keyboards ("+", "]") ignore it.
  const shift = event.shiftKey && /^[A-Z0-9]$|^[A-Z][a-z]+$/.test(key)
  return [
    event.ctrlKey || event.metaKey ? 'Ctrl' : '',
    shift ? 'Shift' : '',
    event.altKey ? 'Alt' : '',
    key,
  ]
    .filter(Boolean)
    .join('+')
}

/** Runs the command for a key press; true when there was one. */
export function runKey(event: KeyboardEvent, actions: Actions): boolean {
  const command = BY_KEYS.get(keysOf(event))
  if (!command || (command.enabled && !command.enabled(actions.editor))) return false
  command.run(actions)
  return true
}
