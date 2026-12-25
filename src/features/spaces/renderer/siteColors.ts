import { useEffect, useState } from 'react'

const SAMPLE_SIZE = 32
const RING_STOPS = 16
const MIN_COLORED_SHARE = 0.1
const TEXT_MIX_PERCENT = 15

interface ColoredPixel {
  x: number
  y: number
  weight: number
  color: string
}

const gradients = new Map<string, string | null>()

function hexByte(value: number): string {
  return value.toString(16).padStart(2, '0')
}

function coloredPixels(rgba: Uint8ClampedArray, width: number, height: number): { pixels: ColoredPixel[]; opaque: number } {
  const pixels: ColoredPixel[] = []
  let opaque = 0
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue, alpha] = rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)
      if (alpha < 128) {
        continue
      }
      opaque += 1
      const brightness = Math.max(red, green, blue) / 255
      if (brightness <= 0.15) {
        continue
      }
      const saturation = (brightness - Math.min(red, green, blue) / 255) / brightness
      if (saturation <= 0.18) {
        continue
      }
      pixels.push({
        x: (x + 0.5) / width,
        y: (y + 0.5) / height,
        weight: (alpha / 255) * saturation * brightness,
        color: `#${hexByte(red)}${hexByte(green)}${hexByte(blue)}`
      })
    }
  }
  return { pixels, opaque }
}

function nearestStrongColor(pixels: ColoredPixel[], x: number, y: number): string {
  let best = pixels[0]
  let bestScore = 0
  for (const pixel of pixels) {
    const distance = (pixel.x - x) ** 2 + (pixel.y - y) ** 2 + 0.02
    const score = pixel.weight / distance ** 2
    if (score > bestScore) {
      best = pixel
      bestScore = score
    }
  }
  return best.color
}

export function ringColors(rgba: Uint8ClampedArray, width: number, height: number): string[] | null {
  const { pixels, opaque } = coloredPixels(rgba, width, height)
  if (pixels.length === 0 || pixels.length < opaque * MIN_COLORED_SHARE) {
    return null
  }
  const stops = Array.from({ length: RING_STOPS }, (_item, index) => {
    const angle = (index * 2 * Math.PI) / RING_STOPS - Math.PI / 2
    return nearestStrongColor(pixels, 0.5 + 0.7 * Math.cos(angle), 0.5 + 0.7 * Math.sin(angle))
  })
  return [...stops, stops[0]]
}

export function ringGradient(colors: string[]): string {
  const stops = colors.map((color) => `color-mix(in srgb, ${color} ${100 - TEXT_MIX_PERCENT}%, var(--label))`)
  return `conic-gradient(${stops.join(', ')})`
}

async function gradientFor(favicon: string): Promise<string | null> {
  const image = new Image()
  image.src = favicon
  try {
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = SAMPLE_SIZE
    canvas.height = SAMPLE_SIZE
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) {
      return null
    }
    context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
    const { data } = context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
    const colors = ringColors(data, SAMPLE_SIZE, SAMPLE_SIZE)
    if (!colors) {
      return null
    }
    return ringGradient(colors)
  } catch {
    return null
  }
}

export function useSiteRing(favicon: string): string | null {
  const [, setLoadedCount] = useState(0)

  useEffect(() => {
    if (!favicon || gradients.has(favicon)) {
      return undefined
    }
    let cancelled = false
    void gradientFor(favicon).then((gradient) => {
      gradients.set(favicon, gradient)
      if (!cancelled) {
        setLoadedCount((count) => count + 1)
      }
    })
    return () => {
      cancelled = true
    }
  }, [favicon])

  return gradients.get(favicon) ?? null
}
