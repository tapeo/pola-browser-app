export interface WindowRect {
  x: number
  y: number
  width: number
  height: number
}

export interface WindowSize {
  width: number
  height: number
}

function clamp(value: number, minimum: number, maximum: number): number {
  if (value < minimum) {
    return minimum
  }
  if (value > maximum) {
    return maximum
  }
  return value
}

export function welcomeBounds(main: WindowRect, sidebarWidth: number, workArea: WindowRect, size: WindowSize): WindowRect {
  const tabWidth = main.width - sidebarWidth
  const centerX = main.x + sidebarWidth + (tabWidth - size.width) / 2
  const centerY = main.y + (main.height - size.height) / 2
  const maxX = workArea.x + workArea.width - size.width
  const maxY = workArea.y + workArea.height - size.height
  return {
    x: Math.round(clamp(centerX, workArea.x, maxX)),
    y: Math.round(clamp(centerY, workArea.y, maxY)),
    width: size.width,
    height: size.height
  }
}
