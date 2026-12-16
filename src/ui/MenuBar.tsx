import { useEffect, useRef, useState } from 'react'
import { MENUS, type Actions } from './commands'
import { useEditor } from './editorContext'

export function MenuBar({ actions }: { actions: Actions }) {
  const editor = useEditor()
  const [open, setOpen] = useState<string | null>(null)
  const bar = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => {
      if (!bar.current?.contains(event.target as Node)) setOpen(null)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open])

  return (
    <nav className="menubar" ref={bar}>
      <span className="logo">Pixelwork</span>
      {MENUS.map((menu) => (
        <div key={menu.name} className="menu">
          <button
            className={open === menu.name ? 'menu-title open' : 'menu-title'}
            onClick={() => setOpen(open === menu.name ? null : menu.name)}
            onPointerEnter={() => open && setOpen(menu.name)}
          >
            {menu.name}
          </button>
          {open === menu.name && (
            <div className="menu-items" role="menu">
              {menu.commands.map((command, i) =>
                command === 'separator' ? (
                  <hr key={i} />
                ) : (
                  <button
                    key={command.label}
                    role="menuitem"
                    disabled={command.enabled ? !command.enabled(editor) : false}
                    onClick={() => {
                      setOpen(null)
                      command.run(actions)
                    }}
                  >
                    <span>{command.label}</span>
                    <kbd>{command.keys?.[0]}</kbd>
                  </button>
                )
              )}
            </div>
          )}
        </div>
      ))}
      <span className="file-name">{editor.fileName}</span>
    </nav>
  )
}
