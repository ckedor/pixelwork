# Pixelwork

A pixel art editor that runs in the browser: layers, a palette, the usual drawing tools,
undo, and files you can save, open and export as PNG. No server: it is a React page over a
plain TypeScript editor.

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # vitest: rasterization, history, layers, tools, file format
npm run lint && npm run build
```

## What it does

- **Tools**: pencil, eraser, fill (contiguous or every pixel of the color), line, rectangle,
  ellipse (outline or filled), color picker, rectangular selection, move, hand.
  Left button paints the primary color, right button the secondary.
- **Brush** from 1 to 32 pixels, for the pencil, the eraser and shape outlines.
- **Shift** snaps a line to 0°, 45° or 90°, and makes a rectangle a square and an ellipse a circle.
  **Alt** turns any painting tool into the color picker while held.
- **Selection** limits every tool to it. Cut, copy and paste; Move drags the selected pixels,
  or the whole layer when nothing is selected. Esc cancels a drag halfway through.
- **Layers**: add, duplicate, delete, reorder, hide, rename (double-click), opacity.
- **Undo and redo** for every change to pixels, layers and the selection. A stroke undoes in
  one step however many times it went over a pixel.
- **View**: zoom from 100% to 6400% with the wheel (around the pointer) or `+`/`-`, fit with
  `0`, actual size with `1`; pan with the hand, the middle button or Space. A pixel grid shows
  from 800% up.
- **Files**: Save writes a `.pixelwork` file, Open reads one or a PNG, Export writes a PNG at
  1× to 16×. The sprite in progress is also kept in the browser, so a reload loses nothing.

| Keys        |                  | Keys       |                   |
| ----------- | ---------------- | ---------- | ----------------- |
| B E G L U O | pencil … ellipse | Ctrl+Z / Y | undo / redo       |
| I M V H     | picker … hand    | Ctrl+X C V | cut, copy, paste  |
| X           | swap colors      | Ctrl+A / D | select all / none |
| [ ]         | brush size       | Delete     | clear selection   |
| Alt+N       | new sprite       | Ctrl+O / S | open / save       |
| Shift+N     | new layer        | Ctrl+E     | export PNG        |

## How it is built

```
src/
  core/      pure data and algorithms, no DOM
    color.ts      colors packed in one number (0xAABBGGRR, ImageData's byte order); blending
    pixels.ts     PixelBuffer (a Uint32Array per image) and rectangles
    raster.ts     line, rectangle, ellipse, brush stamp and flood fill, as `plot` callbacks
    history.ts    Change, the undo/redo History, and PixelEdit (a stroke's before/after)
    sprite.ts     Sprite and Layer, the default palette
    compose.ts    flatten: visible layers to one image, with floating pixels shown in place
    file.ts       the .pixelwork format, versioned
  editor/    the editor's state and actions, no React
    editor.ts     Editor: document, layers, selection, clipboard, view, pointer, history
    tools.ts      TOOLS: each tool turns press, drag and release into a Change
  io/        browser files: open/save dialogs, PNG in and out, the draft kept in localStorage
  ui/        React: menu, toolbar, options, canvas viewport, color, preview, layers, status
```

- The `Editor` holds everything and tells subscribers when something changed; the React
  components re-render from it, and the viewport redraws its canvas at most once a frame. The
  core and the editor import neither React nor the DOM (eslint enforces it), so tests drive the
  editor exactly as the screen does: pointer down, moves, up.
- A tool is an entry in `TOOLS` with a `begin` that returns a gesture (`move`, `end`, `cancel`).
  The toolbar, the shortcuts and the options bar read from that table.
- Painting writes to the layer through a `PixelEdit`, which remembers each pixel's first
  value, so the result shows at once and the whole gesture becomes one `Change`. Shapes and moved
  pixels float above their layer (`Floating`) until the release writes them.
- Menus and keys come from one list of commands (`ui/commands.ts`).

## File format

`.pixelwork` is JSON: `format`, `version`, `width`, `height`, `palette` (hex strings) and
`layers`, bottom first, each with `name`, `visible`, `opacity` and `pixels` (RGBA bytes, row by
row, in base64). A file from a newer version is refused rather than misread.

## License

MIT
