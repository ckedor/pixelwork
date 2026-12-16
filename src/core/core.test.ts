import { describe, expect, it } from 'vitest'
import { channels, fromHex, over, rgba, toHex, TRANSPARENT } from './color'
import { colorAt, flatten } from './compose'
import { deserialize, serialize } from './file'
import { History, PixelEdit } from './history'
import { PixelBuffer } from './pixels'
import { createLayer, createSprite, nextLayerName } from './sprite'

describe('color', () => {
  it('reads and writes hex', () => {
    expect(toHex(fromHex('#3b9fcf'))).toBe('#3b9fcf')
    expect(toHex(fromHex('#3b9fcf80'))).toBe('#3b9fcf80')
    expect(fromHex('#f80')).toBe(rgba(255, 136, 0))
    expect(() => fromHex('blue')).toThrow()
  })

  it('packs as ImageData lays out its bytes', () => {
    const image = new PixelBuffer(1, 1)
    image.set(0, 0, rgba(10, 20, 30, 40))
    expect([...image.bytes()]).toEqual([10, 20, 30, 40])
  })

  it('blends source-over', () => {
    const white = rgba(255, 255, 255)
    const black = rgba(0, 0, 0)
    expect(over(white, black)).toBe(black)
    expect(over(black, TRANSPARENT)).toBe(black)
    expect(channels(over(white, black, 0.5))).toEqual([128, 128, 128, 255])
    expect(channels(over(TRANSPARENT, rgba(255, 0, 0, 128)))).toEqual([255, 0, 0, 128])
  })
})

describe('PixelEdit', () => {
  it('undoes a whole stroke at once, however often it went over a pixel', () => {
    const image = new PixelBuffer(4, 4)
    const red = rgba(255, 0, 0)
    const blue = rgba(0, 0, 255)
    image.set(1, 1, blue)
    const edit = new PixelEdit(image)
    edit.set(1, 1, red)
    edit.set(2, 1, red)
    edit.set(1, 1, rgba(0, 255, 0))
    edit.set(1, 1, red)
    const change = edit.finish('Pencil')!
    expect(image.get(1, 1)).toBe(red)
    change.undo()
    expect(image.get(1, 1)).toBe(blue)
    expect(image.get(2, 1)).toBe(TRANSPARENT)
    change.redo()
    expect(image.get(2, 1)).toBe(red)
  })

  it('records nothing when every pixel ends as it was', () => {
    const image = new PixelBuffer(2, 2)
    const edit = new PixelEdit(image)
    edit.set(0, 0, rgba(1, 2, 3))
    edit.set(0, 0, TRANSPARENT)
    expect(edit.finish('Pencil')).toBeNull()
  })

  it('ignores pixels outside the image', () => {
    const edit = new PixelEdit(new PixelBuffer(2, 2))
    edit.set(-1, 0, rgba(1, 2, 3))
    edit.set(2, 2, rgba(1, 2, 3))
    expect(edit.finish('Pencil')).toBeNull()
  })
})

describe('History', () => {
  it('forgets what was undone once something new is done', () => {
    const log: string[] = []
    const change = (name: string) => ({
      label: name,
      undo: () => log.push(`undo ${name}`),
      redo: () => log.push(`redo ${name}`),
    })
    const history = new History(2)
    history.push(change('a'))
    history.push(change('b'))
    history.push(change('c'))
    history.undo()
    history.undo()
    expect(history.canUndo).toBe(false)
    history.redo()
    history.push(change('d'))
    expect(history.canRedo).toBe(false)
    expect(log).toEqual(['undo c', 'undo b', 'redo b'])
  })
})

describe('flatten', () => {
  it('stacks the visible layers bottom to top at their opacity', () => {
    const sprite = createSprite(2, 1)
    const top = createLayer(2, 1, 'Top')
    sprite.layers.push(top)
    sprite.layers[0].pixels.set(0, 0, rgba(255, 255, 255))
    sprite.layers[0].pixels.set(1, 0, rgba(255, 255, 255))
    top.pixels.set(0, 0, rgba(0, 0, 0))
    top.opacity = 0.5
    expect(channels(flatten(sprite).get(0, 0))).toEqual([128, 128, 128, 255])
    expect(colorAt(sprite, 0, 0)).toBe(flatten(sprite).get(0, 0))
    top.visible = false
    expect(flatten(sprite).get(0, 0)).toBe(rgba(255, 255, 255))
  })

  it('shows floating pixels on their layer, moved, replacing what is under them', () => {
    const sprite = createSprite(3, 1)
    const layer = sprite.layers[0]
    layer.pixels.set(2, 0, rgba(0, 0, 255))
    const pixels = new PixelBuffer(3, 1)
    pixels.set(0, 0, rgba(255, 0, 0))
    const mask = Uint8Array.from([1, 0, 0])
    const image = flatten(sprite, { layerId: layer.id, pixels, mask, dx: 2, dy: 0 })
    expect(image.get(2, 0)).toBe(rgba(255, 0, 0))
    expect(layer.pixels.get(2, 0)).toBe(rgba(0, 0, 255))
  })
})

describe('file', () => {
  it('reads back what it wrote', () => {
    const sprite = createSprite(3, 2)
    sprite.layers[0].pixels.set(1, 1, rgba(12, 34, 56, 78))
    const second = createLayer(3, 2, 'Ink')
    second.visible = false
    second.opacity = 0.25
    second.pixels.set(2, 0, rgba(255, 0, 0))
    sprite.layers.push(second)
    const copy = deserialize(serialize(sprite))
    expect(copy.width).toBe(3)
    expect(copy.palette).toEqual(sprite.palette)
    expect(copy.layers.map((l) => [l.name, l.visible, l.opacity])).toEqual([
      ['Layer 1', true, 1],
      ['Ink', false, 0.25],
    ])
    expect([...copy.layers[0].pixels.data]).toEqual([...sprite.layers[0].pixels.data])
    expect(copy.layers[1].pixels.get(2, 0)).toBe(rgba(255, 0, 0))
  })

  it('refuses what is not a Pixelwork file, or is damaged', () => {
    expect(() => deserialize('hello')).toThrow('Not a Pixelwork file')
    const file = JSON.parse(serialize(createSprite(2, 2)))
    file.layers[0].pixels = btoa('xx')
    expect(() => deserialize(JSON.stringify(file))).toThrow('damaged')
    file.version = 99
    expect(() => deserialize(JSON.stringify(file))).toThrow('newer version')
  })
})

describe('sprite', () => {
  it('refuses sizes it cannot hold', () => {
    expect(() => createSprite(0, 10)).toThrow()
    expect(() => createSprite(2000, 10)).toThrow()
  })

  it('numbers new layers after the highest one', () => {
    const sprite = createSprite(2, 2)
    sprite.layers.push(createLayer(2, 2, 'Layer 7'), createLayer(2, 2, 'Sky'))
    expect(nextLayerName(sprite)).toBe('Layer 8')
  })
})
