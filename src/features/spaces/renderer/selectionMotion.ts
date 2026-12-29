export interface SelectionBox {
  top: number
  left: number
  width: number
  height: number
}

export type SelectionMotion = 'slide' | 'fade'

export type SelectionAxis = 'vertical' | 'horizontal'

const MAX_SLIDE_ROWS = 3
const TOLERANCE_PX = 0.5

export function selectionMotion(
  from: SelectionBox,
  to: SelectionBox,
  gap: number,
  axis: SelectionAxis = 'vertical'
): SelectionMotion {
  if (axis === 'horizontal') {
    const aligned = Math.abs(from.top - to.top) <= TOLERANCE_PX && Math.abs(from.height - to.height) <= TOLERANCE_PX
    const near = Math.abs(from.left - to.left) <= MAX_SLIDE_ROWS * (to.width + gap) + TOLERANCE_PX
    if (aligned && near) {
      return 'slide'
    }
    return 'fade'
  }
  const aligned = Math.abs(from.left - to.left) <= TOLERANCE_PX && Math.abs(from.width - to.width) <= TOLERANCE_PX
  const near = Math.abs(from.top - to.top) <= MAX_SLIDE_ROWS * (to.height + gap) + TOLERANCE_PX
  if (aligned && near) {
    return 'slide'
  }
  return 'fade'
}
