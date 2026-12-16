import { useEffect, useRef } from 'react'
import { useEditor } from './editorContext'

const BOX = { width: 224, height: 128 }

/** The sprite at the biggest whole scale that fits the box, as it will look exported. */
export function Preview() {
  const editor = useEditor()
  const canvas = useRef<HTMLCanvasElement>(null)
  const { width, height } = editor.sprite
  const scale = Math.max(
    1,
    Math.min(Math.floor(BOX.width / width), Math.floor(BOX.height / height))
  )
  const imageRevision = editor.imageRevision

  useEffect(() => {
    const image = editor.image()
    const source = new OffscreenCanvas(image.width, image.height)
    source.getContext('2d')!.putImageData(new ImageData(image.bytes(), image.width), 0, 0)
    const context = canvas.current!.getContext('2d')!
    context.imageSmoothingEnabled = false
    context.clearRect(0, 0, canvas.current!.width, canvas.current!.height)
    context.drawImage(source, 0, 0, image.width * scale, image.height * scale)
  }, [editor, imageRevision, scale])

  return (
    <section className="panel">
      <header>Preview</header>
      <div className="preview" style={{ height: BOX.height + 16 }}>
        <canvas
          ref={canvas}
          width={width * scale}
          height={height * scale}
          style={{ maxWidth: '100%', maxHeight: '100%' }}
        />
      </div>
    </section>
  )
}
